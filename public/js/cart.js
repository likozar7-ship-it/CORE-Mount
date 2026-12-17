import { api, catalog, money, esc } from './api.js';

const KEY = 'kore.cart.v1';
const listeners = new Set();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.items)) return s;
  } catch {}
  return { items: [], key: crypto.randomUUID() };
}

let state = load();

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach(fn => fn(state));
}

function rotateKey() { state.key = crypto.randomUUID(); }

export const cart = {
  get items() { return state.items; },
  subscribe(fn) { listeners.add(fn); fn(state); },
  add(packId, qty) {
    const it = state.items.find(i => i.packId === packId);
    if (it) it.qty = Math.min(it.qty + qty, 10); else state.items.push({ packId, qty: Math.min(qty, 10) });
    rotateKey(); save();
  },
  setQty(packId, qty) {
    const it = state.items.find(i => i.packId === packId);
    if (!it) return;
    if (qty < 1) state.items = state.items.filter(i => i.packId !== packId); else it.qty = Math.min(qty, 10);
    rotateKey(); save();
  },
  clear() { state = { items: [], key: crypto.randomUUID() }; save(); },
  count() { return state.items.reduce((s, i) => s + i.qty, 0); },
  async totals() {
    const cat = await catalog();
    const lines = state.items.map(i => {
      const pack = cat.packs.find(p => p.id === i.packId);
      return pack ? { ...i, pack, total: pack.price * i.qty } : null;
    }).filter(Boolean);
    const subtotal = lines.reduce((s, l) => s + l.total, 0);
    const shipping = subtotal === 0 || subtotal >= cat.shipping.freeFrom ? 0 : cat.shipping.flatRate;
    return { lines, subtotal, shipping, total: subtotal + shipping, freeFrom: cat.shipping.freeFrom, product: cat.product };
  },
  async checkout() {
    try {
      return await api('/api/checkout', { items: state.items, idempotencyKey: state.key });
    } catch (e) {
      if (!e.retry) throw e;
      rotateKey(); save();
      return api('/api/checkout', { items: state.items, idempotencyKey: state.key });
    }
  }
};

export function renderDrawer(root) {
  const body = root.querySelector('.drawer-body');
  const foot = root.querySelector('.drawer-foot');
  const draw = async () => {
    const t = await cart.totals();
    if (!t.lines.length) {
      body.innerHTML = `<div class="cart-empty"><p class="h-m">Tu carrito está vacío.</p><p>Elige un pack para empezar.</p><a class="btn btn-ghost" href="/#comprar" data-close-drawer>Ver el producto</a></div>`;
      foot.hidden = true;
      return;
    }
    foot.hidden = false;
    body.innerHTML = t.lines.map(l => `
      <div class="line">
        <img src="/img/render-hero-cut.webp" alt="">
        <div>
          <div style="font-weight:800">${esc(t.product.name)}</div>
          <div class="muted" style="font-size:13px">${esc(l.pack.label)}${l.pack.discountPct ? ` · −${l.pack.discountPct}%` : ''}</div>
          <div style="display:flex;align-items:center">
            <div class="qty" role="group" aria-label="Cantidad">
              <button type="button" data-dec="${l.packId}" aria-label="Quitar uno">−</button>
              <output>${l.qty}</output>
              <button type="button" data-inc="${l.packId}" aria-label="Añadir uno">+</button>
            </div>
            <button type="button" class="line-remove" data-remove="${l.packId}">Eliminar</button>
          </div>
        </div>
        <div style="font-weight:800">${money(l.total)}</div>
      </div>`).join('');
    const left = t.freeFrom - t.subtotal;
    foot.querySelector('[data-ship-msg]').textContent = left > 0 ? `Te faltan ${money(left)} para el envío gratis` : 'Tienes envío gratis';
    foot.querySelector('.ship-progress span').style.width = `${Math.min(100, t.subtotal / t.freeFrom * 100)}%`;
    foot.querySelector('[data-subtotal]').textContent = money(t.subtotal);
    foot.querySelector('[data-shipping]').textContent = t.shipping ? money(t.shipping) : 'Gratis';
    foot.querySelector('[data-total]').textContent = money(t.total);
  };
  body.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const find = id => cart.items.find(i => i.packId === id);
    if (b.dataset.inc) cart.setQty(b.dataset.inc, find(b.dataset.inc).qty + 1);
    if (b.dataset.dec) cart.setQty(b.dataset.dec, find(b.dataset.dec).qty - 1);
    if (b.dataset.remove) cart.setQty(b.dataset.remove, 0);
  });
  const btn = foot.querySelector('[data-checkout]');
  const err = foot.querySelector('[data-checkout-error]');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = 'Redirigiendo al pago seguro…';
    err.textContent = '';
    try {
      const { url } = await cart.checkout();
      location.href = url;
    } catch (e) {
      if (e.reset || e.paid) cart.clear();
      err.textContent = e.message;
      btn.disabled = false;
      btn.textContent = label;
    }
  });
  cart.subscribe(draw);
}
