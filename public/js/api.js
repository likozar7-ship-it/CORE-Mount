export async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    const err = new Error(data.error || 'Ha ocurrido un error. Inténtalo de nuevo.');
    Object.assign(err, data, { status: res.status });
    throw err;
  }
  return data;
}

export const money = cents => (cents / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let catalogPromise;
export function catalog() {
  catalogPromise ||= api('/api/catalog');
  return catalogPromise;
}

export const STATUS_LABELS = {
  pending: 'Pendiente de pago',
  paid: 'Pago confirmado',
  preparing: 'Preparando el envío',
  shipped: 'Enviado',
  delivered: 'Entregado',
  cancelled: 'Cancelado',
  refunded: 'Reembolsado'
};
