import { catalog, money } from './api.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

catalog().then(c => {
  const t = `Envío ${money(c.shipping.flatRate)}, gratis desde ${money(c.shipping.freeFrom)}.`;
  document.querySelectorAll('[data-ship-text]').forEach(el => { el.textContent = t; });
}).catch(() => {});

document.querySelectorAll('.faq details').forEach(d => {
  const panel = d.querySelector('.answer');
  d.querySelector('summary').addEventListener('click', e => {
    if (reduced) return;
    e.preventDefault();
    if (d.open) {
      panel.animate([{ height: `${panel.scrollHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 260, easing: 'ease' }).onfinish = () => { d.open = false; };
    } else {
      d.open = true;
      panel.animate([{ height: '0px', opacity: 0 }, { height: `${panel.scrollHeight}px`, opacity: 1 }], { duration: 300, easing: 'ease' });
    }
  });
});
