const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const config = require('./config');
const { db } = require('./db');
const { publicCatalog, validateCart } = require('./pricing');
const orders = require('./orders');
const mail = require('./email');

const buckets = new Map();
function rateLimit(name, max, windowMs) {
  return (req, res, next) => {
    const key = `${name}:${req.ip}`;
    const now = Date.now();
    const b = buckets.get(key) || { n: 0, reset: now + windowMs };
    if (now > b.reset) { b.n = 0; b.reset = now + windowMs; }
    b.n += 1;
    buckets.set(key, b);
    if (b.n > max) return res.status(429).json({ error: 'Demasiadas peticiones. Inténtalo en un momento.' });
    next();
  };
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now > b.reset) buckets.delete(k); }, 60000).unref();

function sameOrigin(req, res, next) {
  const origin = req.get('origin');
  if (origin && origin.replace(/\/$/, '') !== config.baseUrl) return res.status(403).json({ error: 'Origen no permitido' });
  next();
}

const isEmail = s => typeof s === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const cleanStr = (s, max) => (typeof s === 'string' ? s.trim().slice(0, max) : '');
const isUuid = s => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);

function createApp({ stripe } = {}) {
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self' https://checkout.stripe.com; base-uri 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
  });
  if (config.isProd) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
  if (!stripe) return res.status(404).end();
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), config.stripeWebhookSecret);
  } catch {
    return res.status(400).send('Firma no válida');
  }
  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const s = event.data.object;
      if (s.payment_status === 'paid') await confirmFromSession(s, event.id);
    }
    if (event.type === 'checkout.session.expired') {
      const order = orders.findByPaymentRef(event.data.object.id);
      if (order && order.status === 'pending') orders.updateStatus(order.number, 'cancelled', { note: 'Sesión de pago caducada' });
    }
    res.json({ received: true });
  } catch (e) {
    console.error('webhook', e);
    res.status(500).end();
  }
});

async function confirmFromSession(s, eventId) {
  if (s.payment_status !== 'paid') return null;
  const number = s.metadata && s.metadata.order_number;
  if (!number) return;
  const details = s.customer_details || {};
  const shipping = (s.collected_information && s.collected_information.shipping_details) || s.shipping_details || {};
  const { order, changed } = orders.markPaid({
    eventId,
    orderNumber: number,
    paymentRef: s.id,
    amountTotal: s.amount_total,
    email: details.email,
    name: shipping.name || details.name,
    phone: details.phone,
    address: shipping.address || details.address
  });
  if (changed) mail.orderConfirmed(order).catch(e => console.error('email', e));
  return order;
}

app.use(express.json({ limit: '20kb' }));

app.get('/api/catalog', (req, res) => res.json(publicCatalog()));

app.post('/api/checkout', sameOrigin, rateLimit('checkout', 20, 60000), async (req, res) => {
  if (!stripe) return res.status(503).json({ error: 'Los pagos todavía no están configurados en esta tienda.' });
  const { items, idempotencyKey } = req.body || {};
  if (!isUuid(idempotencyKey)) return res.status(400).json({ error: 'Solicitud no válida' });
  let cart;
  try { cart = validateCart(items); } catch (e) { return res.status(400).json({ error: e.message }); }

  const existing = orders.findByIdempotencyKey(idempotencyKey);
  if (existing) {
    if (existing.status === 'cancelled') return res.status(409).json({ error: 'La sesión de pago caducó.', retry: true });
    if (existing.status !== 'pending') return res.status(409).json({ error: 'Este pedido ya se ha pagado.', paid: true, order: existing.number });
    if (existing.total === cart.total && existing.checkout_url) return res.json({ url: existing.checkout_url, order: existing.number });
    if (existing.total !== cart.total) return res.status(409).json({ error: 'El carrito ha cambiado. Recarga la página.', reset: true });
  }

  const { order } = orders.createPending(idempotencyKey, cart);
  try {
    if (stripe) {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        locale: 'es',
        currency: config.shop.currency,
        line_items: cart.lines.map(l => ({
          quantity: l.qty,
          price_data: { currency: config.shop.currency, unit_amount: l.unitAmount, product_data: { name: `${config.product.name} · ${l.label}` } }
        })),
        shipping_address_collection: { allowed_countries: config.shop.shippingCountries },
        shipping_options: [{ shipping_rate_data: { type: 'fixed_amount', display_name: cart.shipping ? 'Envío estándar' : 'Envío gratuito', fixed_amount: { amount: cart.shipping, currency: config.shop.currency } } }],
        phone_number_collection: { enabled: true },
        metadata: { order_number: order.number },
        payment_intent_data: { metadata: { order_number: order.number } },
        success_url: `${config.baseUrl}/pedido.html?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${config.baseUrl}/#comprar`,
        expires_at: Math.floor(Date.now() / 1000) + 60 * 60
      }, { idempotencyKey: `checkout-${order.number}` });
      orders.attachPayment(order.number, session.id, session.url);
      return res.json({ url: session.url, order: order.number });
    }
    res.status(503).json({ error: 'Los pagos todavía no están configurados en esta tienda.' });
  } catch (e) {
    console.error('checkout', e);
    res.status(502).json({ error: 'No se pudo iniciar el pago. Inténtalo de nuevo.' });
  }
});

