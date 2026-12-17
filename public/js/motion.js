const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function scrub(el) {
  const frames = Number(el.dataset.frames);
  const cols = Number(el.dataset.cols);
  const fw = Number(el.dataset.fw);
  const fh = Number(el.dataset.fh);
  const canvas = document.createElement('canvas');
  canvas.width = fw;
  canvas.height = fh;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const sheet = new Image();
  let current = -1;
  const draw = i => {
    if (i === current) return;
    current = i;
    ctx.drawImage(sheet, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh, 0, 0, fw, fh);
  };
  const update = () => {
    const track = el.closest('[data-scrub-track]') || el;
    const r = track.getBoundingClientRect();
    const p = (innerHeight * 0.75 - r.top) / Math.max(1, r.height - innerHeight * 0.25);
    draw(Math.round(Math.max(0, Math.min(1, p)) * (frames - 1)));
  };
  sheet.onload = () => {
    el.appendChild(canvas);
    let ticking = false;
    addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => { update(); ticking = false; });
    }, { passive: true });
    addEventListener('resize', update);
    update();
  };
  new IntersectionObserver(([e], io) => {
    if (e.isIntersecting) { io.disconnect(); sheet.src = el.dataset.sprite; }
  }, { rootMargin: '800px' }).observe(el);
}

if (!reduced) document.querySelectorAll('[data-sprite]').forEach(scrub);
