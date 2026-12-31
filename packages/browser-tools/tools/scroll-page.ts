import type { ActionResult, ScrollDirection } from '@clickme/shared';

export async function scrollPage(
  direction: ScrollDirection,
  amount = 500,
): Promise<ActionResult> {
  const delta = Math.max(50, Math.abs(amount));

  switch (direction) {
    case 'up':
      window.scrollBy({ top: -delta, behavior: 'smooth' });
      break;
    case 'down':
      window.scrollBy({ top: delta, behavior: 'smooth' });
      break;
    case 'top':
      window.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'bottom':
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
      break;
  }

  await new Promise((r) => setTimeout(r, 250));
  return {
    success: true,
    message: `Scrolled ${direction}${direction === 'up' || direction === 'down' ? ` (${delta}px)` : ''}`,
    data: { scrollY: Math.round(window.scrollY) },
  };
}
