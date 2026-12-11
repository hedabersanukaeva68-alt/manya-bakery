CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL CHECK(price > 0), daily_stock INTEGER NOT NULL CHECK(daily_stock >= 0));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS orders (code TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE, mode TEXT NOT NULL CHECK(mode IN ('reserve','preorder')), pickup TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS order_items (order_code TEXT NOT NULL REFERENCES orders(code), product_id TEXT NOT NULL REFERENCES products(id), quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 12), unit_price INTEGER NOT NULL CHECK(unit_price > 0), PRIMARY KEY(order_code, product_id));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS orders_pickup ON orders(mode, pickup);
