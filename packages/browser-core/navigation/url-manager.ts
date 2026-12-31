const BLOCKED_PROTOCOLS = ['javascript:', 'data:', 'vbscript:'];

export class UrlManager {
  static normalize(rawUrl: string): string {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      throw new Error('URL cannot be empty');
    }

    const lower = trimmed.toLowerCase();
    for (const proto of BLOCKED_PROTOCOLS) {
      if (lower.startsWith(proto)) {
        throw new Error(`Blocked unsafe URL protocol: ${proto}`);
      }
    }

    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      return parsed.toString();
    }

    if (trimmed.includes(' ') || (!trimmed.includes('.') && !lower.startsWith('localhost'))) {
      return UrlManager.buildSearchUrl(trimmed);
    }

    const withProtocol = `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    return parsed.toString();
  }

  static buildSearchUrl(query: string): string {
    const encoded = encodeURIComponent(query.trim());
    return `https://www.google.com/search?q=${encoded}`;
  }

  static isRestrictedUrl(url?: string): boolean {
    if (!url) return true;
    const lower = url.toLowerCase();
    return (
      lower.startsWith('chrome://') ||
      lower.startsWith('chrome-extension://') ||
      lower.startsWith('edge://') ||
      lower.startsWith('about:') ||
      lower.startsWith('view-source:') ||
      lower.startsWith('https://chrome.google.com/webstore') ||
      lower.startsWith('https://chromewebstore.google.com')
    );
  }
}
