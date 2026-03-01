import json
import os
import secrets
import sqlite3
from datetime import datetime
from http import cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).parent
PUBLIC_DIR = ROOT / "public"
DB_DIR = ROOT / "data"
DB_PATH = DB_DIR / "database.sqlite"
PORT = int(os.environ.get("PORT", "3000"))

SESSIONS = {}


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def ensure_column(cur, table_name, column_name, ddl_sql):
    columns = cur.execute(f"PRAGMA table_info({table_name})").fetchall()
    existing = {row[1] for row in columns}
    if column_name not in existing:
        cur.execute(ddl_sql)


def init_db():
    DB_DIR.mkdir(exist_ok=True)
    conn = get_db()
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS sellers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          company_name TEXT NOT NULL,
          tc_no TEXT UNIQUE NOT NULL,
          password TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS products (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          code TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          default_width INTEGER NOT NULL,
          default_height INTEGER NOT NULL,
          image_path TEXT NOT NULL DEFAULT '/images/placeholder.svg'
        );

        CREATE TABLE IF NOT EXISTS orders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          seller_id INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          status TEXT DEFAULT 'Beklemede'
        );

        CREATE TABLE IF NOT EXISTS order_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_id INTEGER NOT NULL,
          product_id INTEGER NOT NULL,
          width INTEGER NOT NULL,
          height INTEGER NOT NULL,
          quantity INTEGER NOT NULL,
          note TEXT
        );
        """
    )

    ensure_column(
        cur,
        "products",
        "image_path",
        "ALTER TABLE products ADD COLUMN image_path TEXT NOT NULL DEFAULT '/images/placeholder.svg'",
    )

    seller_count = cur.execute("SELECT COUNT(*) FROM sellers").fetchone()[0]
    if seller_count == 0:
        cur.executemany(
            "INSERT INTO sellers (company_name, tc_no, password) VALUES (?, ?, ?)",
            [
                ("Anadolu Yapı Sistemleri", "11111111110", "Satici#2026"),
                ("Ege Menfez Toptan", "22222222220", "Ege#Toplu26"),
                ("Marmara Havalandırma", "33333333330", "Hava#Menfez26"),
            ],
        )

    product_count = cur.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    if product_count == 0:
        cur.executemany(
            """
            INSERT INTO products (code, name, default_width, default_height, image_path)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                ("MNF-STD-01", "Standart Alüminyum Menfez", 300, 150, "/images/standart-menfez.svg"),
                ("MNF-LNR-02", "Lineer Alüminyum Menfez", 500, 100, "/images/lineer-menfez.svg"),
                ("MNF-KRS-03", "Kare Alüminyum Menfez", 400, 400, "/images/kare-menfez.svg"),
                ("MNF-YNL-04", "Yönlendirilebilir Menfez", 600, 200, "/images/yonlendirilebilir-menfez.svg"),
                ("MNF-DRV-05", "Dekoratif Menfez", 450, 180, "/images/dekoratif-menfez.svg"),
            ],
        )
    else:
        default_images = {
            "MNF-STD-01": "/images/standart-menfez.svg",
            "MNF-LNR-02": "/images/lineer-menfez.svg",
            "MNF-KRS-03": "/images/kare-menfez.svg",
            "MNF-YNL-04": "/images/yonlendirilebilir-menfez.svg",
            "MNF-DRV-05": "/images/dekoratif-menfez.svg",
        }
        for code, image_path in default_images.items():
            cur.execute(
                "UPDATE products SET image_path = ? WHERE code = ? AND (image_path IS NULL OR image_path = '' OR image_path = '/images/placeholder.svg')",
                (image_path, code),
            )

    conn.commit()
    conn.close()


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, code, payload, set_cookie=None):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if set_cookie:
            self.send_header("Set-Cookie", set_cookie)
        self.end_headers()
        self.wfile.write(body)

    def _parse_json(self):
        size = int(self.headers.get("Content-Length", "0"))
        if size == 0:
            return {}
        raw = self.rfile.read(size)
        return json.loads(raw.decode("utf-8"))

    def _session_seller_id(self):
        raw_cookie = self.headers.get("Cookie")
        if not raw_cookie:
            return None
        jar = cookies.SimpleCookie(raw_cookie)
        sid = jar.get("sid")
        if not sid:
            return None
        return SESSIONS.get(sid.value)

    def _get_seller(self):
        seller_id = self._session_seller_id()
        if not seller_id:
            return None
        conn = get_db()
        seller = conn.execute(
            "SELECT id, company_name, tc_no FROM sellers WHERE id = ?", (seller_id,)
        ).fetchone()
        conn.close()
        return dict(seller) if seller else None

    def _serve_file(self, rel_path):
        path = (PUBLIC_DIR / rel_path).resolve()
        if not str(path).startswith(str(PUBLIC_DIR.resolve())) or not path.exists() or not path.is_file():
            self.send_error(404)
            return

        ext = path.suffix.lower()
        ctype = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".svg": "image/svg+xml",
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".webp": "image/webp",
        }.get(ext, "application/octet-stream")
        data = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/me":
            seller = self._get_seller()
            if not seller:
                self._send_json(401, {"message": "Oturum bulunamadı."})
                return
            self._send_json(200, {"seller": seller})
            return

        if path == "/api/products":
            if not self._get_seller():
                self._send_json(401, {"message": "Oturum bulunamadı."})
                return
            conn = get_db()
            rows = conn.execute("SELECT * FROM products ORDER BY name").fetchall()
            conn.close()
            self._send_json(200, {"products": [dict(r) for r in rows]})
            return

        if path == "/api/orders":
            seller = self._get_seller()
            if not seller:
                self._send_json(401, {"message": "Oturum bulunamadı."})
                return
            conn = get_db()
            rows = conn.execute(
                """
                SELECT o.id, o.created_at, o.status,
                       COUNT(oi.id) as line_count,
                       COALESCE(SUM(oi.quantity), 0) as total_quantity
                FROM orders o
                LEFT JOIN order_items oi ON oi.order_id = o.id
                WHERE o.seller_id = ?
                GROUP BY o.id
                ORDER BY o.created_at DESC
                """,
                (seller["id"],),
            ).fetchall()
            conn.close()
            self._send_json(200, {"orders": [dict(r) for r in rows]})
            return

        if path == "/" or path == "/index.html":
            self._serve_file("index.html")
            return
        if path.startswith("/"):
            rel = path[1:]
            if rel:
                return self._serve_file(rel)
        self.send_error(404)

    def do_POST(self):
        path = urlparse(self.path).path

        if path == "/api/login":
            data = self._parse_json()
            tc_no = data.get("tcNo", "").strip()
            password = data.get("password", "")
            if not tc_no or not password:
                self._send_json(400, {"message": "TC No ve şifre zorunludur."})
                return

            conn = get_db()
            row = conn.execute(
                "SELECT id, company_name, tc_no FROM sellers WHERE tc_no = ? AND password = ?",
                (tc_no, password),
            ).fetchone()
            conn.close()

            if not row:
                self._send_json(401, {"message": "TC No veya şifre hatalı."})
                return

            sid = secrets.token_hex(16)
            SESSIONS[sid] = row["id"]
            self._send_json(200, {"seller": dict(row)}, f"sid={sid}; Path=/; HttpOnly; Max-Age=28800")
            return

        if path == "/api/logout":
            raw_cookie = self.headers.get("Cookie")
            if raw_cookie:
                jar = cookies.SimpleCookie(raw_cookie)
                sid = jar.get("sid")
                if sid and sid.value in SESSIONS:
                    del SESSIONS[sid.value]
            self._send_json(200, {"ok": True}, "sid=; Path=/; HttpOnly; Max-Age=0")
            return

        if path == "/api/orders":
            seller = self._get_seller()
            if not seller:
                self._send_json(401, {"message": "Oturum bulunamadı."})
                return
            data = self._parse_json()
            items = data.get("items", [])
            if not isinstance(items, list) or not items:
                self._send_json(400, {"message": "En az bir sipariş kalemi eklemelisiniz."})
                return

            for item in items:
                required = ["productId", "width", "height", "quantity"]
                if any(not item.get(field) for field in required):
                    self._send_json(400, {"message": "Tüm satırlarda ürün, ölçü ve adet zorunludur."})
                    return

            conn = get_db()
            cur = conn.cursor()
            cur.execute(
                "INSERT INTO orders (seller_id, created_at, status) VALUES (?, ?, 'Beklemede')",
                (seller["id"], datetime.now().isoformat(timespec="seconds")),
            )
            order_id = cur.lastrowid
            for item in items:
                cur.execute(
                    """
                    INSERT INTO order_items (order_id, product_id, width, height, quantity, note)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        int(order_id),
                        int(item["productId"]),
                        int(item["width"]),
                        int(item["height"]),
                        int(item["quantity"]),
                        item.get("note", ""),
                    ),
                )
            conn.commit()
            conn.close()
            self._send_json(201, {"message": f"Sipariş #{order_id} oluşturuldu."})
            return

        self.send_error(404)


if __name__ == "__main__":
    init_db()
    print(f"Sunucu çalışıyor: http://localhost:{PORT}")
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    server.serve_forever()
