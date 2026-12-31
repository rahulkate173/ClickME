import type { TabInfo } from '@clickme/shared';

export interface TabContext {
  tabId: number;
  url: string;
  title: string;
  active: boolean;
  windowId?: number;
}

export function toTabInfo(tab: chrome.tabs.Tab): TabInfo {
  return {
    tabId: tab.id ?? -1,
    windowId: tab.windowId,
    url: tab.url ?? '',
    title: tab.title ?? '',
    active: Boolean(tab.active),
  };
}
