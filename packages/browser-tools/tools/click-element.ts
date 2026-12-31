import type { ActionResult } from '@clickme/shared';
import { ElementDetector } from '@clickme/browser-core';

function resolveElement(target: string | number): HTMLElement | null {
  if (typeof target === 'number') {
    return new ElementDetector().getById(target);
  }
  const numeric = Number(target);
  if (Number.isInteger(numeric) && numeric > 0 && String(numeric) === target.trim()) {
    return new ElementDetector().getById(numeric);
  }
  return document.querySelector<HTMLElement>(target);
}

export async function clickElement(
  target: string | number,
  options: { highlight?: boolean } = {},
): Promise<ActionResult> {
  const el = resolveElement(target);
  if (!el) {
    return { success: false, message: `Element ${target} not found` };
  }

  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  if (options.highlight !== false) {
    new ElementDetector().highlight(el, `CLICK #${target}`);
    await new Promise((r) => setTimeout(r, 140));
  }

  el.focus({ preventScroll: true });

  const rect = el.getBoundingClientRect();
  const clientX = rect.left + rect.width / 2;
  const clientY = rect.top + rect.height / 2;
  const eventInit: MouseEventInit = {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX,
    clientY,
    button: 0,
  };

  el.dispatchEvent(new PointerEvent('pointerdown', { ...eventInit, pointerId: 1, pointerType: 'mouse' }));
  el.dispatchEvent(new MouseEvent('mousedown', eventInit));
  el.dispatchEvent(new PointerEvent('pointerup', { ...eventInit, pointerId: 1, pointerType: 'mouse' }));
  el.dispatchEvent(new MouseEvent('mouseup', eventInit));
  el.click();

  return {
    success: true,
    message: `Clicked element #${target} (${el.tagName.toLowerCase()})`,
  };
}
