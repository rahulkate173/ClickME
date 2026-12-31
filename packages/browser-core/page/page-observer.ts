export class PageObserver {
  waitForStability(timeoutMs = 1500, settleMs = 250): Promise<void> {
    return new Promise((resolve) => {
      if (typeof document === 'undefined' || !document.body) {
        resolve();
        return;
      }

      let settledTimer: number | undefined;
      let maxTimer: number | undefined;

      const finish = () => {
        if (settledTimer !== undefined) window.clearTimeout(settledTimer);
        if (maxTimer !== undefined) window.clearTimeout(maxTimer);
        observer.disconnect();
        resolve();
      };

      const resetSettle = () => {
        if (settledTimer !== undefined) window.clearTimeout(settledTimer);
        settledTimer = window.setTimeout(finish, settleMs);
      };

      const observer = new MutationObserver(() => {
        resetSettle();
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
      });

      resetSettle();
      maxTimer = window.setTimeout(finish, timeoutMs);
    });
  }
}
