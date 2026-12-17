const config = require('./config');
const { createApp } = require('./app');

if (config.isProd && (!config.stripeSecretKey || !config.stripeWebhookSecret || !config.adminToken)) {
  console.error('Faltan STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET o ADMIN_TOKEN.');
  process.exit(1);
}

const stripe = config.stripeSecretKey ? require('stripe')(config.stripeSecretKey) : null;
createApp({ stripe }).listen(config.port, () => console.log(`Tienda en ${config.baseUrl} (pagos: ${stripe ? 'Stripe' : 'sin configurar'})`));
