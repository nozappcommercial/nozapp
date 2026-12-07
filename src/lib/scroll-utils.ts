/**
 * smoothScrollTo
 * --------------
 * Scorrimento animato della pagina fino a un elemento, con Motion (framer-motion,
 * caricato solo al primo uso). Con "riduci movimento" salta direttamente.
 *
 * @param targetElement The DOM element to scroll to.
 * @param duration Duration of the animation in ms (default 1200).
 * @param offset Vertical offset from the target (default 0).
 */
export async function smoothScrollTo(targetElement: HTMLElement, duration: number = 1200, offset: number = 0) {
  const targetPos = Math.max(0, targetElement.offsetTop - offset);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo(0, targetPos);
    return;
  }
  const { animate } = await import('framer-motion');
  // Come prima: la promessa si risolve all'avvio, non alla fine dello scorrimento
  animate(window.scrollY, targetPos, {
    duration: duration / 1000,
    ease: [0.76, 0, 0.24, 1], // easeInOutQuart, come prima con anime.js
    onUpdate: (y) => window.scrollTo(0, y),
  });
}
