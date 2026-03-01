const loginCard = document.getElementById('loginCard');
const dashboard = document.getElementById('dashboard');
const sellerName = document.getElementById('sellerName');
const orderBody = document.getElementById('orderBody');
const orderList = document.getElementById('orderList');

let products = [];

async function api(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'İşlem başarısız.');
  return data;
}

function createRow() {
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><select class="productSelect"></select></td>
    <td><input type="number" class="widthInput" min="50" step="10" required /></td>
    <td><input type="number" class="heightInput" min="50" step="10" required /></td>
    <td><input type="number" class="qtyInput" min="1" value="1" required /></td>
    <td><input class="noteInput" placeholder="Opsiyonel not" /></td>
    <td><button class="ghost deleteBtn" type="button">Sil</button></td>
  `;

  const select = tr.querySelector('.productSelect');
  products.forEach((p) => {
    const option = document.createElement('option');
    option.value = p.id;
    option.textContent = `${p.code} - ${p.name}`;
    select.appendChild(option);
  });

  function syncSizes() {
    const selected = products.find((p) => p.id === Number(select.value));
    if (!selected) return;
    tr.querySelector('.widthInput').value = selected.default_width;
    tr.querySelector('.heightInput').value = selected.default_height;
  }

  select.addEventListener('change', syncSizes);
  syncSizes();

  tr.querySelector('.deleteBtn').addEventListener('click', () => tr.remove());
  orderBody.appendChild(tr);
}

async function loadOrders() {
  const { orders } = await api('/api/orders');
  orderList.innerHTML = '';
  orders.forEach((order) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <span>#${order.id} • ${new Date(order.created_at).toLocaleString('tr-TR')} • ${order.status}</span>
      <strong>${order.line_count} satır / ${order.total_quantity} adet</strong>
    `;
    orderList.appendChild(li);
  });
}

async function enterDashboard() {
  const me = await api('/api/me');
  sellerName.textContent = me.seller.company_name;

  const productRes = await api('/api/products');
  products = productRes.products;

  loginCard.classList.add('hidden');
  dashboard.classList.remove('hidden');

  orderBody.innerHTML = '';
  createRow();
  await loadOrders();
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/login', 'POST', {
      tcNo: document.getElementById('tcNo').value.trim(),
      password: document.getElementById('password').value,
    });
    await enterDashboard();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('addRowBtn').addEventListener('click', createRow);

document.getElementById('submitOrderBtn').addEventListener('click', async () => {
  const rows = [...orderBody.querySelectorAll('tr')];
  const items = rows.map((tr) => ({
    productId: Number(tr.querySelector('.productSelect').value),
    width: Number(tr.querySelector('.widthInput').value),
    height: Number(tr.querySelector('.heightInput').value),
    quantity: Number(tr.querySelector('.qtyInput').value),
    note: tr.querySelector('.noteInput').value.trim(),
  }));

  try {
    const result = await api('/api/orders', 'POST', { items });
    alert(result.message);
    orderBody.innerHTML = '';
    createRow();
    await loadOrders();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  await api('/api/logout', 'POST');
  dashboard.classList.add('hidden');
  loginCard.classList.remove('hidden');
});

enterDashboard().catch(() => {});
