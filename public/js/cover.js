import { catalog, money } from './api.js';

catalog().then(c => {
  const p = c.packs.find(x => x.units === 1) || c.packs[0];
  document.querySelector('[data-from-price]').textContent = money(p.price);
}).catch(() => {});
