const http = require('http');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');

const sessions = new Map();

const readJson = async (filename) => {
  const raw = await fs.readFile(path.join(DATA_DIR, filename), 'utf-8');
  return JSON.parse(raw);
};

const writeJson = async (filename, data) => {
  await fs.writeFile(path.join(DATA_DIR, filename), JSON.stringify(data, null, 2), 'utf-8');
};

const sendJson = (res, status, payload) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
};

const parseBody = (req) =>
  new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1e6) {
        reject(new Error('Request too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });

const getSession = (req) => {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7);
  return sessions.get(token) || null;
};

const serveStatic = async (req, res) => {
  const urlPath = req.url === '/' ? '/index.html' : req.url;
  const normalized = path.normalize(urlPath).replace(/^\.\.(\/|\\|$)/, '');
  const filePath = path.join(PUBLIC_DIR, normalized);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { message: 'Forbidden' });
    return;
  }

  try {
    const ext = path.extname(filePath);
    const contentType = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8'
    }[ext] || 'application/octet-stream';

    const content = await fs.readFile(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  } catch {
    sendJson(res, 404, { message: 'Not Found' });
  }
};

const validateItems = (items, products) => {
  if (!Array.isArray(items) || items.length === 0) return 'Sipariş satırları boş olamaz.';

  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) return `Geçersiz ürün: ${item.productId}`;
    if (!product.sizes.includes(item.size)) return `Geçersiz ölçü: ${item.size}`;
    if (!Number.isInteger(item.quantity) || item.quantity < 1) return 'Adet değeri 1 veya daha büyük bir tam sayı olmalı.';
  }

  return null;
};

const handler = async (req, res) => {
  try {
    if (req.url === '/api/login' && req.method === 'POST') {
      const { tcNo, password } = await parseBody(req);

      if (!tcNo || !password) {
        sendJson(res, 400, { message: 'TC no ve şifre zorunludur.' });
        return;
      }

      const sellers = await readJson('sellers.json');
      const seller = sellers.find((row) => row.tcNo === String(tcNo) && row.password === String(password));

      if (!seller) {
        sendJson(res, 401, { message: 'Giriş bilgileri hatalı.' });
        return;
      }

      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, { sellerId: seller.id, companyName: seller.companyName, tcNo: seller.tcNo });

      sendJson(res, 200, {
        token,
        seller: {
          id: seller.id,
          companyName: seller.companyName,
          tcNo: seller.tcNo
        }
      });
      return;
    }

    if (req.url === '/api/products' && req.method === 'GET') {
      const session = getSession(req);
      if (!session) {
        sendJson(res, 401, { message: 'Yetkisiz erişim.' });
        return;
      }

      const products = await readJson('products.json');
      sendJson(res, 200, { products });
      return;
    }

    if (req.url === '/api/orders' && req.method === 'GET') {
      const session = getSession(req);
      if (!session) {
        sendJson(res, 401, { message: 'Yetkisiz erişim.' });
        return;
      }

      const orders = await readJson('orders.json');
      const sellerOrders = orders.filter((order) => order.sellerId === session.sellerId);
      sendJson(res, 200, { orders: sellerOrders });
      return;
    }

    if (req.url === '/api/orders' && req.method === 'POST') {
      const session = getSession(req);
      if (!session) {
        sendJson(res, 401, { message: 'Yetkisiz erişim.' });
        return;
      }

      const payload = await parseBody(req);
      const products = await readJson('products.json');
      const validationError = validateItems(payload.items, products);

      if (validationError) {
        sendJson(res, 400, { message: validationError });
        return;
      }

      const orders = await readJson('orders.json');
      const newOrder = {
        id: `ORD-${Date.now()}`,
        sellerId: session.sellerId,
        sellerName: session.companyName,
        createdAt: new Date().toISOString(),
        note: payload.note || '',
        items: payload.items
      };

      orders.push(newOrder);
      await writeJson('orders.json', orders);
      sendJson(res, 201, { message: 'Sipariş kaydedildi.', order: newOrder });
      return;
    }

    await serveStatic(req, res);
  } catch (error) {
    sendJson(res, 500, { message: error.message || 'Beklenmeyen bir hata oluştu.' });
  }
};

http.createServer(handler).listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Sunucu çalışıyor: http://localhost:${PORT}`);
});
