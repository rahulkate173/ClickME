import type { ActionResult } from '@clickme/shared';
import { TabManager } from '@clickme/browser-core';

const tabs = new TabManager();

export async function openUrl(url: string, newTab = false): Promise<ActionResult> {
  return newTab ? tabs.openTab(url) : tabs.navigate(url);
}
