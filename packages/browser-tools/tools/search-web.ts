import type { ActionResult } from '@clickme/shared';
import { TabManager, UrlManager } from '@clickme/browser-core';

const tabs = new TabManager();

export async function searchWeb(query: string): Promise<ActionResult> {
  const url = UrlManager.buildSearchUrl(query);
  return tabs.navigate(url);
}
