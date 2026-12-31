import { describe, expect, it } from 'vitest';
import { UrlManager } from '../navigation/url-manager.js';

describe('UrlManager', () => {
  it('normalizes bare domains to https', () => {
    expect(UrlManager.normalize('github.com/rahulkate173/ClickME')).toBe(
      'https://github.com/rahulkate173/ClickME',
    );
  });

  it('turns plain phrases into search URLs', () => {
    expect(UrlManager.normalize('best typescript tutorials')).toBe(
      'https://www.google.com/search?q=best%20typescript%20tutorials',
    );
  });

  it('blocks dangerous protocols', () => {
    expect(() => UrlManager.normalize('javascript:alert(1)')).toThrow();
    expect(() => UrlManager.normalize('data:text/html,hi')).toThrow();
  });

  it('detects restricted browser pages', () => {
    expect(UrlManager.isRestrictedUrl('chrome://settings')).toBe(true);
    expect(UrlManager.isRestrictedUrl('https://chromewebstore.google.com/detail/xyz')).toBe(true);
    expect(UrlManager.isRestrictedUrl('https://example.com')).toBe(false);
  });
});
