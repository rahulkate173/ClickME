import type { PageContext } from '@clickme/shared';
import { ElementDetector } from './element-detector.js';
import { PageReader } from './page-reader.js';

export class DomExtractor {
  private readonly detector = new ElementDetector();
  private readonly reader = new PageReader();

  extract(includeOffscreen = false): PageContext {
    const elements = this.detector.detect(includeOffscreen);
    const docEl = document.documentElement;
    const maxScrollY = Math.max(0, (docEl?.scrollHeight ?? 0) - window.innerHeight);

    return {
      url: window.location.href,
      title: document.title || '',
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      scroll: {
        x: Math.round(window.scrollX),
        y: Math.round(window.scrollY),
        maxScrollY: Math.round(maxScrollY),
      },
      pageText: this.reader.readVisibleText(),
      elements,
      restricted: false,
    };
  }
}
