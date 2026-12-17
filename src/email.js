const fs = require('node:fs');
const path = require('node:path');
const nodemailer = require('nodemailer');
const config = require('./config');

const transport = config.mail.host
  ? nodemailer.createTransport({
      host: config.mail.host,
      port: config.mail.port,
      secure: config.mail.port === 465,
      auth: config.mail.user ? { user: config.mail.user, pass: config.mail.pass } : undefined
    })
  : null;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = c => (c / 100).toLocaleString('es-ES', { style: 'currency', currency: config.shop.currency.toUpperCase() });

function layout(title, body) {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#0b0c0d;font-family:Helvetica,Arial,sans-serif;color:#e9ecec">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#121415;border:1px solid #1f3a38;border-radius:16px">
<tr><td style="padding:32px 32px 8px;font-weight:800;letter-spacing:.08em;font-size:14px;color:#5fe3d6">${esc(config.shop.brand)}</td></tr>
<tr><td style="padding:8px 32px 0;font-size:28px;font-weight:800;line-height:1.15">${esc(title)}</td></tr>
<tr><td style="padding:16px 32px 32px;font-size:15px;line-height:1.6;color:#b9c1c1">${body}</td></tr>
</table>
<p style="font-size:12px;color:#6b7474;margin-top:16px">${esc(config.shop.company)} · ${esc(config.shop.address)}</p>
</td></tr></table></body></html>`;
}

function linesTable(order) {
  const rows = order.lines.map(l => `<tr><td style="padding:6px 0">${esc(config.product.name)} · ${esc(l.label)} × ${l.qty}</td><td align="right">${money(l.total)}</td></tr>`).join('');
  return `<table width="100%" style="border-top:1px solid #23292a;margin:16px 0;color:#e9ecec;font-size:14px">${rows}
<tr><td style="padding:6px 0;color:#8a9494">Envío</td><td align="right">${order.shipping ? money(order.shipping) : 'Gratis'}</td></tr>
<tr><td style="padding:10px 0;font-weight:800">Total</td><td align="right" style="font-weight:800">${money(order.total)}</td></tr></table>`;
}

async function send(to, subject, html) {
  if (!to) return;
  if (!transport) {
    const dir = path.join('data', 'outbox');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${Date.now()}-${subject.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.html`);
    fs.writeFileSync(file, `<!-- to: ${esc(to)} -->\n${html}`);
    console.log(`[email] SMTP no configurado; guardado en ${file}`);
    return;
  }
  await transport.sendMail({ from: config.mail.from, to, subject, html });
}

function trackUrl(order) {
  return `${config.baseUrl}/seguimiento.html?pedido=${encodeURIComponent(order.number)}`;
}

async function orderConfirmed(order) {
  const html = layout('Pedido confirmado.', `Hola ${esc(order.name || '')}, hemos recibido tu pago. Tu número de pedido es <b style="color:#5fe3d6">${esc(order.number)}</b>.
${linesTable(order)}
Te avisaremos cuando salga del almacén. Puedes consultar el estado en cualquier momento:<br><br>
<a href="${trackUrl(order)}" style="display:inline-block;background:#5fe3d6;color:#041311;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700">Seguir mi pedido</a>`);
  await send(order.email, `Pedido ${order.number} confirmado`, html);
  if (config.mail.notify) await send(config.mail.notify, `Nuevo pedido ${order.number}`, html);
}

async function orderShipped(order) {
  const html = layout('Tu pedido va en camino.', `El pedido <b style="color:#5fe3d6">${esc(order.number)}</b> ha salido.
${order.carrier ? `<br>Transportista: <b>${esc(order.carrier)}</b>` : ''}${order.tracking_number ? `<br>Nº de seguimiento: <b>${esc(order.tracking_number)}</b>` : ''}<br><br>
<a href="${trackUrl(order)}" style="color:#5fe3d6">Ver estado del pedido</a>`);
  await send(order.email, `Pedido ${order.number} enviado`, html);
}

async function contactReceived(msg) {
  const html = layout('Nuevo mensaje de contacto', `<b>${esc(msg.name)}</b> &lt;${esc(msg.email)}&gt;${msg.order_number ? `<br>Pedido: ${esc(msg.order_number)}` : ''}<br><br>${esc(msg.body).replace(/\n/g, '<br>')}`);
  await send(config.mail.notify || config.shop.email, 'Contacto web', html);
}

module.exports = { orderConfirmed, orderShipped, contactReceived };
