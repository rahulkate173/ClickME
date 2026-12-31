const btn = document.getElementById('grant-btn') as HTMLButtonElement | null;
const statusEl = document.getElementById('status');

async function requestMic() {
  if (statusEl) statusEl.textContent = 'Requesting microphone permission...';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    if (statusEl) statusEl.textContent = 'Microphone granted! Returning to ClickME...';
    chrome.runtime.sendMessage({ type: 'MIC_PERMISSION_GRANTED' }).catch(() => {});
    setTimeout(() => window.close(), 600);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (statusEl) {
      statusEl.textContent = `Permission denied or unavailable: ${msg}`;
    }
  }
}

btn?.addEventListener('click', () => {
  void requestMic();
});

void requestMic();
