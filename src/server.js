const config = require('./config');
const { createApp } = require('./app');

if (config.isProd && (!config.adminToken || (config.stripeSecretKey && !config.stripeWebhookSecret))) {
  console.error('Faltan ADMIN_TOKEN o STRIPE_WEBHOOK_SECRET.');
  process.exit(1);
}

const stripe = config.stripeSecretKey ? require('stripe')(config.stripeSecretKey) : null;
createApp({ stripe }).listen(config.port, () => console.log(`Tienda en ${config.baseUrl} (pagos: ${stripe ? 'Stripe' : 'sin configurar'})`));
