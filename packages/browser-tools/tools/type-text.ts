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

function setNativeInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
}

function dispatchEnter(el: HTMLElement): void {
  const init: KeyboardEventInit = {
    key: 'Enter',
    code: 'Enter',
    keyCode: 13,
    which: 13,
    bubbles: true,
    cancelable: true,
  };
  el.dispatchEvent(new KeyboardEvent('keydown', init));
  el.dispatchEvent(new KeyboardEvent('keypress', init));
  el.dispatchEvent(new KeyboardEvent('keyup', init));

  if (el instanceof HTMLInputElement && el.form) {
    if (typeof el.form.requestSubmit === 'function') {
      el.form.requestSubmit();
    } else {
      el.form.submit();
    }
  }
}

export async function typeText(
  target: string | number,
  text: string,
  options: { pressEnter?: boolean; highlight?: boolean } = {},
): Promise<ActionResult> {
  const el = resolveElement(target);
  if (!el) {
    return { success: false, message: `Element ${target} not found` };
  }

  el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  if (options.highlight !== false) {
    new ElementDetector().highlight(el, `TYPE #${target}`);
    await new Promise((r) => setTimeout(r, 140));
  }

  el.focus({ preventScroll: true });

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    setNativeInputValue(el, text);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (el.isContentEditable) {
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(el);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    const inserted =
      typeof document.execCommand === 'function'
        ? document.execCommand('insertText', false, text)
        : false;
    if (!inserted) {
      el.textContent = text;
      el.dispatchEvent(
        new InputEvent('beforeinput', { bubbles: true, cancelable: true, data: text, inputType: 'insertText' }),
      );
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    }
  } else {
    return {
      success: false,
      message: `Element #${target} (${el.tagName.toLowerCase()}) is not a text input or contenteditable`,
    };
  }

  if (options.pressEnter) {
    dispatchEnter(el);
  }

  return {
    success: true,
    message: `Typed "${text.slice(0, 40)}" into #${target}${options.pressEnter ? ' + Enter' : ''}`,
  };
}
