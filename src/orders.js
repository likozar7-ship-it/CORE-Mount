const crypto = require('node:crypto');
const { db, tx } = require('./db');
const config = require('./config');

const STATUSES = ['pending', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled', 'refunded'];

function newOrderNumber() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `K${ymd}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function parse(row) {
  if (!row) return null;
  return { ...row, lines: JSON.parse(row.lines), address: row.address ? JSON.parse(row.address) : null };
}

function findByIdempotencyKey(key) {
  return parse(db.prepare('SELECT * FROM orders WHERE idempotency_key = ?').get(key));
}

function findByNumber(number) {
  return parse(db.prepare('SELECT * FROM orders WHERE number = ?').get(number));
}

function findByPaymentRef(ref) {
  return parse(db.prepare('SELECT * FROM orders WHERE payment_ref = ?').get(ref));
}

function events(orderId) {
  return db.prepare('SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id').all(orderId);
}

function createPending(idempotencyKey, cart) {
  return tx(() => {
    const existing = db.prepare('SELECT * FROM orders WHERE idempotency_key = ?').get(idempotencyKey);
    if (existing) return { order: parse(existing), created: false };
    const number = newOrderNumber();
    const r = db.prepare(`INSERT INTO orders (number, idempotency_key, lines, units, subtotal, shipping, total, currency)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(number, idempotencyKey, JSON.stringify(cart.lines), cart.units, cart.subtotal, cart.shipping, cart.total, config.shop.currency);
    db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(r.lastInsertRowid, 'pending', 'Pedido creado');
    return { order: findByNumber(number), created: true };
  });
}

function attachPayment(orderNumber, paymentRef, checkoutUrl) {
  db.prepare("UPDATE orders SET payment_ref = ?, checkout_url = ?, updated_at = datetime('now') WHERE number = ?").run(paymentRef, checkoutUrl, orderNumber);
}

function markPaid({ eventId, orderNumber, paymentRef, amountTotal, email, name, phone, address }) {
  return tx(() => {
    if (eventId) {
      const seen = db.prepare('SELECT id FROM processed_events WHERE id = ?').get(eventId);
      if (seen) return { order: findByNumber(orderNumber), changed: false };
      db.prepare('INSERT INTO processed_events (id) VALUES (?)').run(eventId);
    }
    const order = findByNumber(orderNumber);
    if (!order) throw new Error('Pedido no encontrado');
    if (order.status !== 'pending') return { order, changed: false };
    if (paymentRef && order.payment_ref && order.payment_ref !== paymentRef) throw new Error('Referencia de pago no coincide');
    if (amountTotal !== order.total) throw new Error('Importe pagado no coincide con el pedido');
    db.prepare(`UPDATE orders SET status = 'paid', email = ?, name = ?, phone = ?, address = ?, paid_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`)
      .run(email || null, name || null, phone || null, address ? JSON.stringify(address) : null, order.id);
    db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(order.id, 'paid', 'Pago confirmado');
    return { order: findByNumber(orderNumber), changed: true };
  });
}

function updateStatus(orderNumber, status, { carrier, trackingNumber, note } = {}) {
  if (!STATUSES.includes(status)) throw new Error('Estado no válido');
  return tx(() => {
    const order = findByNumber(orderNumber);
    if (!order) throw new Error('Pedido no encontrado');
    db.prepare(`UPDATE orders SET status = ?, carrier = COALESCE(?, carrier), tracking_number = COALESCE(?, tracking_number),
      shipped_at = CASE WHEN ? = 'shipped' THEN datetime('now') ELSE shipped_at END, updated_at = datetime('now') WHERE id = ?`)
      .run(status, carrier || null, trackingNumber || null, status, order.id);
    db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(order.id, status, note || null);
    return findByNumber(orderNumber);
  });
}

function publicView(order) {
  return {
    number: order.number,
    status: order.status,
    lines: order.lines.map(l => ({ label: l.label, qty: l.qty, total: l.total })),
    subtotal: order.subtotal,
    shipping: order.shipping,
    total: order.total,
    currency: order.currency,
    carrier: order.carrier,
    trackingNumber: order.tracking_number,
    createdAt: order.created_at,
    events: events(order.id).map(e => ({ status: e.status, at: e.created_at }))
  };
}

module.exports = { STATUSES, createPending, attachPayment, markPaid, updateStatus, findByNumber, findByIdempotencyKey, findByPaymentRef, publicView, events };
