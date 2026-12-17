import { api, money, esc, STATUS_LABELS } from './api.js';

const FLOW = ['paid', 'preparing', 'shipped', 'delivered'];

export function renderOrder(o) {
  const reached = FLOW.indexOf(o.status);
  const timeline = ['cancelled', 'refunded', 'pending'].includes(o.status)
    ? `<p class="h-m" style="margin-top:20px">${esc(STATUS_LABELS[o.status])}</p>`
    : `<ol class="timeline">${FLOW.map((s, i) => `<li class="${i <= reached ? 'done' : ''}">${STATUS_LABELS[s]}</li>`).join('')}</ol>`;
  return `
  <div class="card" style="margin-top:20px">
    <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><span class="eyebrow">Pedido</span><span class="eyebrow accent">${esc(o.number)}</span></div>
    ${timeline}
    ${o.trackingNumber ? `<p>Transportista: <b>${esc(o.carrier || '—')}</b><br>Nº de seguimiento: <b>${esc(o.trackingNumber)}</b></p>` : ''}
    <div class="totals" style="margin-top:16px;border-top:1px solid var(--line);padding-top:16px">
      ${o.lines.map(l => `<div><span>KORE Mount · ${esc(l.label)} × ${l.qty}</span><span>${money(l.total)}</span></div>`).join('')}
      <div><span class="muted">Envío</span><span>${o.shipping ? money(o.shipping) : 'Gratis'}</span></div>
      <div class="grand"><span>Total</span><span>${money(o.total)}</span></div>
    </div>
  </div>`;
}

const form = document.querySelector('[data-track]');
if (form) {
  const n = new URLSearchParams(location.search).get('pedido');
  if (n) form.number.value = n.slice(0, 40);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = form.querySelector('.form-msg');
    const out = document.querySelector('[data-track-result]');
    msg.className = 'form-msg';
    msg.textContent = '';
    out.innerHTML = '';
    if (!form.number.value.trim() || !form.email.checkValidity()) {
      msg.textContent = 'Introduce el número de pedido y un email válido.';
      msg.classList.add('err');
      return;
    }
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      const o = await api('/api/track', { number: form.number.value.trim(), email: form.email.value.trim() });
      out.innerHTML = renderOrder(o);
    } catch (err) {
      msg.textContent = err.message;
      msg.classList.add('err');
    } finally {
      btn.disabled = false;
    }
  });
}