app.get('/api/orders/by-session/:ref', rateLimit('session', 60, 60000), async (req, res) => {
  const ref = String(req.params.ref).slice(0, 200);
  let order = orders.findByPaymentRef(ref);
  if (!order) return res.status(404).json({ error: 'Pedido no encontrado' });
  if (stripe && order.status === 'pending') {
    try {
      const s = await stripe.checkout.sessions.retrieve(ref);
      if (s.payment_status === 'paid') order = await confirmFromSession(s, null) || order;
    } catch (e) { console.error('retrieve', e.message); }
  }
  res.json(orders.publicView(orders.findByNumber(order.number)));
});

app.post('/api/track', sameOrigin, rateLimit('track', 10, 60000), (req, res) => {
  const number = cleanStr((req.body || {}).number, 40).toUpperCase();
  const email = cleanStr((req.body || {}).email, 254).toLowerCase();
  const order = number && orders.findByNumber(number);
  if (!order || !order.email || order.email.toLowerCase() !== email) {
    return res.status(404).json({ error: 'No encontramos un pedido con esos datos.' });
  }
  res.json(orders.publicView(order));
});

app.post('/api/subscribe', sameOrigin, rateLimit('sub', 5, 60000), (req, res) => {
  const { email, consent } = req.body || {};
  if (!isEmail(email) || consent !== true) return res.status(400).json({ error: 'Introduce un email válido y acepta la política de privacidad.' });
  db.prepare('INSERT OR IGNORE INTO subscribers (email) VALUES (?)').run(email.toLowerCase());
  res.json({ ok: true });
});

app.post('/api/contact', sameOrigin, rateLimit('contact', 5, 60000), (req, res) => {
  const b = req.body || {};
  const name = cleanStr(b.name, 120);
  const body = cleanStr(b.message, 4000);
  const orderNumber = cleanStr(b.order, 40);
  if (!name || !isEmail(b.email) || body.length < 5 || b.consent !== true) return res.status(400).json({ error: 'Revisa los campos del formulario.' });
  const msg = { name, email: b.email, order_number: orderNumber || null, body };
  db.prepare('INSERT INTO messages (name, email, order_number, body) VALUES (?, ?, ?, ?)').run(msg.name, msg.email, msg.order_number, msg.body);
  mail.contactReceived(msg).catch(e => console.error('email', e));
  res.json({ ok: true });
});

function admin(req, res, next) {
  const token = (req.get('authorization') || '').replace(/^Bearer /, '');
  const a = Buffer.from(token);
  const b = Buffer.from(config.adminToken);
  if (!config.adminToken || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'No autorizado' });
  next();
}

app.get('/api/admin/orders', rateLimit('admin', 60, 60000), admin, (req, res) => {
  const rows = db.prepare("SELECT number, status, email, name, total, units, carrier, tracking_number, created_at, paid_at FROM orders WHERE status != 'pending' OR created_at > datetime('now','-1 day') ORDER BY id DESC LIMIT 200").all();
  res.json(rows);
});

app.get('/api/admin/orders/:number', rateLimit('admin', 60, 60000), admin, (req, res) => {
  const order = orders.findByNumber(req.params.number);
  if (!order) return res.status(404).json({ error: 'No encontrado' });
  res.json({ ...order, events: orders.events(order.id) });
});

app.post('/api/admin/orders/:number/status', rateLimit('admin', 60, 60000), admin, async (req, res) => {
  const b = req.body || {};
  try {
    const before = orders.findByNumber(req.params.number);
    const order = orders.updateStatus(req.params.number, b.status, { carrier: cleanStr(b.carrier, 60), trackingNumber: cleanStr(b.trackingNumber, 80), note: cleanStr(b.note, 300) });
    if (order.status === 'shipped' && before.status !== 'shipped') mail.orderShipped(order).catch(e => console.error('email', e));
    res.json(order);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'], maxAge: config.isProd ? '1h' : 0 }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, '..', 'public', '404.html')));

return app;
}

module.exports = { createApp };
