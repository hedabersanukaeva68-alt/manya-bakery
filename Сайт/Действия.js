const menu = window.МЕНЮ;
const products = new Map(menu.map(row => [row[0], row]));
const money = value => `${value.toLocaleString("ru-RU")} ₽`;
const photos = {
    "круассан": "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=700",
    "корица": "https://mir-s3-cdn-cf.behance.net/project_modules/max_1200_webp/262a64233279729.68ad8f3cebd31.jpg",
    "зима": "https://mir-s3-cdn-cf.behance.net/project_modules/1400/9bcdb589019085.5de7f49044060.jpg",
    "латте": "https://images.unsplash.com/photo-1541167760496-1628856ab772?w=700",
    "вчера": "https://d2wxmbjkuhn0pi.cloudfront.net/_800xAUTO_fit_center-center/Bakery-DSC03876.jpg?mtime=20200717153704",
    "миндаль": "https://cedele.com/cdn/shop/files/Thumbnail__AlmondCroissant_2.jpg?v=1714963823&width=980",
    "шоко": "https://snapcalorie-webflow-website.s3.us-east-2.amazonaws.com/media/food_pics_v2/medium/bakery_pain_au_chocolat.jpg",
    "кардамон": "https://img.zeit.de/zeit-magazin/wochenmarkt/2022-02/kardamom-knoten/square__960x960",
    "бриошь": "https://bakeitgood.com/assets/images/1747532847723-ius5owim.webp",
    "фокачча": "https://www.einfachbacken.de/sites/einfachbacken.de/files/2018-10/foccacia_51128.jpg",
    "хлеб": "https://proofit-app.com/blog-images/11-s1-bauernbrot-loaf-slice.png",
    "печенье": "https://snapcalorie-webflow-website.s3.us-east-2.amazonaws.com/media/food_pics_v2/medium/meijer_chocolate_chip_cookie.jpg",
    "эклер": "https://www.eustralis.com.au/sites/default/files/2024-03/75514_amb_eclairs_vanille.jpg",
    "чизкейк": "https://static.wixstatic.com/media/ea97de_dea1cf4c2a6c4c7083c99e14f934f6c4~mv2.jpg/v1/fill/w_824%2Ch_824%2Cal_c%2Cq_85%2Cusm_0.66_1.00_0.01%2Cenc_avif%2Cquality_auto/delicious-dessert-indoors.jpg",
    "тарт": "https://snapcalorie-webflow-website.s3.us-east-2.amazonaws.com/media/food_pics_v2/medium/apple_tart_slice.jpg",
    "шоколад": "https://snapcalorie-webflow-website.s3.us-east-2.amazonaws.com/media/recipe_pics_v2/medium/thick_spanish_chocolate.jpg",
    "какао": "https://cdn.myikas.com/images/1a7cb941-e001-4e7b-8155-d16eb796f771/030d3f98-b313-407a-96b2-2a322ef7f3bd/image_3840.webp",
    "чай": "https://brewtea.app/images/blog/black-tea-brewing-essentials.png",
    "облепиха": "https://brw.dp.ua/upload/medialibrary/3b3/7uh1j8pz9j4b4uhw5zys2fehnaaz2ozj/chay_oblepiha_imbir.jpg",
    "малина": "https://cspuerh.com/cdn/shop/files/v2-6swnh-p7mit.webp",
    "глинтвейн": "https://bakeandcakegourmet.com.br/uploads/site/receitas/vinho-quente-sem-alcool-com-suco-de-uva-kbjdrpbi.jpg",
    "пряник": "https://www.passandprovisions.com/wp-content/uploads/media/02/67766176-gingerbread-star-cookies-recipe-passandprovisions-1024x1024.jpg",
    "штоллен": "https://shuba.life/static/content/thumbs/0x0/9/68/lphums---c50px50p-up--c1c298f37d0e676f24a6a32a7f151689.jpg",
    "утро": "https://img.postershop.me/24208/0cef19c6-33d4-400e-8057-c0b63e1f04a4_image.jpeg",
    "на-двоих": "https://148926966.cdn6.editmysite.com/uploads/1/4/8/9/148926966/ZEJ5UGKOKJP2JPSMJ7TNOK2E.jpeg"
};
const basket = JSON.parse(localStorage.getItem("manya-basket") || "{}");
const stock = {};
const list = document.querySelector(".stock");
const checkout = document.querySelector("#purchase");
const product = document.querySelector("#product");
let toastTimeout;
let category = "Все";

