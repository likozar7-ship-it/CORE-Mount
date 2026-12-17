import { api, catalog, money } from './api.js';
import { cart, renderDrawer } from './cart.js';

const icon = {
  cart: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20.5" r="1.2"/><circle cx="17" cy="20.5" r="1.2"/></svg>',
  menu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 8h16M4 16h16"/></svg>',
  close: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};

const links = [
  ['/inicio', 'Inicio'],
  ['/producto', 'Producto'],
  ['/preguntas', 'Preguntas'],
  ['/envios', 'Envíos'],
  ['/contacto', 'Contacto'],
  ['/seguimiento', 'Seguimiento']
];

function header() {
  const here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  const nav = links.map(([h, l]) => `<a href="${h}"${h === here ? ' aria-current="page"' : ''}>${l}</a>`).join('');
  return `
  <div class="promo" aria-label="Información comercial"><div class="promo-track" data-promo></div></div>
  <header class="header" id="top">
    <div class="wrap header-inner">
      <a class="logo" href="/" aria-label="KORE, portada"><span class="logo-mark"></span>KORE</a>
      <nav class="nav" aria-label="Principal">${nav}</nav>
      <div class="header-actions">
        <button class="icon-btn" type="button" data-open-cart aria-label="Abrir carrito">${icon.cart}<span class="cart-count" data-cart-count>0</span></button>
        <button class="icon-btn menu-btn" type="button" data-open-menu aria-label="Abrir menú" aria-expanded="false" aria-controls="mobile-menu">${icon.menu}</button>
      </div>
    </div>
  </header>
  <div class="mobile-menu" id="mobile-menu" aria-hidden="true">
    <button class="icon-btn close" type="button" data-close-menu aria-label="Cerrar menú">${icon.close}</button>
    ${links.map(([h, l]) => `<a href="${h}" data-close-menu>${l}</a>`).join('')}
  </div>`;
}

function drawer() {
  return `
  <div class="drawer-backdrop" data-close-drawer></div>
  <aside class="drawer" role="dialog" aria-modal="true" aria-label="Carrito" aria-hidden="true">
    <div class="drawer-head"><span class="h-m">Carrito</span><button class="icon-btn" type="button" data-close-drawer aria-label="Cerrar carrito">${icon.close}</button></div>
    <div class="drawer-body"></div>
    <div class="drawer-foot" hidden>
      <div style="font-size:13px" class="muted" data-ship-msg></div>
      <div class="ship-progress"><span></span></div>
      <div class="totals">
        <div><span class="muted">Subtotal</span><span data-subtotal></span></div>
        <div><span class="muted">Envío</span><span data-shipping></span></div>
        <div class="grand"><span>Total</span><span data-total></span></div>
      </div>
      <button class="btn btn-primary btn-block" type="button" data-checkout>Finalizar compra</button>
      <div class="form-msg err" data-checkout-error role="alert"></div>
      <a class="muted" style="font-size:13px;text-align:center" href="/carrito">Ver carrito completo</a>
    </div>
  </aside>
  <div class="toast" role="status" aria-live="polite"></div>`;
}

function footer() {
  return `
  <footer class="footer">
    <div class="wrap">
      <div class="footer-grid">
        <div>
          <a class="logo" href="/"><span class="logo-mark"></span>KORE</a>
          <p class="muted" style="max-width:320px;margin-top:16px">Accesorios magnéticos para el móvil, pensados para el coche y la mesa.</p>
          <p class="muted" style="font-size:13px">Nombre de la empresa S.L. · NIF · Dirección fiscal <span class="provisional">Provisional</span></p>
        </div>
        <div>
          <h4>Tienda</h4>
          <ul><li><a href="/inicio">Inicio</a></li><li><a href="/producto">Producto</a></li><li><a href="/preguntas">Preguntas</a></li><li><a href="/envios">Envíos</a></li><li><a href="/seguimiento">Seguimiento</a></li><li><a href="/contacto">Contacto</a></li></ul>
        </div>
        <div>
          <h4>Legal</h4>
          <ul><li><a href="/legal/privacidad">Privacidad</a></li><li><a href="/legal/aviso-legal">Aviso legal</a></li><li><a href="/legal/devoluciones">Devoluciones</a></li><li><a href="/legal/condiciones">Condiciones de compra</a></li></ul>
        </div>
        <div>
          <h4>Novedades</h4>
          <p class="muted" style="margin:0">Reposiciones y nuevos productos. Sin spam.</p>
          <form class="newsletter-form" novalidate>
            <div class="newsletter"><label class="sr-only" for="nl-email">Email</label><input class="input" id="nl-email" type="email" name="email" placeholder="tu@email.com" required autocomplete="email"><button class="btn btn-primary" style="--h:52px;padding:0 20px">Unirme</button></div>
            <label class="check"><input type="checkbox" name="consent" required> Acepto la <a href="/legal/privacidad">política de privacidad</a>.</label>
            <div class="form-msg" role="status"></div>
          </form>
        </div>
      </div>
      <div class="footer-bottom"><span>© ${new Date().getFullYear()} KORE</span><span>hola@example.com <span class="provisional">Provisional</span></span></div>
    </div>
  </footer>`;
}

