from contextlib import contextmanager
from datetime import datetime, time, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import json
import mimetypes
import os
import secrets
import sqlite3
import uuid

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "Сайт"
DATABASE = Path(os.environ.get("MANYA_DB", ROOT / "Маня.sqlite3"))
MOSCOW = timezone(timedelta(hours=3))
MENU = [
    json.loads(line.rstrip(","))
    for line in (PUBLIC / "Ассортимент.js").read_text(encoding="utf-8").splitlines()[1:-1]
]
DISCOUNT = "вчера"


@contextmanager
def connection():
    db = sqlite3.connect(DATABASE, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    try:
        with db:
            yield db
    finally:
        db.close()


def setup():
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    with connection() as db:
        db.executescript((ROOT / "Схема.sql").read_text(encoding="utf-8"))
        db.executemany(
            "INSERT OR IGNORE INTO products VALUES (?, ?, ?, ?)",
            [(row[0], row[1], row[3], 3 if row[0] == DISCOUNT else 10) for row in MENU],
        )


def available(db, now):
    timestamp = now.isoformat(timespec="seconds")[:19]
    end = (now.date() + timedelta(days=1)).isoformat()
    rows = db.execute(
        """SELECT p.id, p.daily_stock - COALESCE(SUM(CASE WHEN o.code IS NOT NULL THEN i.quantity END), 0) AS remaining
        FROM products p LEFT JOIN order_items i ON i.product_id = p.id
        LEFT JOIN orders o ON o.code = i.order_code AND o.mode = 'reserve' AND o.pickup >= ? AND o.pickup < ?
        GROUP BY p.id""",
        (timestamp, end),
    )
    return {row["id"]: row["remaining"] for row in rows}


def order_payload(db, code):
    row = db.execute("SELECT code, mode, pickup FROM orders WHERE code = ?", (code,)).fetchone()
    if row is None:
        return None
    items = [
        dict(item)
        for item in db.execute(
            """SELECT p.name, i.quantity AS qty, i.unit_price FROM order_items i
            JOIN products p ON p.id = i.product_id WHERE order_code = ? ORDER BY p.name""",
            (code,),
        )
    ]
    return dict(row) | {"pickup": row["pickup"][:16], "items": items, "total": sum(item["qty"] * item["unit_price"] for item in items)}


def save_order(db, data, now):
    if not isinstance(data, dict):
        raise ValueError("Неверный формат заказа.")
    request_id = data.get("request")
    uuid.UUID(str(request_id))
    items = data.get("items")
    mode = data.get("mode")
    if mode not in ("reserve", "preorder") or not isinstance(items, dict) or not 1 <= len(items) <= len(MENU):
        raise ValueError("Проверь корзину и способ получения.")
    db.execute("BEGIN IMMEDIATE")
    previous = db.execute("SELECT code FROM orders WHERE request_id = ?", (request_id,)).fetchone()
    if previous:
        return order_payload(db, previous["code"])
    if mode == "reserve":
        opening = datetime.combine(now.date(), time(9), MOSCOW)
        closing = datetime.combine(now.date(), time(20), MOSCOW)
        if now >= closing:
            raise ValueError("Выдача на сегодня закончилась. Для свежих позиций можно выбрать предзаказ.")
        pickup = min(max(opening, now) + timedelta(hours=2), closing)
        remaining = available(db, now)
    else:
        try:
            pickup = datetime.strptime(str(data.get("pickup")), "%Y-%m-%dT%H:%M").replace(tzinfo=MOSCOW)
        except ValueError:
            raise ValueError("Выбери дату и время самовывоза.") from None
        if not now + timedelta(hours=1) <= pickup <= now + timedelta(days=14) or not time(9) <= pickup.time() <= time(20):
            raise ValueError("Выбери время с 09:00 до 20:00 МСК, минимум за час и максимум на 14 дней вперёд.")
        if DISCOUNT in items:
            raise ValueError("Вчерашняя выпечка доступна только для брони на сегодня.")
    lines = []
    for product_id, quantity in items.items():
        row = db.execute("SELECT name, price FROM products WHERE id = ?", (product_id,)).fetchone()
        if row is None or type(quantity) is not int or not 1 <= quantity <= 12:
            raise ValueError("Проверь позиции и количество в корзине.")
        if mode == "reserve" and quantity > remaining.get(product_id, 0):
            raise ValueError(f"{row['name']}: в наличии меньше, чем в корзине.")
        lines.append((product_id, quantity, row["price"]))
    code = "МАНЯ-" + secrets.token_hex(8).upper()
    db.execute("INSERT INTO orders VALUES (?, ?, ?, ?, ?)", (
        code, request_id, mode, pickup.isoformat(timespec="seconds")[:19], now.isoformat(timespec="seconds"),
    ))
    db.executemany("INSERT INTO order_items VALUES (?, ?, ?, ?)", [(code, *line) for line in lines])
    return order_payload(db, code)


class Handler(BaseHTTPRequestHandler):
    def send_content(self, code, data, content_type):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def send_json(self, code, payload):
        self.send_content(code, json.dumps(payload, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def log_request(self, code="-", size="-"):
        if not self.path.startswith("/api/orders/"):
            super().log_request(code, size)

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == "/api/stock":
            with connection() as db:
                self.send_json(200, available(db, datetime.now(MOSCOW)))
            return
        if path.startswith("/api/orders/"):
            with connection() as db:
                order = order_payload(db, path.removeprefix("/api/orders/").upper())
            self.send_json(200, order) if order else self.send_json(404, {"error": "Заказ с таким номером не найден."})
            return
        name = path.removeprefix("/") or "01 Главная.html"
        file = (PUBLIC / name).resolve()
        if not file.is_relative_to(PUBLIC) or not file.is_file():
            self.send_json(404, {"error": "Страница не найдена."})
            return
        kind = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        self.send_content(200, file.read_bytes(), kind + "; charset=utf-8")

    def do_POST(self):
        if self.path != "/api/orders":
            self.send_json(404, {"error": "Запрос не найден."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 1 <= length <= 12000:
                raise ValueError("Неверный размер запроса.")
            data = json.loads(self.rfile.read(length))
            with connection() as db:
                order = save_order(db, data, datetime.now(MOSCOW))
            self.send_json(201, order)
        except (ValueError, TypeError) as error:
            message = str(error)
            if isinstance(error, json.JSONDecodeError) or "UUID" in message:
                message = "Неверный формат заказа."
            self.send_json(400, {"error": message})
        except sqlite3.Error:
            self.send_json(503, {"error": "База временно недоступна. Попробуй ещё раз."})


if __name__ == "__main__":
    setup()
    port = int(os.environ.get("PORT", "8765"))
    host = os.environ.get("HOST", "127.0.0.1")
    print(f"Маня · http://{host}:{port}", flush=True)
    ThreadingHTTPServer((host, port), Handler).serve_forever()
