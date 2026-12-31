import type { ActionResult } from '@clickme/shared';
import { TabManager } from '@clickme/browser-core';

const tabs = new TabManager();

export async function closeTab(tabId?: number): Promise<ActionResult> {
  return tabs.closeTab(tabId);
}
