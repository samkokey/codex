const http = require('http');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');

const sessions = new Map();

const readJson = async (file) => JSON.parse(await fs.readFile(path.join(DATA_DIR, file), 'utf-8'));
const writeJson = async (file, value) => fs.writeFile(path.join(DATA_DIR, file), JSON.stringify(value, null, 2));

const sendJson = (res, status, payload) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
};

const parseBody = (req) =>
  new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });

const getSession = (req) => {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return sessions.get(auth.slice(7)) || null;
};

const requireRole = (session, roles) => session && roles.includes(session.role);

const serveStatic = async (req, res) => {
  const reqPath = req.url === '/' ? '/index.html' : req.url;
  const normalized = path.normalize(reqPath).replace(/^\.\.(\/|\\|$)/, '');
  const fullPath = path.join(PUBLIC_DIR, normalized);

  if (!fullPath.startsWith(PUBLIC_DIR)) return sendJson(res, 403, { message: 'Forbidden' });

  try {
    const ext = path.extname(fullPath);
    const contentType = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.svg': 'image/svg+xml'
    }[ext] || 'application/octet-stream';
    const content = await fs.readFile(fullPath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  } catch {
    sendJson(res, 404, { message: 'Not found' });
  }
};

const validateOrder = (items, products) => {
  if (!Array.isArray(items) || !items.length) return 'Sepet boş olamaz.';
  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) return 'Geçersiz ürün seçimi.';
    if (!Number.isFinite(item.width) || item.width < 50) return 'En ölçüsü min 50mm olmalı.';
    if (!Number.isFinite(item.height) || item.height < 50) return 'Boy ölçüsü min 50mm olmalı.';
    if (!product.types.includes(item.type)) return 'Geçersiz menfez türü.';
    if (!product.colors.includes(item.color)) return 'Geçersiz renk.';
    if (!Number.isInteger(item.quantity) || item.quantity < 1) return 'Adet en az 1 olmalı.';
  }
  return null;
};

const summarizeOrdersBySeller = (orders, sellers) =>
  sellers
    .filter((s) => s.role === 'seller')
    .map((seller) => {
      const sellerOrders = orders.filter((o) => o.sellerId === seller.id);
      const totalLineCount = sellerOrders.reduce((sum, order) => sum + order.items.length, 0);
      const totalQuantity = sellerOrders.reduce((sum, order) => sum + order.items.reduce((l, i) => l + i.quantity, 0), 0);
      return {
        sellerId: seller.id,
        companyName: seller.companyName,
        totalOrders: sellerOrders.length,
        totalLineCount,
        totalQuantity
      };
    });

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/api/login' && req.method === 'POST') {
      const { tcNo, password } = await parseBody(req);
      const users = await readJson('sellers.json');
      const user = users.find((u) => u.tcNo === String(tcNo) && u.password === String(password));
      if (!user) return sendJson(res, 401, { message: 'TC no veya şifre hatalı.' });

      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, { id: user.id, role: user.role, companyName: user.companyName, tcNo: user.tcNo });
      return sendJson(res, 200, {
        token,
        user: { id: user.id, role: user.role, companyName: user.companyName, tcNo: user.tcNo }
      });
    }

    if (req.url === '/api/products' && req.method === 'GET') {
      const session = getSession(req);
      if (!requireRole(session, ['seller', 'admin'])) return sendJson(res, 401, { message: 'Yetkisiz erişim.' });
      return sendJson(res, 200, { products: await readJson('products.json') });
    }

    if (req.url === '/api/orders' && req.method === 'POST') {
      const session = getSession(req);
      if (!requireRole(session, ['seller'])) return sendJson(res, 401, { message: 'Yetkisiz erişim.' });

      const payload = await parseBody(req);
      const products = await readJson('products.json');
      const validationError = validateOrder(payload.items, products);
      if (validationError) return sendJson(res, 400, { message: validationError });

      const orders = await readJson('orders.json');
      const order = {
        id: `ORD-${Date.now()}`,
        sellerId: session.id,
        sellerName: session.companyName,
        createdAt: new Date().toISOString(),
        note: payload.note || '',
        items: payload.items
      };
      orders.push(order);
      await writeJson('orders.json', orders);
      return sendJson(res, 201, { message: 'Sipariş oluşturuldu.', order });
    }

    if (req.url === '/api/orders/my' && req.method === 'GET') {
      const session = getSession(req);
      if (!requireRole(session, ['seller'])) return sendJson(res, 401, { message: 'Yetkisiz erişim.' });
      const orders = await readJson('orders.json');
      return sendJson(res, 200, { orders: orders.filter((o) => o.sellerId === session.id) });
    }

    if (req.url === '/api/admin/orders' && req.method === 'GET') {
      const session = getSession(req);
      if (!requireRole(session, ['admin'])) return sendJson(res, 403, { message: 'Sadece admin.' });
      return sendJson(res, 200, { orders: await readJson('orders.json') });
    }

    if (req.url === '/api/admin/dashboard' && req.method === 'GET') {
      const session = getSession(req);
      if (!requireRole(session, ['admin'])) return sendJson(res, 403, { message: 'Sadece admin.' });
      const orders = await readJson('orders.json');
      const sellers = await readJson('sellers.json');
      return sendJson(res, 200, { sellerStats: summarizeOrdersBySeller(orders, sellers) });
    }

    if (req.url === '/api/admin/products' && req.method === 'POST') {
      const session = getSession(req);
      if (!requireRole(session, ['admin'])) return sendJson(res, 403, { message: 'Sadece admin.' });
      const payload = await parseBody(req);
      if (!payload.name) return sendJson(res, 400, { message: 'Ürün adı zorunlu.' });

      const products = await readJson('products.json');
      const product = {
        id: payload.id || `MNZ-${Date.now()}`,
        name: payload.name,
        baseSizes: payload.baseSizes || [],
        types: payload.types || [],
        colors: payload.colors || [],
        image: payload.image || '/images/kare-menfez.svg'
      };
      products.push(product);
      await writeJson('products.json', products);
      return sendJson(res, 201, { product });
    }

    if (req.url.startsWith('/api/admin/products/') && req.method === 'PUT') {
      const session = getSession(req);
      if (!requireRole(session, ['admin'])) return sendJson(res, 403, { message: 'Sadece admin.' });
      const id = req.url.split('/').pop();
      const payload = await parseBody(req);
      const products = await readJson('products.json');
      const index = products.findIndex((p) => p.id === id);
      if (index < 0) return sendJson(res, 404, { message: 'Ürün bulunamadı.' });
      products[index] = { ...products[index], ...payload, id };
      await writeJson('products.json', products);
      return sendJson(res, 200, { product: products[index] });
    }

    if (req.url.startsWith('/api/admin/products/') && req.method === 'DELETE') {
      const session = getSession(req);
      if (!requireRole(session, ['admin'])) return sendJson(res, 403, { message: 'Sadece admin.' });
      const id = req.url.split('/').pop();
      const products = await readJson('products.json');
      const filtered = products.filter((p) => p.id !== id);
      if (filtered.length === products.length) return sendJson(res, 404, { message: 'Ürün bulunamadı.' });
      await writeJson('products.json', filtered);
      return sendJson(res, 200, { message: 'Ürün silindi.' });
    }

    return serveStatic(req, res);
  } catch (error) {
    return sendJson(res, 500, { message: error.message || 'Beklenmeyen hata.' });
  }
});

server.listen(PORT, () => {
  console.log(`Sunucu çalışıyor: http://localhost:${PORT}`);
});
