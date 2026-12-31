import type { ActionResult } from '@clickme/shared';
import { TabManager } from '@clickme/browser-core';

const tabs = new TabManager();

export async function switchTab(tabId: number): Promise<ActionResult> {
  return tabs.switchTab(tabId);
}
