import type { TabInfo } from '@clickme/shared';
import { TabManager, toTabInfo } from '@clickme/browser-core';

const tabs = new TabManager();

export async function getCurrentPage(): Promise<TabInfo | null> {
  const active = await tabs.getActiveTab();
  return active ? toTabInfo(active) : null;
}
