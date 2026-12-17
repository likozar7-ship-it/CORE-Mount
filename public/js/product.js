import { catalog, money, esc } from './api.js';
import { cart } from './cart.js';
import { toast, openDrawer } from './layout.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function gallery() {
  const root = document.querySelector('[data-gallery]');
  const imgs = [...root.querySelectorAll('.gallery-main img')];
  const thumbs = root.querySelector('.thumbs');
  thumbs.innerHTML = imgs.map((im, i) => `<button type="button" aria-label="Ver imagen ${i + 1}: ${esc(im.alt)}" aria-current="${i === 0}"><img src="${im.src}" alt="" loading="lazy"></button>`).join('');
  let idx = 0;
  const show = i => {
    idx = (i + imgs.length) % imgs.length;
    imgs.forEach((im, j) => im.classList.toggle('active', j === idx));
    [...thumbs.children].forEach((b, j) => b.setAttribute('aria-current', String(j === idx)));
  };
  thumbs.addEventListener('click', e => { const b = e.target.closest('button'); if (b) show([...thumbs.children].indexOf(b)); });
  root.querySelector('[data-prev]').addEventListener('click', () => show(idx - 1));
  root.querySelector('[data-next]').addEventListener('click', () => show(idx + 1));
  let x0 = null;
  const main = root.querySelector('.gallery-main');
  main.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  main.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) show(idx + (dx < 0 ? 1 : -1));
    x0 = null;
  });
}

async function buyBox() {
  const form = document.querySelector('[data-buy]');
  const cat = await catalog();
  const packsEl = form.querySelector('[data-packs]');
  const def = cat.packs.find(p => p.featured) || cat.packs[0];
  packsEl.insertAdjacentHTML('beforeend', cat.packs.map(p => `
    <label class="pack">
      ${p.featured ? '<span class="pack-flag">Mejor precio por unidad</span>' : ''}
      <input type="radio" name="pack" value="${p.id}" ${p.id === def.id ? 'checked' : ''}>
      <span class="dot" aria-hidden="true"></span>
      <span><span class="pack-title">${esc(p.label)}</span><br><span class="pack-sub">${money(Math.round(p.price / p.units))} / unidad${p.discountPct ? ` · ahorras ${p.discountPct} %` : ''}</span></span>
      <span class="pack-price">${money(p.price)}${p.discountPct ? `<s>${money(p.regular)}</s>` : ''}</span>
    </label>`).join(''));

  let qty = 1;
  const out = form.querySelector('[data-qty-out]');
  const max = cat.limits.maxQtyPerLine;

  const selected = () => cat.packs.find(p => p.id === form.pack.value);
  const update = () => {
    const p = selected();
    form.querySelector('[data-price]').textContent = money(p.price);
    const cmp = form.querySelector('[data-compare]');
    cmp.hidden = !p.discountPct;
    cmp.textContent = p.discountPct ? money(p.regular) : '';
    const sub = p.price * qty;
    const ship = sub >= cat.shipping.freeFrom ? 0 : cat.shipping.flatRate;
    form.querySelector('[data-sum-line]').textContent = `${p.label} × ${qty}`;
    form.querySelector('[data-sum-save]').textContent = p.discountPct ? `−${money((p.regular - p.price) * qty)}` : '—';
    form.querySelector('[data-sum-ship]').textContent = ship ? money(ship) : 'Gratis';
    form.querySelector('[data-sum-total]').textContent = money(sub + ship);
    out.textContent = qty;
    document.querySelector('[data-sticky-price]').textContent = money(p.price);
  };

  form.addEventListener('change', update);
  form.querySelectorAll('[data-qty]').forEach(b => b.addEventListener('click', () => {
    qty = Math.max(1, Math.min(max, qty + Number(b.dataset.qty)));
    update();
  }));

  const add = () => {
    const p = selected();
    if (!p) return false;
    cart.add(p.id, qty);
    return p;
  };

  form.addEventListener('submit', e => {
    e.preventDefault();
    const p = add();
    if (p) toast(`${p.label} × ${qty} añadido al carrito`);
  });

  const nowBtn = form.querySelector('[data-buy-now]');
  const err = form.querySelector('[data-buy-error]');
  nowBtn.addEventListener('click', async () => {
    err.textContent = '';
    add();
    nowBtn.disabled = true;
    nowBtn.textContent = 'Redirigiendo al pago seguro…';
    try {
      const { url } = await cart.checkout();
      location.href = url;
    } catch (e) {
      err.textContent = e.message;
      nowBtn.disabled = false;
      nowBtn.textContent = 'COMPRAR AHORA';
      openDrawer();
    }
  });

  const shipText = `Envío ${money(cat.shipping.flatRate)}, gratis desde ${money(cat.shipping.freeFrom)}.`;
  document.querySelectorAll('[data-ship-text]').forEach(el => { el.textContent = shipText; });
  const from = Math.min(...cat.packs.map(p => Math.round(p.price / p.units)));
  document.querySelector('[data-from-price]').textContent = `Desde ${money(from)} / ud.`;
  update();
}

function chapters() {
  const sections = [...document.querySelectorAll('[data-chapter]')];
  const label = document.querySelector('[data-chapter-label]');
  const dots = [...document.querySelectorAll('.chapter-indicator a')];
  const sticky = document.querySelector('[data-sticky-buy]');
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const n = Number(en.target.dataset.chapter);
      label.textContent = `PREMIUM 0${n} / 06`;
      label.parentElement.classList.toggle('at-hero', n === 1);
      dots.forEach((d, i) => d.classList.toggle('on', i === n - 1));
      const showSticky = n > 1 && n < 6;
      sticky.classList.toggle('show', showSticky);
      sticky.setAttribute('aria-hidden', String(!showSticky));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach(s => io.observe(s));
}

function faq() {
  document.querySelectorAll('.faq details').forEach(d => {
    const summary = d.querySelector('summary');
    const panel = d.querySelector('.answer');
    summary.addEventListener('click', e => {
      if (reduced) return;
      e.preventDefault();
      if (d.open) {
        const h = panel.scrollHeight;
        panel.animate([{ height: `${h}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = () => { d.open = false; };
      } else {
        d.open = true;
        const h = panel.scrollHeight;
        panel.animate([{ height: '0px', opacity: 0 }, { height: `${h}px`, opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
    });
  });
}

function parallax() {
  if (reduced) return;
  const els = [...document.querySelectorAll('[data-parallax]')];
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      els.forEach(el => { el.style.translate = `0 ${scrollY * Number(el.dataset.parallax)}px`; });
      ticking = false;
    });
  }, { passive: true });
}

gallery();
chapters();
faq();
parallax();
buyBox().catch(() => {
  document.querySelector('[data-buy-error]').textContent = 'No se pudo cargar el precio. Recarga la página.';
});
