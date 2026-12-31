import { MAX_EXTRACTED_ELEMENTS, type InteractiveElement } from '@clickme/shared';

const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'textarea',
  'select',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="combobox"]',
  '[role="textbox"]',
  '[role="searchbox"]',
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const CLICKME_ATTR = 'data-clickme-id';
const OVERLAY_ID = 'clickme-highlight-overlay';

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }

  const rect = el.getBoundingClientRect();
  return rect.width > 1 && rect.height > 1;
}

function isInViewport(rect: DOMRect): boolean {
  return (
    rect.bottom >= 0 &&
    rect.right >= 0 &&
    rect.top <= window.innerHeight &&
    rect.left <= window.innerWidth
  );
}

function cleanText(raw: string | null | undefined, maxLen = 100): string {
  if (!raw) return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function extractElementText(el: HTMLElement): string {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'submit' || el.type === 'button' || el.type === 'reset') {
      return cleanText(el.value);
    }
    return '';
  }
  if (el instanceof HTMLSelectElement) {
    const selected = el.selectedOptions[0];
    return cleanText(selected?.textContent ?? '');
  }
  return cleanText(el.innerText || el.textContent);
}

export class ElementDetector {
  clearIds(): void {
    document.querySelectorAll(`[${CLICKME_ATTR}]`).forEach((el) => {
      el.removeAttribute(CLICKME_ATTR);
    });
  }

  detect(includeOffscreen = false): InteractiveElement[] {
    this.clearIds();

    const candidates = Array.from(document.querySelectorAll<HTMLElement>(INTERACTIVE_SELECTOR));
    const visible: Array<{ el: HTMLElement; inViewport: boolean }> = [];

    for (const el of candidates) {
      if (!isElementVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      const inView = isInViewport(rect);
      if (!includeOffscreen && !inView) continue;
      visible.push({ el, inViewport: inView });
    }

    visible.sort((a, b) => Number(b.inViewport) - Number(a.inViewport));

    const results: InteractiveElement[] = [];
    const limited = visible.slice(0, MAX_EXTRACTED_ELEMENTS);

    limited.forEach(({ el, inViewport }, idx) => {
      const id = idx + 1;
      el.setAttribute(CLICKME_ATTR, String(id));

      const tag = el.tagName.toLowerCase();
      const role = el.getAttribute('role') ?? undefined;
      const ariaLabel = cleanText(el.getAttribute('aria-label')) || undefined;
      const placeholder =
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
          ? cleanText(el.placeholder) || undefined
          : undefined;
      const inputType = el instanceof HTMLInputElement ? el.type || 'text' : undefined;
      const value =
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
          ? el.type === 'password'
            ? el.value
              ? '***'
              : ''
            : cleanText(el.value, 80) || undefined
          : el.isContentEditable
            ? cleanText(el.textContent, 80) || undefined
            : undefined;
      const href = el instanceof HTMLAnchorElement ? el.href || undefined : undefined;
      const disabled =
        (el as HTMLButtonElement).disabled === true ||
        el.getAttribute('aria-disabled') === 'true' ||
        undefined;

      results.push({
        id,
        tag,
        ...(role ? { role } : {}),
        text: extractElementText(el),
        ...(placeholder ? { placeholder } : {}),
        ...(ariaLabel ? { ariaLabel } : {}),
        ...(inputType ? { type: inputType } : {}),
        ...(value ? { value } : {}),
        ...(href ? { href } : {}),
        ...(disabled ? { disabled } : {}),
        inViewport,
      });
    });

    return results;
  }

  getById(elementId: number): HTMLElement | null {
    return document.querySelector<HTMLElement>(`[${CLICKME_ATTR}="${elementId}"]`);
  }

  highlight(el: HTMLElement, label?: string, durationMs = 700): void {
    const existing = document.getElementById(OVERLAY_ID);
    if (existing) existing.remove();

    const rect = el.getBoundingClientRect();
    const overlay = document.createElement('div');
    overlay.id = OVERLAY_ID;
    Object.assign(overlay.style, {
      position: 'fixed',
      left: `${Math.max(0, rect.left - 3)}px`,
      top: `${Math.max(0, rect.top - 3)}px`,
      width: `${Math.max(12, rect.width + 6)}px`,
      height: `${Math.max(12, rect.height + 6)}px`,
      border: '2px solid #FFFFFF',
      boxShadow: '0 0 0 2px #000000, 0 8px 24px rgba(0, 0, 0, 0.45)',
      borderRadius: '6px',
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
      zIndex: '2147483647',
      pointerEvents: 'none',
      transition: 'opacity 180ms ease',
    });

    if (label) {
      const badge = document.createElement('span');
      badge.textContent = label;
      Object.assign(badge.style, {
        position: 'absolute',
        top: '-22px',
        left: '0',
        backgroundColor: '#000000',
        color: '#FFFFFF',
        border: '1px solid #FFFFFF',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '10px',
        fontWeight: '700',
        padding: '2px 6px',
        borderRadius: '4px',
        whiteSpace: 'nowrap',
      });
      overlay.appendChild(badge);
    }

    document.documentElement.appendChild(overlay);

    window.setTimeout(() => {
      overlay.style.opacity = '0';
      window.setTimeout(() => overlay.remove(), 200);
    }, durationMs);
  }
}