function saveBasket() {
    localStorage.setItem("manya-basket", JSON.stringify(basket));
    document.querySelector("#cart-count").textContent = Object.values(basket).reduce((sum, qty) => sum + qty, 0);
    if (checkout) renderBasket();
}

function add(id) {
    basket[id] = Math.min(12, (basket[id] || 0) + 1);
    saveBasket();
    const toast = document.querySelector("#toast");
    toast.textContent = products.get(id)[1] + " в корзине";
    toast.hidden = false;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { toast.hidden = true; }, 2300);
}

function renderCatalog() {
    if (!list) return;
    const section = list.dataset.list;
    let rows = menu;
    if (section === "featured") rows = menu.filter(row => ["круассан","корица","латте"].includes(row[0]));
    if (section === "discount") rows = menu.filter(row => row[0] === "вчера");
    if (section === "winter") rows = menu.filter(row => ["глинтвейн","пряник","штоллен","зима"].includes(row[0]));
    if (section === "all" && category !== "Все") rows = menu.filter(row => row[2] === category);
    list.querySelector(".cards").innerHTML = rows.map(([id,name,group,price,portion,b,f,c,description]) => `
        <article class="card">
            <div class="card-photo"><img decoding="async" referrerpolicy="no-referrer" alt="" src="${photos[id]}"></div>
            <div class="card-body">
                <h3>${name}</h3>
                <p>${description}</p>
                <p class="availability">${stock[id] === undefined ? group : stock[id] ? "Сегодня в наличии: " + stock[id] : "Бронь на сегодня недоступна"}</p>
                <div class="card-actions"><strong>${money(price)}</strong><button type="button" class="small" data-info="${id}">КБЖУ</button><button type="button" class="small" data-add="${id}">В корзину</button></div>
            </div>
        </article>`).join("");
    list.querySelectorAll("img").forEach(img => {
        function unavailable() {
            const label = document.createElement("span");
            label.className = "photo-unavailable";
            label.textContent = "Фото временно недоступно";
            img.replaceWith(label);
        }
        img.addEventListener("error", unavailable, { once:true });
        if (img.complete && !img.naturalWidth) unavailable();
    });
}

if (list) {
    const tabs = list.querySelector(".tabs");
    if (list.dataset.list === "all") {
        tabs.innerHTML = ["Все",...new Set(menu.map(row => row[2]))].map(name => `<button type="button" class="small" data-category="${name}" aria-pressed="${name === category}">${name}</button>`).join("");
    }
    list.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (!button) return;
        if (button.dataset.category) {
            category = button.dataset.category;
            tabs.querySelectorAll("button").forEach(tab => tab.setAttribute("aria-pressed", String(tab.dataset.category === category)));
            renderCatalog();
        }
        if (button.dataset.add) add(button.dataset.add);
        if (button.dataset.info) {
            const [id,name,group,price,portion,b,f,c,description] = products.get(button.dataset.info);
            document.querySelector("#product-info").innerHTML = `<h2>${name}</h2><p>${description}</p><p>${portion} ${group === "Напитки" ? "мл" : group === "Комбо" ? "г/мл суммарно" : "г"} · ориентировочно на порцию</p><div class="nutrition"><div><strong>${4*b+9*f+4*c}</strong>ккал</div><div><strong>${b} г</strong>белки</div><div><strong>${f} г</strong>жиры</div><div><strong>${c} г</strong>углеводы</div></div><p>${money(price)}</p><button type="button" class="button" id="dialog-add">В корзину</button>`;
            document.querySelector("#dialog-add").onclick = () => { add(id); product.close(); };
            product.showModal();
        }
    });
    renderCatalog();
    if (location.protocol !== "file:") fetch("/api/stock").then(response => response.json()).then(items => {
        Object.assign(stock, items);
        renderCatalog();
    }).catch(() => {});
}

