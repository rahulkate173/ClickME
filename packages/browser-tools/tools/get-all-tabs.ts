import type { TabInfo } from '@clickme/shared';
import { TabManager } from '@clickme/browser-core';

const tabs = new TabManager();

export async function getAllTabs(): Promise<TabInfo[]> {
  return tabs.getAllTabs();
}
