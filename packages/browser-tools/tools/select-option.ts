import type { ActionResult } from '@clickme/shared';
import { ElementDetector } from '@clickme/browser-core';

export async function selectOption(
  elementId: number,
  value: string,
  options: { highlight?: boolean } = {},
): Promise<ActionResult> {
  const el = new ElementDetector().getById(elementId);
  if (!el) {
    return { success: false, message: `Element #${elementId} not found` };
  }
  if (!(el instanceof HTMLSelectElement)) {
    return {
      success: false,
      message: `Element #${elementId} (${el.tagName.toLowerCase()}) is not a <select>`,
    };
  }

  el.scrollIntoView({ block: 'center', behavior: 'instant' });
  if (options.highlight !== false) {
    new ElementDetector().highlight(el, `SELECT #${elementId}`);
    await new Promise((r) => setTimeout(r, 140));
  }

  const targetLower = value.trim().toLowerCase();
  const matched = Array.from(el.options).find(
    (opt) =>
      opt.value === value ||
      opt.value.toLowerCase() === targetLower ||
      (opt.textContent ?? '').trim().toLowerCase() === targetLower,
  );

  if (!matched) {
    return { success: false, message: `Option "${value}" not found in select #${elementId}` };
  }

  el.value = matched.value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));

  return {
    success: true,
    message: `Selected "${matched.textContent?.trim() || matched.value}" in #${elementId}`,
  };
}
