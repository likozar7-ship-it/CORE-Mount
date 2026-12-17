import { money, esc, STATUS_LABELS } from './api.js';

const KEY = 'kore.admin';
const login = document.querySelector('[data-admin-login]');
const panel = document.querySelector('[data-admin]');
const rows = panel.querySelector('[data-rows]');
const detail = panel.querySelector('[data-detail]');
let token = sessionStorage.getItem(KEY) || '';

async function call(path, body) {
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Error'), { status: res.status });
  return data;
}

async function load() {
  const list = await call('/api/admin/orders');
  login.hidden = true;
  panel.hidden = false;
  rows.innerHTML = list.length ? list.map(o => `
    <tr>
      <td>${esc(o.number)}</td>
      <td>${esc(STATUS_LABELS[o.status] || o.status)}</td>
      <td>${esc(o.name || '—')}<br><span class="muted">${esc(o.email || '')}</span></td>
      <td>${money(o.total)}</td>
      <td>${esc(o.created_at)}</td>
      <td><button class="btn btn-ghost" style="--h:38px;padding:0 14px" data-open="${esc(o.number)}" type="button">Abrir</button></td>
    </tr>`).join('') : '<tr><td colspan="6" class="muted">Todavía no hay pedidos.</td></tr>';
}

async function open(number) {
  const o = await call(`/api/admin/orders/${encodeURIComponent(number)}`);
  const a = o.address || {};
  detail.innerHTML = `
  <div class="card" style="margin-top:20px">
    <h2 class="h-m">${esc(o.number)} · ${esc(STATUS_LABELS[o.status] || o.status)}</h2>
    <p class="muted">${esc(o.name || '')} · ${esc(o.email || '')} · ${esc(o.phone || '')}<br>${esc([a.line1, a.line2, a.postal_code, a.city, a.state, a.country].filter(Boolean).join(', '))}</p>
    <div class="totals">${o.lines.map(l => `<div><span>${esc(l.label)} × ${l.qty}</span><span>${money(l.total)}</span></div>`).join('')}
      <div><span class="muted">Envío</span><span>${money(o.shipping)}</span></div><div class="grand"><span>Total</span><span>${money(o.total)}</span></div></div>
    <form class="form-grid" data-status style="margin-top:20px;max-width:480px">
      <label class="eyebrow" for="s-status">Nuevo estado</label>
      <select class="input" id="s-status" name="status">${['preparing', 'shipped', 'delivered', 'cancelled', 'refunded'].map(s => `<option value="${s}">${STATUS_LABELS[s]}</option>`).join('')}</select>
      <label class="eyebrow" for="s-carrier">Transportista</label>
      <input class="input" id="s-carrier" name="carrier" value="${esc(o.carrier || '')}" maxlength="60">
      <label class="eyebrow" for="s-track">Nº de seguimiento</label>
      <input class="input" id="s-track" name="trackingNumber" value="${esc(o.tracking_number || '')}" maxlength="80">
      <button class="btn btn-primary">Guardar</button>
      <div class="form-msg" role="status"></div>
    </form>
    <ol class="timeline">${o.events.map(e => `<li class="done">${esc(STATUS_LABELS[e.status] || e.status)} · ${esc(e.created_at)}${e.note ? ` · ${esc(e.note)}` : ''}</li>`).join('')}</ol>
  </div>`;
  detail.querySelector('[data-status]').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    const msg = f.querySelector('.form-msg');
    try {
      await call(`/api/admin/orders/${encodeURIComponent(number)}/status`, { status: f.status.value, carrier: f.carrier.value, trackingNumber: f.trackingNumber.value });
      await load();
      await open(number);
    } catch (err) {
      msg.className = 'form-msg err';
      msg.textContent = err.message;
    }
  });
  detail.scrollIntoView({ block: 'start' });
}

login.addEventListener('submit', async e => {
  e.preventDefault();
  token = login.token.value.trim();
  const msg = login.querySelector('.form-msg');
  try {
    await load();
    sessionStorage.setItem(KEY, token);
    msg.textContent = '';
  } catch (err) {
    msg.textContent = err.status === 401 ? 'Clave incorrecta.' : err.message;
  }
});
rows.addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) open(b.dataset.open); });
panel.querySelector('[data-refresh]').addEventListener('click', load);
panel.querySelector('[data-logout]').addEventListener('click', () => { sessionStorage.removeItem(KEY); location.reload(); });
if (token) load().catch(() => sessionStorage.removeItem(KEY));
