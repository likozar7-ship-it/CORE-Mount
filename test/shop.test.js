const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.DB_PATH = path.join(os.tmpdir(), `kore-test-${process.pid}.db`);
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.ADMIN_TOKEN = 'admin-test-token-123';
process.env.BASE_URL = 'http://localhost:0';

const Stripe = require('stripe');
const { createApp } = require('../src/app');
const { validateCart, publicCatalog } = require('../src/pricing');
const orders = require('../src/orders');
const config = require('../src/config');

const created = [];
const stripe = Stripe('sk_test_dummy');
stripe.checkout.sessions.create = async (params, opts) => {
  created.push({ params, opts });
  const id = `cs_test_${created.length}`;
  return { id, url: `https://checkout.stripe.com/c/pay/${id}` };
};
const sessions = new Map();
stripe.checkout.sessions.retrieve = async id => sessions.get(id) || { id, payment_status: 'unpaid' };

let server, base;
before(async () => {
  server = createApp({ stripe }).listen(0);
  await new Promise(r => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (p, body, headers = {}) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

function signedEvent(type, object, id = `evt_${crypto.randomUUID()}`) {
  const payload = JSON.stringify({ id, type, data: { object } });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET });
  return { payload, header };
}

function paidSession(id, orderNumber, amount) {
  return { id, payment_status: 'paid', amount_total: amount, metadata: { order_number: orderNumber }, customer_details: { email: 'cliente@example.test', name: 'Cliente Prueba' }, collected_information: { shipping_details: { name: 'Cliente Prueba', address: { line1: 'Calle 1', city: 'Madrid', postal_code: '28001', country: 'ES' } } } };
}

test('precios de packs calculados en servidor', () => {
  const c = publicCatalog();
  const unit = config.product.unitPrice;
  assert.equal(c.packs[0].price, unit);
  assert.equal(c.packs[1].price, Math.round(unit * 2 * 0.85));
  assert.equal(c.packs[2].price, Math.round(unit * 3 * 0.75));
});

test('carrito: subtotal, envío y envío gratis', () => {
  const one = validateCart([{ packId: 'p1', qty: 1 }]);
  assert.equal(one.subtotal, config.product.unitPrice);
  assert.equal(one.shipping, config.shipping.flatRate);
  assert.equal(one.total, one.subtotal + one.shipping);
  const big = validateCart([{ packId: 'p3', qty: 1 }]);
  assert.equal(big.shipping, big.subtotal >= config.shipping.freeFrom ? 0 : config.shipping.flatRate);
});

test('carrito: fusiona líneas repetidas y rechaza entradas inválidas', () => {
  const c = validateCart([{ packId: 'p1', qty: 1 }, { packId: 'p1', qty: 2 }]);
  assert.equal(c.lines.length, 1);
  assert.equal(c.lines[0].qty, 3);
  assert.throws(() => validateCart([]));
  assert.throws(() => validateCart([{ packId: 'x', qty: 1 }]));
  assert.throws(() => validateCart([{ packId: 'p1', qty: 0 }]));
  assert.throws(() => validateCart([{ packId: 'p1', qty: 1.5 }]));
  assert.throws(() => validateCart([{ packId: 'p1', qty: 11 }]));
  assert.throws(() => validateCart([{ packId: 'p3', qty: 10 }, { packId: 'p2', qty: 10 }]));
});

test('checkout ignora precios enviados por el navegador', async () => {
  const r = await post('/api/checkout', { items: [{ packId: 'p1', qty: 1, price: 1 }], idempotencyKey: crypto.randomUUID(), total: 1 });
  assert.equal(r.status, 200);
  const last = created.at(-1).params;
  assert.equal(last.line_items[0].price_data.unit_amount, config.product.unitPrice);
  assert.equal(last.shipping_options[0].shipping_rate_data.fixed_amount.amount, config.shipping.flatRate);
});

test('checkout: reintento con la misma clave no duplica pedido ni sesión', async () => {
  const key = crypto.randomUUID();
  const before = created.length;
  const a = await (await post('/api/checkout', { items: [{ packId: 'p2', qty: 1 }], idempotencyKey: key })).json();
  const b = await (await post('/api/checkout', { items: [{ packId: 'p2', qty: 1 }], idempotencyKey: key })).json();
  assert.equal(a.order, b.order);
  assert.equal(a.url, b.url);
  assert.equal(created.length, before + 1);
});

test('checkout rechaza origen ajeno y datos inválidos', async () => {
  let r = await post('/api/checkout', { items: [{ packId: 'p1', qty: 1 }], idempotencyKey: crypto.randomUUID() }, { origin: 'https://evil.example' });
  assert.equal(r.status, 403);
  r = await post('/api/checkout', { items: [{ packId: 'p1', qty: 1 }], idempotencyKey: 'no-uuid' });
  assert.equal(r.status, 400);
  r = await post('/api/checkout', { items: [{ packId: 'p1', qty: 99 }], idempotencyKey: crypto.randomUUID() });
  assert.equal(r.status, 400);
});

test('webhook: firma inválida rechazada', async () => {
  const r = await fetch(base + '/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=bad' }, body: '{}' });
  assert.equal(r.status, 400);
});

