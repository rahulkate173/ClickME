import { MAX_PAGE_TEXT_LENGTH } from '@clickme/shared';

export class PageReader {
  readVisibleText(maxLength = MAX_PAGE_TEXT_LENGTH): string {
    const root =
      document.querySelector('main') ??
      document.querySelector('article') ??
      document.querySelector('[role="main"]') ??
      document.body;

    if (!root) return '';

    const raw = (root as HTMLElement).innerText || root.textContent || '';
    const normalized = raw.replace(/\s+/g, ' ').trim();
    return normalized.slice(0, maxLength);
  }

  extractSelectorText(selector?: string, maxLength = MAX_PAGE_TEXT_LENGTH * 2): string {
    if (!selector) {
      return this.readVisibleText(maxLength);
    }

    const matches = Array.from(document.querySelectorAll<HTMLElement>(selector));
    if (matches.length === 0) {
      throw new Error(`No elements matched selector: ${selector}`);
    }

    const combined = matches
      .map((el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');

    return combined.slice(0, maxLength);
  }
}
