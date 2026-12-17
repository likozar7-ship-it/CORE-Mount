# Tienda KORE Mount

Tienda de producto único: Node 22.13+, Express, SQLite integrado (`node:sqlite`), Stripe Checkout, Nodemailer. Sin framework de front: HTML, CSS y JS modular.

## Arrancar

```
npm install
cp .env.example .env   # rellenar
node --env-file=.env src/server.js
npm test
```

Sin `STRIPE_SECRET_KEY` la web funciona pero el pago devuelve "pagos no configurados". No hay pagos simulados.

## Stripe (modo pruebas)

1. Claves de prueba en dashboard.stripe.com → Developers → API keys.
2. Webhook a `https://tu-dominio.com/api/stripe/webhook` con los eventos `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`. En local: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
3. Tarjeta de prueba 4242 4242 4242 4242.

## Cómo funciona un pedido

- El navegador solo envía packs y cantidades. Precios, descuentos y envío se calculan en `src/pricing.js`.
- Cada carrito lleva una clave de idempotencia: reintentos o doble clic devuelven el mismo pedido y la misma sesión de Stripe.
- El pedido pasa a pagado solo con el webhook firmado (o consultando la sesión a Stripe en la página de confirmación). Eventos repetidos se ignoran y se comprueba que el importe pagado coincide con el pedido.
- No se guardan datos de tarjeta.

## Gestionar pedidos

```
curl -H "Authorization: Bearer $ADMIN_TOKEN" https://tu-dominio.com/api/admin/orders
curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"status":"shipped","carrier":"Correos","trackingNumber":"PQ123"}' \
  https://tu-dominio.com/api/admin/orders/K261217-ABC123/status
```

Estados: pending, paid, preparing, shipped, delivered, cancelled, refunded. Al pasar a `shipped` se envía el email de envío.

## Datos provisionales a sustituir

Todo en `src/config.js` y marcado en la web con la etiqueta "Provisional":
nombre de marca y producto, precio (29,90 €), descuentos de packs (15 % y 25 %), envío (3,95 €, gratis desde 40 €), países, stock, datos de empresa, email, renders SVG en `public/img/`, especificaciones del capítulo 04, plazos de entrega y textos legales en `public/legal/`.

## Renders

`scripts/render-blender.py` genera las imágenes del producto con Blender (Cycles): `python scripts/render-blender.py salida 128 herocut,hero,cara,perfil,movil` con el paquete `bpy` instalado. Son renders provisionales: sustituir por fotos reales del producto.
