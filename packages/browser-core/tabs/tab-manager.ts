import type { ActionResult, TabInfo } from '@clickme/shared';
import { UrlManager } from '../navigation/url-manager.js';
import { toTabInfo } from './tab-context.js';

export class TabManager {
  async getActiveTab(): Promise<chrome.tabs.Tab | null> {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (tab) return tab;
    const [fallback] = await chrome.tabs.query({ active: true });
    return fallback ?? null;
  }

  async getAllTabs(): Promise<TabInfo[]> {
    const tabs = await chrome.tabs.query({});
    return tabs.filter((t) => typeof t.id === 'number').map(toTabInfo);
  }

  async waitForTabLoad(tabId: number, timeoutMs = 12_000): Promise<void> {
    const current = await chrome.tabs.get(tabId).catch(() => null);
    if (!current || current.status === 'complete') {
      return;
    }

    await new Promise<void>((resolve) => {
      let settled = false;

      const done = () => {
        if (settled) return;
        settled = true;
        chrome.tabs.onUpdated.removeListener(onUpdated);
        clearTimeout(timer);
        resolve();
      };

      const onUpdated = (updatedTabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
        if (updatedTabId === tabId && changeInfo.status === 'complete') {
          done();
        }
      };

      chrome.tabs.onUpdated.addListener(onUpdated);
      const timer = setTimeout(done, timeoutMs);
    });
  }

  async navigate(rawUrl: string): Promise<ActionResult> {
    const url = UrlManager.normalize(rawUrl);
    const activeTab = await this.getActiveTab();
    if (!activeTab?.id) {
      const created = await chrome.tabs.create({ url, active: true });
      if (created.id) await this.waitForTabLoad(created.id);
      return { success: true, message: `Opened ${url}`, data: { tabId: created.id, url } };
    }

    await chrome.tabs.update(activeTab.id, { url });
    await this.waitForTabLoad(activeTab.id);
    return { success: true, message: `Navigated to ${url}`, data: { tabId: activeTab.id, url } };
  }

  async openTab(rawUrl: string): Promise<ActionResult> {
    const url = UrlManager.normalize(rawUrl);
    const tab = await chrome.tabs.create({ url, active: true });
    if (tab.id) {
      await this.waitForTabLoad(tab.id);
    }
    return { success: true, message: `Opened new tab ${url}`, data: { tabId: tab.id, url } };
  }

  async switchTab(tabId: number): Promise<ActionResult> {
    const tab = await chrome.tabs.update(tabId, { active: true });
    if (tab?.windowId) {
      await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
    }
    return { success: true, message: `Switched to tab ${tabId}`, data: { tabId } };
  }

  async closeTab(tabId?: number): Promise<ActionResult> {
    let targetId = tabId;
    if (typeof targetId !== 'number') {
      const active = await this.getActiveTab();
      targetId = active?.id;
    }
    if (typeof targetId !== 'number') {
      return { success: false, message: 'No tab available to close' };
    }
    await chrome.tabs.remove(targetId);
    return { success: true, message: `Closed tab ${targetId}`, data: { tabId: targetId } };
  }

  async goBack(): Promise<ActionResult> {
    const active = await this.getActiveTab();
    if (!active?.id) return { success: false, message: 'No active tab' };
    await chrome.tabs.goBack(active.id);
    await this.waitForTabLoad(active.id);
    return { success: true, message: 'Navigated back' };
  }

  async goForward(): Promise<ActionResult> {
    const active = await this.getActiveTab();
    if (!active?.id) return { success: false, message: 'No active tab' };
    await chrome.tabs.goForward(active.id);
    await this.waitForTabLoad(active.id);
    return { success: true, message: 'Navigated forward' };
  }

  async reload(): Promise<ActionResult> {
    const active = await this.getActiveTab();
    if (!active?.id) return { success: false, message: 'No active tab' };
    await chrome.tabs.reload(active.id);
    await this.waitForTabLoad(active.id);
    return { success: true, message: 'Reloaded tab' };
  }
}
