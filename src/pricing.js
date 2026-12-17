const config = require('./config');

function packPrice(pack) {
  const gross = config.product.unitPrice * pack.units;
  return Math.round(gross * (100 - pack.discountPct) / 100);
}

function publicCatalog() {
  return {
    product: {
      sku: config.product.sku,
      name: config.product.name,
      tagline: config.product.tagline,
      unitPrice: config.product.unitPrice,
      compareAtPrice: config.product.compareAtPrice,
      inStock: config.product.stock > 0
    },
    packs: config.packs.map(p => ({
      id: p.id,
      units: p.units,
      label: p.label,
      discountPct: p.discountPct,
      featured: !!p.featured,
      price: packPrice(p),
      regular: config.product.unitPrice * p.units
    })),
    shipping: config.shipping,
    currency: config.shop.currency,
    limits: config.limits
  };
}

function validateCart(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > config.packs.length) {
    throw new Error('Carrito no válido');
  }
  const merged = new Map();
  for (const it of rawItems) {
    if (!it || typeof it.packId !== 'string') throw new Error('Producto no válido');
    const pack = config.packs.find(p => p.id === it.packId);
    if (!pack) throw new Error('Pack no válido');
    const qty = Number(it.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > config.limits.maxQtyPerLine) throw new Error('Cantidad no válida');
    merged.set(pack.id, (merged.get(pack.id) || 0) + qty);
  }
  const lines = [];
  let units = 0;
  for (const [packId, qty] of merged) {
    const pack = config.packs.find(p => p.id === packId);
    if (qty > config.limits.maxQtyPerLine) throw new Error('Cantidad no válida');
    units += pack.units * qty;
    lines.push({
      packId,
      label: pack.label,
      units: pack.units,
      qty,
      unitAmount: packPrice(pack),
      total: packPrice(pack) * qty
    });
  }
  if (units > config.limits.maxUnitsPerOrder) throw new Error('Has superado el máximo de unidades por pedido');
  if (units > config.product.stock) throw new Error('No hay stock suficiente');
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const shipping = subtotal >= config.shipping.freeFrom ? 0 : config.shipping.flatRate;
  return { lines, units, subtotal, shipping, total: subtotal + shipping };
}

module.exports = { publicCatalog, validateCart, packPrice };
