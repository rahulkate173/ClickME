import { DomExtractor, PageObserver } from '@clickme/browser-core';
import { ToolExecutor } from '@clickme/browser-tools';
import { MessageRouter } from '@clickme/messaging';

declare global {
  interface Window {
    __clickmeContentLoaded?: boolean;
  }
}

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    if (window.__clickmeContentLoaded) {
      return;
    }
    window.__clickmeContentLoaded = true;

    const extractor = new DomExtractor();
    const observer = new PageObserver();
    const executor = new ToolExecutor();
    const router = new MessageRouter();

    router
      .on('PING', () => ({ ok: true }))
      .on('GET_DOM_SNAPSHOT', (msg) => {
        const pageContext = extractor.extract(Boolean(msg.payload?.includeOffscreen));
        return { success: true, pageContext };
      })
      .on('EXECUTE_ACTION', async (msg) => {
        const { action, highlight } = msg.payload;
        const result = await executor.executeDomAction(action, { highlight });

        if (
          result.success &&
          (action.type === 'click' ||
            action.type === 'type' ||
            action.type === 'select_option' ||
            action.type === 'press_key')
        ) {
          await observer.waitForStability(900, 180);
        }

        return result;
      })
      .listen();
  },
});
