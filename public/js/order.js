import { api } from './api.js';
import { cart } from './cart.js';
import { renderOrder } from './track.js';

const ref = new URLSearchParams(location.search).get('session_id');
const title = document.querySelector('[data-order-title]');
const text = document.querySelector('[data-order-text]');
const body = document.querySelector('[data-order-body]');

async function check(attempt = 0) {
  if (!ref) {
    title.textContent = 'Pedido no encontrado.';
    text.textContent = 'Si has pagado, revisa tu email o consulta el seguimiento.';
    return;
  }
  try {
    const o = await api(`/api/orders/by-session/${encodeURIComponent(ref)}`);
    if (o.status === 'pending' && attempt < 10) return setTimeout(() => check(attempt + 1), 2000);
    if (o.status === 'pending') {
      title.textContent = 'Pago en proceso.';
      text.textContent = 'Stripe todavía no ha confirmado el pago. Te enviaremos un email en cuanto se confirme.';
      return;
    }
    if (o.status === 'cancelled') {
      title.textContent = 'Pago no completado.';
      text.textContent = 'La sesión de pago caducó. Tu carrito sigue guardado.';
      return;
    }
    cart.clear();
    title.innerHTML = 'Pedido <span class="accent-text">confirmado.</span>';
    text.textContent = 'Te hemos enviado un email con el resumen. Guarda tu número de pedido para el seguimiento.';
    body.innerHTML = renderOrder(o) + '<p style="margin-top:20px"><a class="btn btn-ghost" href="/">Volver a la tienda</a></p>';
  } catch (e) {
    title.textContent = 'No encontramos el pedido.';
    text.textContent = e.message;
  }
}
check();
