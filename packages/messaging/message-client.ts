import type { ClickMeRuntimeMessage } from './message-types.js';

export class MessageClient {
  async sendToRuntime<TResponse = unknown>(message: ClickMeRuntimeMessage): Promise<TResponse> {
    return chrome.runtime.sendMessage(message) as Promise<TResponse>;
  }

  async sendToTab<TResponse = unknown>(
    tabId: number,
    message: ClickMeRuntimeMessage,
  ): Promise<TResponse> {
    return chrome.tabs.sendMessage(tabId, message) as Promise<TResponse>;
  }

  broadcast(message: ClickMeRuntimeMessage): void {
    chrome.runtime.sendMessage(message).catch(() => {
      // Side panel or listeners may not be open; safe to ignore.
    });
  }
}

export const messageClient = new MessageClient();
