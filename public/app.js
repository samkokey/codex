const state = { token: null, user: null, products: [], cart: [] };

const $ = (id) => document.getElementById(id);
const splitCsv = (value) => value.split(',').map((x) => x.trim()).filter(Boolean);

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
  if (!res.ok) throw new Error(data.message || 'Hata');
  return data;
};

const renderCart = () => {
  $('cartBody').innerHTML = state.cart
    .map(
      (item, idx) => `<tr><td>${item.productName}</td><td>${item.type}</td><td>${item.color}</td><td>${item.width}x${item.height}</td><td>${item.quantity}</td><td><button data-rm="${idx}" class="rounded-lg bg-slate-100 px-3 py-1.5 text-slate-700 hover:bg-slate-200">Sil</button></td></tr>`
    )
    .join('');
  document.querySelectorAll('[data-rm]').forEach((btn) =>
    btn.addEventListener('click', () => {
      state.cart.splice(Number(btn.dataset.rm), 1);
      renderCart();
    })
  );
};

const renderSellerProducts = () => {
  $('productGrid').innerHTML = state.products
    .map(
      (p) => `<article class="rounded-2xl bg-white p-4 shadow-soft">
        <img src="${p.image}" alt="${p.name}" class="h-40 w-full rounded-xl bg-slate-50 object-cover" />
        <h4 class="mt-3 text-base font-semibold text-slate-900">${p.name}</h4>
        <div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select id="type-${p.id}">${p.types.map((x) => `<option>${x}</option>`).join('')}</select>
          <select id="color-${p.id}">${p.colors.map((x) => `<option>${x}</option>`).join('')}</select>
        </div>
        <div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input id="width-${p.id}" type="number" min="50" value="300" placeholder="En (mm)" />
          <input id="height-${p.id}" type="number" min="50" value="300" placeholder="Boy (mm)" />
        </div>
        <div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input id="qty-${p.id}" type="number" min="1" value="1" placeholder="Adet" />
          <button data-add="${p.id}" class="rounded-xl bg-brand-500 px-3 py-2 font-semibold text-white hover:bg-brand-600">Sepete Ekle</button>
        </div>
      </article>`
    )
    .join('');

  document.querySelectorAll('[data-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const product = state.products.find((p) => p.id === btn.dataset.add);
      const line = {
        productId: product.id,
        productName: product.name,
        type: $(`type-${product.id}`).value,
        color: $(`color-${product.id}`).value,
        width: Number($(`width-${product.id}`).value),
        height: Number($(`height-${product.id}`).value),
        quantity: Number($(`qty-${product.id}`).value)
      };
      if (line.width < 50 || line.height < 50 || line.quantity < 1) return toast('Ölçü/adet hatalı.');
      state.cart.push(line);
      renderCart();
      toast('Ürün sepete eklendi.');
    });
  });
};

const renderMyOrders = async () => {
  const { orders } = await api('/api/orders/my');
  $('myOrders').innerHTML = orders.length
    ? orders
        .slice()
        .reverse()
        .map((o) => `<li><b>${o.id}</b> - ${new Date(o.createdAt).toLocaleString('tr-TR')} • Satır: ${o.items.length}</li>`)
        .join('')
    : '<li>Henüz sipariş yok.</li>';
};