function buybar() {
  return `
  <div class="buybar" role="region" aria-label="Compra rápida">
    <div class="buybar-info"><span class="buybar-name">KORE Mount</span><span class="buybar-price" data-bar-price aria-live="polite">—</span></div>
    <div class="qty" role="group" aria-label="Unidades">
      <button type="button" data-bar-qty="-1" aria-label="Una unidad menos">−</button>
      <output data-bar-out>1</output>
      <button type="button" data-bar-qty="1" aria-label="Una unidad más">+</button>
    </div>
    <button class="btn btn-primary" type="button" data-bar-buy>COMPRAR</button>
  </div>`;
}

async function initBuybar() {
  document.body.insertAdjacentHTML('beforeend', buybar());
  const bar = document.querySelector('.buybar');
  const price = bar.querySelector('[data-bar-price]');
  const out = bar.querySelector('[data-bar-out]');
  const btn = bar.querySelector('[data-bar-buy]');
  let cat;
  try { cat = await catalog(); } catch { price.textContent = 'Precio no disponible'; btn.disabled = true; return; }
  const packs = [...cat.packs].sort((a, b) => a.units - b.units);
  let i = 0;
  const update = () => {
    const p = packs[i];
    out.textContent = p.units;
    price.innerHTML = `${money(p.price)}${p.discountPct ? ` <s>${money(p.regular)}</s>` : ''}`;
  };
  bar.querySelectorAll('[data-bar-qty]').forEach(b => b.addEventListener('click', () => {
    i = Math.max(0, Math.min(packs.length - 1, i + Number(b.dataset.barQty)));
    update();
  }));
  btn.addEventListener('click', () => {
    cart.add(packs[i].id, 1);
    toast(`${packs[i].label} añadido al carrito`);
    openDrawer();
  });
  update();
}

let toastTimer;
export function toast(msg) {
  const t = document.querySelector('.toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

export function openDrawer() {
  document.querySelector('.drawer').classList.add('open');
  document.querySelector('.drawer').setAttribute('aria-hidden', 'false');
  document.querySelector('.drawer-backdrop').classList.add('open');
  document.body.style.overflow = 'hidden';
  document.querySelector('.drawer [data-close-drawer]').focus();
}

function closeDrawer() {
  document.querySelector('.drawer').classList.remove('open');
  document.querySelector('.drawer').setAttribute('aria-hidden', 'true');
  document.querySelector('.drawer-backdrop').classList.remove('open');
  document.body.style.overflow = '';
}

function setMenu(open) {
  const m = document.getElementById('mobile-menu');
  m.classList.toggle('open', open);
  m.setAttribute('aria-hidden', String(!open));
  document.querySelector('[data-open-menu]').setAttribute('aria-expanded', String(open));
  document.body.style.overflow = open ? 'hidden' : '';
}

function init() {
  document.querySelector('[data-header]')?.insertAdjacentHTML('afterbegin', header());
  document.querySelector('[data-footer]')?.insertAdjacentHTML('afterbegin', footer());
  document.body.insertAdjacentHTML('beforeend', drawer());

  renderDrawer(document.querySelector('.drawer'));
  catalog().then(c => {
    const items = [`Envío gratis desde ${money(c.shipping.freeFrom)}`, ...c.packs.filter(p => p.discountPct).map(p => `${p.label}: −${p.discountPct} %`), 'Pago seguro con Stripe', 'Devolución en 14 días'];
    document.querySelector('[data-promo]').innerHTML = items.slice(0, 3).map(t => `<span>${t}</span>`).join('');
  }).catch(() => {});
  const count = document.querySelector('[data-cart-count]');
  let prev = cart.count();
  cart.subscribe(() => {
    const n = cart.count();
    count.textContent = n;
    count.classList.toggle('on', n > 0);
    if (n > prev) { count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump'); }
    prev = n;
  });

  document.addEventListener('click', e => {
    if (e.target.closest('[data-open-cart]')) openDrawer();
    if (e.target.closest('[data-close-drawer]')) closeDrawer();
    if (e.target.closest('[data-open-menu]')) setMenu(true);
    if (e.target.closest('[data-close-menu]')) setMenu(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); setMenu(false); } });

  const h = document.querySelector('.header');
  const onScroll = () => h.classList.toggle('scrolled', scrollY > 10);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  document.querySelectorAll('.newsletter-form').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = f.querySelector('.form-msg');
    msg.className = 'form-msg';
    try {
      await api('/api/subscribe', { email: f.email.value.trim(), consent: f.consent.checked });
      msg.textContent = 'Listo. Te avisaremos de las novedades.';
      msg.classList.add('ok');
      f.reset();
    } catch (err) {
      msg.textContent = err.message;
      msg.classList.add('err');
    }
  }));

  if (document.body.hasAttribute('data-buybar')) initBuybar();
}

init();
