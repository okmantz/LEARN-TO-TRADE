// Celebration: a small burst of candles when an answer is right.
export function burst(el, power = 1) {
  if (typeof document === 'undefined' || !el?.getBoundingClientRect || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height * .45;
  const layer = document.createElement('div'); layer.className = 'burst'; layer.setAttribute('aria-hidden', 'true');
  const hues = ['var(--mint)', 'var(--mint)', 'var(--violet)', 'var(--gold)', 'var(--blue)'];
  for (let n = 0; n < 22 * power; n++) {
    const p = document.createElement('i'), a = Math.random() * Math.PI * 2, d = (50 + Math.random() * 110) * power, h = 8 + Math.random() * 12;
    p.style.cssText = `left:${cx}px;top:${cy}px;height:${h}px;color:${hues[n % hues.length]}`;
    layer.append(p);
    p.animate([
      { transform: 'translate(0,0) rotate(0deg) scale(.4)', opacity: 1 },
      { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 30}px) rotate(${Math.random() * 180 - 90}deg) scale(1)`, opacity: 1, offset: .6 },
      { transform: `translate(${Math.cos(a) * d * 1.2}px,${Math.sin(a) * d + 50}px) rotate(${Math.random() * 360 - 180}deg) scale(.6)`, opacity: 0 },
    ], { duration: 800 + Math.random() * 500, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' });
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 1500);
}