const renderAdminProducts = () => {
  $('adminProducts').innerHTML = state.products
    .map(
      (p) => `<tr>
      <td>${p.id}</td>
      <td contenteditable data-field="name" data-id="${p.id}">${p.name}</td>
      <td contenteditable data-field="types" data-id="${p.id}">${p.types.join(', ')}</td>
      <td contenteditable data-field="colors" data-id="${p.id}">${p.colors.join(', ')}</td>
      <td contenteditable data-field="baseSizes" data-id="${p.id}">${p.baseSizes.join(', ')}</td>
      <td><div class="flex gap-2"><button data-save="${p.id}" class="rounded-lg bg-brand-500 px-3 py-1.5 text-white hover:bg-brand-600">Kaydet</button><button data-del="${p.id}" class="rounded-lg bg-slate-100 px-3 py-1.5 text-slate-700 hover:bg-slate-200">Sil</button></div></td>
      </tr>`
    )
    .join('');

  document.querySelectorAll('[data-save]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.save;
      const getCell = (field) => document.querySelector(`[data-field="${field}"][data-id="${id}"]`).textContent;
      try {
        await api(`/api/admin/products/${id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: getCell('name').trim(),
            types: splitCsv(getCell('types')),
            colors: splitCsv(getCell('colors')),
            baseSizes: splitCsv(getCell('baseSizes'))
          })
        });
        await loadAdmin();
        toast('Ürün güncellendi.');
      } catch (error) {
        toast(error.message);
      }
    });
  });

  document.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api(`/api/admin/products/${btn.dataset.del}`, { method: 'DELETE' });
        await loadAdmin();
        toast('Ürün silindi.');
      } catch (error) {
        toast(error.message);
      }
    });
  });
};

const loadSeller = async () => {
  const { products } = await api('/api/products');
  state.products = products;
  renderSellerProducts();
  renderCart();
  await renderMyOrders();
};

const loadAdmin = async () => {
  const [{ products }, { sellerStats }, { orders }] = await Promise.all([
    api('/api/products'),
    api('/api/admin/dashboard'),
    api('/api/admin/orders')
  ]);
  state.products = products;

  $('statsBody').innerHTML = sellerStats
    .map((s) => `<tr><td>${s.companyName}</td><td>${s.totalOrders}</td><td>${s.totalLineCount}</td><td>${s.totalQuantity}</td></tr>`)
    .join('');

  $('allOrders').innerHTML = orders.length
    ? orders
        .slice()
        .reverse()
        .map((o) => `<li><b>${o.id}</b> • ${o.sellerName} • ${new Date(o.createdAt).toLocaleString('tr-TR')} • Satır ${o.items.length}</li>`)
        .join('')
    : '<li>Sipariş bulunmuyor.</li>';

  renderAdminProducts();
};

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const { token, user } = await api('/api/login', {
      method: 'POST',
      body: JSON.stringify({ tcNo: $('tcNo').value.trim(), password: $('password').value.trim() })
    });
    state.token = token;
    state.user = user;
    $('loginCard').classList.add('hidden');

    if (user.role === 'admin') {
      $('adminPanel').classList.remove('hidden');
      $('adminInfo').textContent = `${user.companyName} (${user.tcNo})`;
      await loadAdmin();
    } else {
      $('sellerPanel').classList.remove('hidden');
      $('sellerInfo').textContent = `${user.companyName} (${user.tcNo})`;
      await loadSeller();
    }
    toast('Giriş başarılı.');
  } catch (error) {
    toast(error.message);
  }
});

$('submitOrder').addEventListener('click', async () => {
  if (!state.cart.length) return toast('Sepet boş.');
  try {
    await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        items: state.cart.map(({ productId, type, color, width, height, quantity }) => ({ productId, type, color, width, height, quantity })),
        note: $('orderNote').value.trim()
      })
    });
    state.cart = [];
    $('orderNote').value = '';
    renderCart();
    await renderMyOrders();
    toast('Sipariş gönderildi.');
  } catch (error) {
    toast(error.message);
  }
});

$('productForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        id: $('pId').value.trim() || undefined,
        name: $('pName').value.trim(),
        types: splitCsv($('pTypes').value),
        colors: splitCsv($('pColors').value),
        baseSizes: splitCsv($('pSizes').value),
        image: $('pImage').value.trim() || '/images/kare-menfez.svg'
      })
    });
    $('productForm').reset();
    await loadAdmin();
    toast('Ürün eklendi.');
  } catch (error) {
    toast(error.message);
  }
});

const logout = () => {
  state.token = null;
  state.user = null;
  state.products = [];
  state.cart = [];
  $('sellerPanel').classList.add('hidden');
  $('adminPanel').classList.add('hidden');
  $('loginCard').classList.remove('hidden');
  $('tcNo').value = '';
  $('password').value = '';
};

$('logoutSeller').addEventListener('click', logout);
$('logoutAdmin').addEventListener('click', logout);