function renderBasket() {
    const items = Object.entries(basket).filter(([id]) => products.has(id));
    document.querySelector("#basket").innerHTML = items.map(([id,qty]) => {
        const [,name,,price] = products.get(id);
        return `<div class="basket-row"><span>${name} · ${money(qty * price)}</span><span><button type="button" class="small" data-remove="${id}" aria-label="Убрать одну порцию: ${name}">−</button> ${qty} <button type="button" class="small" data-add="${id}" aria-label="Добавить порцию: ${name}">+</button></span></div>`;
    }).join("") || "Корзина пуста. Добавь позиции с витрины.";
    document.querySelector("#total").textContent = money(items.reduce((sum,[id,qty]) => sum + products.get(id)[3] * qty, 0));
    checkout.querySelector("button").disabled = !items.length;
}

async function api(path, data) {
    if (location.protocol === "file:") throw new Error("Для оформления запусти сервер командой python3 Сервер.py и открой адрес из терминала.");
    const result = await fetch(path, data && { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(data) });
    const payload = await result.json();
    if (!result.ok) throw new Error(payload.error || "Сервис временно недоступен.");
    return payload;
}

function showOrder(order) {
    return `${order.mode === "reserve" ? "Бронь" : "Предзаказ"} ${order.code}\nСамовывоз: ${order.pickup.replace("T"," ")} (МСК)\n${order.items.map(item => `${item.name} × ${item.qty}`).join("\n")}\nИтого: ${money(order.total)}`;
}

if (checkout) {
    const mode = document.querySelector("#mode");
    const pickup = document.querySelector("#pickup");
    const purchaseNote = document.querySelector("#purchase-note");
    let requestId = null;
    checkout.addEventListener("change", () => { requestId = null; });
    document.querySelector("#basket").onclick = event => {
        const { add: plus, remove } = event.target.dataset;
        if (plus || remove) requestId = null;
        if (plus) add(plus);
        if (remove) {
            if (--basket[remove] <= 0) delete basket[remove];
            saveBasket();
        }
    };
    mode.onchange = () => {
        pickup.required = mode.value === "preorder";
        document.querySelector("#pickup-field").hidden = !pickup.required;
    };
    checkout.onsubmit = async event => {
        event.preventDefault();
        const button = checkout.querySelector("button");
        button.disabled = true;
        purchaseNote.textContent = "Сохраняем заказ…";
        try {
            requestId ||= crypto.randomUUID();
            const order = await api("/api/orders", { mode:mode.value, pickup:pickup.value, items:basket, request:requestId });
            purchaseNote.textContent = showOrder(order);
            document.querySelector("#order-code").value = order.code;
            Object.keys(basket).forEach(key => delete basket[key]);
            requestId = null;
            saveBasket();
        } catch (error) {
            purchaseNote.textContent = error.message;
            button.disabled = false;
        }
    };
    document.querySelector("#find-order").onsubmit = async event => {
        event.preventDefault();
        const feedback = document.querySelector("#find-note");
        const code = document.querySelector("#order-code").value.trim().toUpperCase();
        try {
            feedback.textContent = showOrder(await api("/api/orders/" + encodeURIComponent(code)));
        } catch (error) {
            feedback.textContent = error.message;
        }
    };
}

const page = decodeURIComponent(location.pathname.split("/").pop());
document.querySelectorAll("nav a").forEach(link => {
    if (link.getAttribute("href") === page) link.setAttribute("aria-current","page");
});
if ((!page || page.startsWith("01")) && !sessionStorage.getItem("manya-winter")) {
    setTimeout(() => {
        document.querySelector("#winter-popup").showModal();
        sessionStorage.setItem("manya-winter", "1");
    }, 4800);
}
saveBasket();
