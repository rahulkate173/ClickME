import type { ActionResult } from '@clickme/shared';

export async function pressKey(key: string): Promise<ActionResult> {
  const target = (document.activeElement as HTMLElement | null) ?? document.body;
  const init: KeyboardEventInit = {
    key,
    code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
    bubbles: true,
    cancelable: true,
  };

  target.dispatchEvent(new KeyboardEvent('keydown', init));
  target.dispatchEvent(new KeyboardEvent('keypress', init));
  target.dispatchEvent(new KeyboardEvent('keyup', init));

  if (key === 'Escape' && target !== document.body) {
    target.blur();
  }

  return { success: true, message: `Pressed key ${key}` };
}
