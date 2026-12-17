import { api } from './api.js';

const form = document.querySelector('[data-contact]');
form.addEventListener('submit', async e => {
  e.preventDefault();
  const msg = form.querySelector('.form-msg');
  msg.className = 'form-msg';
  if (!form.checkValidity()) {
    const bad = form.querySelector(':invalid');
    msg.textContent = bad.type === 'checkbox' ? 'Acepta la política de privacidad para enviar el mensaje.' : `Revisa el campo «${form.querySelector(`label[for="${bad.id}"]`).textContent}».`;
    msg.classList.add('err');
    bad.focus();
    return;
  }
  const btn = form.querySelector('button');
  btn.disabled = true;
  try {
    await api('/api/contact', { name: form.name.value, email: form.email.value, order: form.order.value, message: form.message.value, consent: form.consent.checked });
    form.reset();
    msg.textContent = 'Mensaje enviado. Te responderemos por email.';
    msg.classList.add('ok');
  } catch (err) {
    msg.textContent = err.message;
    msg.classList.add('err');
  } finally {
    btn.disabled = false;
  }
});
