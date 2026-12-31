import type { ClickMeRuntimeMessage, MessageType } from './message-types.js';

export type MessageHandler<T extends ClickMeRuntimeMessage = ClickMeRuntimeMessage> = (
  message: T,
  sender: chrome.runtime.MessageSender,
) => Promise<unknown> | unknown;

export class MessageRouter {
  private readonly handlers = new Map<MessageType, MessageHandler<any>>();

  on<TType extends MessageType>(
    type: TType,
    handler: MessageHandler<Extract<ClickMeRuntimeMessage, { type: TType }>>,
  ): this {
    this.handlers.set(type, handler);
    return this;
  }

  listen(): () => void {
    const listener = (
      message: unknown,
      sender: chrome.runtime.MessageSender,
      sendResponse: (response?: unknown) => void,
    ): boolean => {
      if (!message || typeof message !== 'object' || !('type' in message)) {
        return false;
      }

      const typed = message as ClickMeRuntimeMessage;
      const handler = this.handlers.get(typed.type);
      if (!handler) {
        return false;
      }

      Promise.resolve(handler(typed, sender))
        .then((res) => sendResponse(res))
        .catch((err: unknown) => {
          const messageText = err instanceof Error ? err.message : String(err);
          sendResponse({ success: false, error: messageText });
        });

      return true;
    };

    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }
}
