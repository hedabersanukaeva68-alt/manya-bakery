const discount = "вчера";
const orderPath = "/api/orders";
const json = (payload, status = 200) => Response.json(payload, { status, headers: { "Cache-Control": "no-store" } });

function moscow(date) {
    return new Date(date.getTime() + 3 * 3600000).toISOString().slice(0, 19);
}

function tomorrow(date) {
    return moscow(new Date(date.getTime() + 86400000)).slice(0, 10);
}

async function seed(db) {
    const rows = MENU.map(([id, name, , price]) => db.prepare(
        "INSERT OR IGNORE INTO products VALUES (?, ?, ?, ?)"
    ).bind(id, name, price, id === discount ? 3 : 10));
    await db.batch(rows);
}

async function readOrder(db, code) {
    const order = await db.prepare("SELECT code, mode, pickup FROM orders WHERE code = ?").bind(code).first();
    if (!order) return null;
    const { results: items } = await db.prepare(
        "SELECT p.name, i.quantity AS qty, i.unit_price FROM order_items i JOIN products p ON p.id=i.product_id WHERE order_code=? ORDER BY p.name"
    ).bind(code).all();
    return { ...order, pickup: order.pickup.slice(0, 16), items, total: items.reduce((sum,item) => sum + item.qty * item.unit_price, 0) };
}

async function createOrder(db, data, now) {
    const reject = message => json({ error: message }, 400);
    if (!data || typeof data !== "object" || !/^[a-f0-9-]{36}$/i.test(data.request || "") || !["reserve", "preorder"].includes(data.mode)) {
        return reject("Проверь способ получения и корзину.");
    }
    const previous = await db.prepare("SELECT code FROM orders WHERE request_id=?").bind(data.request).first();
    if (previous) return json(await readOrder(db, previous.code), 201);
    const items = Object.entries(data.items || {});
    const today = moscow(now).slice(0, 10);
    const timestamp = moscow(now);
    let pickup;
    if (data.mode === "reserve") {
        if (timestamp.slice(11) >= "20:00:00") return reject("Выдача на сегодня закончилась. Выбери предзаказ.");
        const afterTwoHours = moscow(new Date(now.getTime() + 7200000));
        pickup = today + "T" + (timestamp.slice(11) < "09:00:00" ? "11:00:00" : afterTwoHours.slice(11) > "20:00:00" ? "20:00:00" : afterTwoHours.slice(11));
    } else {
        pickup = String(data.pickup) + ":00";
        const date = new Date(pickup + "+03:00");
        if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00$/.test(pickup) || !Number.isFinite(+date) ||
            moscow(date) !== pickup || date - now < 3600000 || date - now > 14 * 86400000 ||
            pickup.slice(11) < "09:00:00" || pickup.slice(11) > "20:00:00") {
            return reject("Выбери время с 09:00 до 20:00 МСК, минимум за час и максимум на 14 дней вперёд.");
        }
        if (items.some(([id]) => id === discount)) return reject("Вчерашняя выпечка доступна только для брони на сегодня.");
    }
    if (!items.length || items.length > MENU.length || items.some(([id, qty]) => !MENU.some(row => row[0] === id) || !Number.isInteger(qty) || qty < 1 || qty > 12)) {
        return reject("Проверь позиции и количество в корзине.");
    }
    const code = "МАНЯ-" + crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase();
    const enough = items.map(() => `? <= (
        SELECT p.daily_stock - COALESCE((SELECT SUM(i.quantity) FROM order_items i JOIN orders o ON o.code=i.order_code
        WHERE i.product_id=p.id AND o.mode='reserve' AND o.pickup >= ? AND o.pickup < ?), 0)
        FROM products p WHERE p.id=?
    )`).join(" AND ");
    const conditional = data.mode === "reserve" ? " WHERE " + enough : "";
    const params = data.mode === "reserve" ? items.flatMap(([id,qty]) => [qty,timestamp,tomorrow(now),id]) : [];
    const insert = db.prepare("INSERT INTO orders SELECT ?, ?, ?, ?, ?" + conditional).bind(code,data.request,data.mode,pickup,timestamp,...params);
    const lines = items.map(([id,qty]) => db.prepare(
        "INSERT INTO order_items SELECT ?, p.id, ?, p.price FROM products p WHERE p.id=? AND EXISTS(SELECT 1 FROM orders WHERE code=?)"
    ).bind(code,qty,id,code));
    try {
        const [write] = await db.batch([insert,...lines]);
        if (!write.meta.changes) return json({ error: "Часть заказа уже разобрали. Проверь остатки и количество." }, 409);
    } catch (error) {
        const duplicate = await db.prepare("SELECT code FROM orders WHERE request_id=?").bind(data.request).first();
        if (!duplicate) throw error;
        return json(await readOrder(db,duplicate.code),201);
    }
    return json(await readOrder(db, code), 201);
}

export default {
    async fetch(request, env) {
        try {
            const path = decodeURIComponent(new URL(request.url).pathname);
            if (request.method === "GET") {
                if (path === "/api/stock") {
                    await seed(env.DB);
                    const now = new Date();
                    const { results } = await env.DB.prepare(
                        `SELECT p.id, p.daily_stock - COALESCE(SUM(CASE WHEN o.code IS NOT NULL THEN i.quantity END),0) AS remaining
                        FROM products p LEFT JOIN order_items i ON i.product_id=p.id LEFT JOIN orders o ON o.code=i.order_code
                        AND o.mode='reserve' AND o.pickup>=? AND o.pickup<? GROUP BY p.id`
                    ).bind(moscow(now),tomorrow(now)).all();
                    return json(Object.fromEntries(results.map(row => [row.id,row.remaining])));
                }
                if (path.startsWith(orderPath + "/")) {
                    const order = await readOrder(env.DB,path.slice(orderPath.length+1).toUpperCase());
                    return order ? json(order) : json({ error:"Заказ с таким номером не найден." },404);
                }
                const file = FILES[path === "/" ? "01 Главная.html" : path.slice(1)];
                if (Array.isArray(file)) return new Response(file[1], { headers:{ "Content-Type":file[0] + "; charset=utf-8", "X-Content-Type-Options":"nosniff" } });
            }
            if (path === orderPath && request.method === "POST") {
                const body = await request.text();
                if (body.length > 12000) return json({ error:"Слишком большой заказ." },413);
                let data;
                try { data = JSON.parse(body); } catch { return json({ error:"Неверный формат запроса." },400); }
                await seed(env.DB);
                return await createOrder(env.DB,data,new Date());
            }
            return json({ error:"Страница не найдена." },404);
        } catch {
            return json({ error:"Сервис временно недоступен. Попробуй ещё раз." },503);
        }
    }
};
