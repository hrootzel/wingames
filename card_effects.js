export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function motionEnabled() {
  return !reducedMotion.matches && !document.getElementById('instant')?.checked;
}

export function dealCard(wrap, delay = 0) {
  if (!motionEnabled()) return;
  wrap.animate([
    { opacity: 0, transform: 'perspective(600px) translateY(-22px) rotateY(85deg)' },
    { opacity: 1, transform: 'perspective(600px) translateY(0) rotateY(0)' },
  ], { duration: 170, delay, fill: 'backwards', easing: 'ease-out' });
}

export function burstStars(container, bursts) {
  if (!motionEnabled()) return;
  for (let burst = 0; burst < bursts; burst++) {
    for (let i = 0; i < 24; i++) {
      const spark = document.createElement('i');
      spark.className = 'spark';
      spark.style.left = [50, 22, 78, 38, 62][burst % 5] + '%';
      spark.style.top = (burst % 2 ? 48 : 22) + '%';
      const angle = i * Math.PI / 12;
      const r = i % 2 ? 95 : 155;
      container.append(spark);
      const animation = spark.animate([
        { transform: 'scale(0.4)', opacity: 1 },
        { transform: 'translate(' + r * Math.cos(angle) + 'px,' + r * Math.sin(angle) + 'px) rotate(135deg)', opacity: 0 },
      ], { delay: 260 + burst * 200, duration: 850, easing: 'ease-out', fill: 'both' });
      animation.onfinish = () => spark.remove();
    }
  }
}

export const glow = [
  { filter: 'brightness(1)' },
  { filter: 'brightness(1.45) drop-shadow(0 0 8px #ffd56a)' },
  { filter: 'brightness(1)' },
];

let counterFrame;
export function countPayout(payout, update, delay = 250) {
  cancelAnimationFrame(counterFrame);
  if (!motionEnabled()) return update(payout);
  const start = performance.now() + delay;
  const duration = payout >= 125 ? 950 : 350;
  function count(now) {
    const fraction = Math.min(1, Math.max(0, (now - start) / duration));
    const paid = fraction === 1 ? payout : Math.floor(payout * fraction);
    update(paid);
    if (fraction < 1) counterFrame = requestAnimationFrame(count);
  }
  count(performance.now());
}

export function clearEffects(elements) {
  cancelAnimationFrame(counterFrame);
  document.querySelectorAll('.spark').forEach(el => el.remove());
  for (const el of elements) el.getAnimations().forEach(animation => animation.cancel());
}

export function invalidMove() {
  if (!motionEnabled()) return;
  const target = document.querySelector('.board .selected') || document.querySelector('.board');
  target?.animate([{ translate: '0' }, { translate: '-3px' }, { translate: '3px' }, { translate: '0' }],
    { duration: 140 });
}
