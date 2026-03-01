const state = {
  token: null,
  seller: null,
  products: [],
  lines: []
};

const $ = (id) => document.getElementById(id);

const toast = (message) => {
  const el = $('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2200);
};

const api = async (url, options = {}) => {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'İşlem başarısız');
  return data;
};

const renderSizes = () => {
  const productId = $('productSelect').value;
  const product = state.products.find((p) => p.id === productId);
  $('sizeSelect').innerHTML = product.sizes.map((size) => `<option value="${size}">${size}</option>`).join('');
};

const renderLines = () => {
  $('lineTableBody').innerHTML = state.lines
    .map((line, idx) => `<tr><td>${line.productName}</td><td>${line.size}</td><td>${line.quantity}</td><td><button data-idx="${idx}" class="remove-btn">Sil</button></td></tr>`)
    .join('');

  document.querySelectorAll('.remove-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lines.splice(Number(btn.dataset.idx), 1);
      renderLines();
    });
  });
};

const renderOrders = async () => {
  const { orders } = await api('/api/orders');
  $('orderList').innerHTML = orders.length
    ? orders
        .slice()
        .reverse()
        .map((order) => `<li><strong>${order.id}</strong> - ${new Date(order.createdAt).toLocaleString('tr-TR')}<br/>Satır: ${order.items.length} | Not: ${order.note || '-'}</li>`)
        .join('')
    : '<li>Henüz sipariş yok.</li>';
};

const loadPanel = async () => {
  const { products } = await api('/api/products');
  state.products = products;

  $('productSelect').innerHTML = products.map((p) => `<option value="${p.id}">${p.name}</option>`).join('');
  renderSizes();
  renderLines();
  await renderOrders();
};

$('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const { token, seller } = await api('/api/login', {
      method: 'POST',
      body: JSON.stringify({ tcNo: $('tcNo').value.trim(), password: $('password').value.trim() })
    });

    state.token = token;
    state.seller = seller;
    $('sellerInfo').textContent = `${seller.companyName} (${seller.tcNo})`;
    $('loginCard').classList.add('hidden');
    $('panel').classList.remove('hidden');
    await loadPanel();
    toast('Giriş başarılı');
  } catch (error) {
    toast(error.message);
  }
});

$('productSelect').addEventListener('change', renderSizes);

$('addLineBtn').addEventListener('click', () => {
  const product = state.products.find((p) => p.id === $('productSelect').value);
  const line = {
    productId: product.id,
    productName: product.name,
    size: $('sizeSelect').value,
    quantity: Number($('qtyInput').value)
  };

  if (!Number.isInteger(line.quantity) || line.quantity < 1) {
    toast('Geçerli bir adet girin.');
    return;
  }

  state.lines.push(line);
  renderLines();
});

$('submitOrderBtn').addEventListener('click', async () => {
  if (state.lines.length === 0) {
    toast('En az bir satır ekleyin.');
    return;
  }

  try {
    await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ items: state.lines.map(({ productId, size, quantity }) => ({ productId, size, quantity })), note: $('orderNote').value.trim() })
    });
    state.lines = [];
    $('orderNote').value = '';
    renderLines();
    await renderOrders();
    toast('Sipariş kaydedildi');
  } catch (error) {
    toast(error.message);
  }
});

$('logoutBtn').addEventListener('click', () => {
  state.token = null;
  state.seller = null;
  state.lines = [];
  $('panel').classList.add('hidden');
  $('loginCard').classList.remove('hidden');
  $('tcNo').value = '';
  $('password').value = '';
  toast('Çıkış yapıldı');
});
