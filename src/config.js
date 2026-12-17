const env = process.env;

const config = {
  port: Number(env.PORT || 3000),
  baseUrl: (env.BASE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  isProd: env.NODE_ENV === 'production',
  stripeSecretKey: env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
  adminToken: env.ADMIN_TOKEN || '',
  dbPath: env.DB_PATH || 'data/tienda.db',
  mail: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.MAIL_FROM || 'KORE <pedidos@example.com>',
    notify: env.SHOP_NOTIFY_EMAIL || ''
  },
  shop: {
    brand: 'KORE',
    company: 'Nombre de la empresa S.L. (PROVISIONAL)',
    taxId: 'NIF PROVISIONAL',
    address: 'Dirección fiscal PROVISIONAL',
    email: 'hola@example.com',
    currency: 'eur',
    shippingCountries: ['ES', 'PT']
  },
  product: {
    sku: 'KORE-MOUNT-01',
    name: 'KORE Mount',
    tagline: 'Soporte magnético para móvil',
    unitPrice: 2990,
    compareAtPrice: null,
    stock: 500
  },
  packs: [
    { id: 'p1', units: 1, discountPct: 0, label: '1 unidad' },
    { id: 'p2', units: 2, discountPct: 15, label: '2 unidades' },
    { id: 'p3', units: 3, discountPct: 25, label: '3 unidades', featured: true }
  ],
  shipping: {
    flatRate: 395,
    freeFrom: 4000
  },
  limits: {
    maxQtyPerLine: 10,
    maxUnitsPerOrder: 30
  }
};

module.exports = config;