test('webhook: confirma pago una sola vez aunque se repita', async () => {
  const { order, url } = await (await post('/api/checkout', { items: [{ packId: 'p1', qty: 2 }], idempotencyKey: crypto.randomUUID() })).json();
  const o = orders.findByNumber(order);
  assert.equal(o.status, 'pending');
  const sess = paidSession(o.payment_ref, order, o.total);
  const ev = signedEvent('checkout.session.completed', sess, 'evt_repeat_1');
  for (let i = 0; i < 3; i++) {
    const r = await fetch(base + '/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': ev.header }, body: ev.payload });
    assert.equal(r.status, 200);
  }
  const ev2 = signedEvent('checkout.session.completed', sess);
  await fetch(base + '/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': ev2.header }, body: ev2.payload });
  const paid = orders.findByNumber(order);
  assert.equal(paid.status, 'paid');
  assert.equal(orders.events(paid.id).filter(e => e.status === 'paid').length, 1);
  const again = await post('/api/checkout', { items: [{ packId: 'p1', qty: 2 }], idempotencyKey: o.idempotency_key });
  assert.equal(again.status, 409);
  assert.ok(url);
});

test('webhook: importe distinto no marca el pedido como pagado', async () => {
  const { order } = await (await post('/api/checkout', { items: [{ packId: 'p1', qty: 1 }], idempotencyKey: crypto.randomUUID() })).json();
  const o = orders.findByNumber(order);
  const ev = signedEvent('checkout.session.completed', paidSession(o.payment_ref, order, 1));
  const r = await fetch(base + '/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': ev.header }, body: ev.payload });
  assert.equal(r.status, 500);
  assert.equal(orders.findByNumber(order).status, 'pending');
});

test('webhook: sesión caducada cancela y permite reintentar con nueva clave', async () => {
  const key = crypto.randomUUID();
  const { order } = await (await post('/api/checkout', { items: [{ packId: 'p1', qty: 1 }], idempotencyKey: key })).json();
  const o = orders.findByNumber(order);
  const ev = signedEvent('checkout.session.expired', { id: o.payment_ref });
  await fetch(base + '/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': ev.header }, body: ev.payload });
  assert.equal(orders.findByNumber(order).status, 'cancelled');
  const r = await post('/api/checkout', { items: [{ packId: 'p1', qty: 1 }], idempotencyKey: key });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).retry, true);
});

test('página de confirmación sin webhook consulta a Stripe', async () => {
  const { order } = await (await post('/api/checkout', { items: [{ packId: 'p3', qty: 1 }], idempotencyKey: crypto.randomUUID() })).json();
  const o = orders.findByNumber(order);
  let r = await (await fetch(`${base}/api/orders/by-session/${o.payment_ref}`)).json();
  assert.equal(r.status, 'pending');
  sessions.set(o.payment_ref, paidSession(o.payment_ref, order, o.total));
  r = await (await fetch(`${base}/api/orders/by-session/${o.payment_ref}`)).json();
  assert.equal(r.status, 'paid');
  assert.equal(r.email, undefined);
});

test('seguimiento exige número y email correctos', async () => {
  const { order } = await (await post('/api/checkout', { items: [{ packId: 'p1', qty: 1 }], idempotencyKey: crypto.randomUUID() })).json();
  const o = orders.findByNumber(order);
  sessions.set(o.payment_ref, paidSession(o.payment_ref, order, o.total));
  await fetch(`${base}/api/orders/by-session/${o.payment_ref}`);
  let r = await post('/api/track', { number: order, email: 'otro@example.test' });
  assert.equal(r.status, 404);
  r = await post('/api/track', { number: order.toLowerCase(), email: 'CLIENTE@example.test' });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).status, 'paid');
});

test('estados de pedido: admin protegido y transiciones', async () => {
  const { order } = await (await post('/api/checkout', { items: [{ packId: 'p1', qty: 1 }], idempotencyKey: crypto.randomUUID() })).json();
  let r = await post(`/api/admin/orders/${order}/status`, { status: 'shipped' }, { authorization: 'Bearer mal' });
  assert.equal(r.status, 401);
  r = await post(`/api/admin/orders/${order}/status`, { status: 'volando' }, { authorization: `Bearer ${process.env.ADMIN_TOKEN}` });
  assert.equal(r.status, 400);
  r = await post(`/api/admin/orders/${order}/status`, { status: 'shipped', carrier: 'Correos', trackingNumber: 'PQ123' }, { authorization: `Bearer ${process.env.ADMIN_TOKEN}` });
  assert.equal(r.status, 200);
  const o = orders.findByNumber(order);
  assert.equal(o.status, 'shipped');
  assert.equal(o.tracking_number, 'PQ123');
});

test('contacto y newsletter validan entradas', async () => {
  assert.equal((await post('/api/subscribe', { email: 'mal', consent: true })).status, 400);
  assert.equal((await post('/api/subscribe', { email: 'a@example.test', consent: false })).status, 400);
  assert.equal((await post('/api/subscribe', { email: 'a@example.test', consent: true })).status, 200);
  assert.equal((await post('/api/contact', { name: 'A', email: 'a@example.test', message: 'hola que tal', consent: true })).status, 200);
  assert.equal((await post('/api/contact', { name: '', email: 'a@example.test', message: 'hola', consent: true })).status, 400);
});

test('cabeceras de seguridad y JSON grande rechazado', async () => {
  const r = await fetch(base + '/');
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  const big = await post('/api/contact', JSON.stringify({ message: 'x'.repeat(50000) }));
  assert.equal(big.status, 413);
});
