import { TabManager, UrlManager } from '@clickme/browser-core';
import {
  MessageRouter,
  type ClickMeRuntimeMessage,
  type DomSnapshotResponse,
} from '@clickme/messaging';
import {
  ACTION_SETTLE_DELAY_MS,
  DEFAULT_ELEVENLABS_VOICE_ID,
  DEFAULT_MAX_STEPS,
  DEFAULT_PROXY_URL,
  parseAgentResponse,
  type ActionHistoryEntry,
  type ActionResult,
  type AgentAction,
  type AgentState,
  type AgentStepLog,
  type ExtensionSettings,
  type PageContext,
} from '@clickme/shared';

const SETTINGS_STORAGE_KEY = 'clickme_settings';

const DEFAULT_SETTINGS: ExtensionSettings = {
  userName: '',
  onboardingComplete: false,
  llmProvider: 'auto',
  sttProvider: 'assemblyai',
  apiKeys: {
    geminiApiKey: '',
    groqApiKey: '',
    assemblyaiApiKey: '',
    gradiumApiKey: '',
    elevenlabsApiKey: '',
  },
  proxyUrl: DEFAULT_PROXY_URL,
  authToken: '',
  voiceId: DEFAULT_ELEVENLABS_VOICE_ID,
  highlightElements: true,
  autoSpeak: true,
  sttMode: 'streaming',
};

function broadcast(message: ClickMeRuntimeMessage): void {
  chrome.runtime.sendMessage(message).catch(() => {
    // Ignore when sidepanel is closed
  });
}

async function loadSettings(): Promise<ExtensionSettings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  const raw = stored?.[SETTINGS_STORAGE_KEY] as Partial<ExtensionSettings> | undefined;
  return {
    ...DEFAULT_SETTINGS,
    ...(raw ?? {}),
    apiKeys: {
      ...DEFAULT_SETTINGS.apiKeys,
      ...(raw?.apiKeys ?? {}),
    },
  };
}

async function ensureContentScript(tabId: number): Promise<void> {
  try {
    const ping = (await chrome.tabs.sendMessage(tabId, { type: 'PING' })) as { ok?: boolean };
    if (ping?.ok) return;
  } catch {
    // Not loaded yet; inject dynamically
  }

  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['content-scripts/content.js'],
  });
  await new Promise((r) => setTimeout(r, 120));
}

function buildRestrictedContext(tab: chrome.tabs.Tab | null): PageContext {
  return {
    url: tab?.url ?? 'about:blank',
    title: tab?.title ?? 'Restricted Page',
    viewport: { width: 1280, height: 720 },
    scroll: { x: 0, y: 0, maxScrollY: 0 },
    pageText: 'This browser page restricts DOM access. Use navigate, open_tab, or switch_tab.',
    elements: [],
    restricted: true,
  };
}

export default defineBackground(() => {
  const tabManager = new TabManager();
  const router = new MessageRouter();

  let state: AgentState = 'Idle';
  let activeRunId: string | null = null;
  let cancelledRunIds = new Set<string>();
  let activeAbortController: AbortController | null = null;
  let steps: AgentStepLog[] = [];
  let confirmationResolver: ((approved: boolean) => void) | null = null;
  let keepAliveTimer: ReturnType<typeof setInterval> | null = null;

  function startKeepAlive(): void {
    if (keepAliveTimer !== null) return;
    keepAliveTimer = setInterval(() => {
      chrome.runtime.getPlatformInfo().catch(() => {});
    }, 20_000);
  }

  function stopKeepAlive(): void {
    if (keepAliveTimer !== null) {
      clearInterval(keepAliveTimer);
      keepAliveTimer = null;
    }
  }

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name === 'clickme-sidepanel') {
      port.onDisconnect.addListener(() => {
        // Port closed when sidepanel closes
      });
    }
  });

  chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true }).catch(() => {});

  chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'toggle-mic') {
      const activeTab = await tabManager.getActiveTab();
      if (activeTab?.windowId && chrome.sidePanel?.open) {
        await chrome.sidePanel.open({ windowId: activeTab.windowId }).catch(() => {});
      }
      setTimeout(() => {
        broadcast({ type: 'TOGGLE_MIC_COMMAND' });
      }, 150);
    }
  });

  function setState(nextState: AgentState, runId?: string, error?: string): void {
    state = nextState;
    broadcast({
      type: 'AGENT_STATE_UPDATE',
      payload: { runId, state: nextState, ...(error ? { error } : {}) },
    });
  }

  function cancelActiveRun(): void {
    if (activeRunId) {
      cancelledRunIds.add(activeRunId);
    }
    activeAbortController?.abort();
    activeAbortController = null;
    if (confirmationResolver) {
      confirmationResolver(false);
      confirmationResolver = null;
    }
    stopKeepAlive();
    activeRunId = null;
    setState('Idle');
  }

  async function getPageContext(): Promise<PageContext> {
    const activeTab = await tabManager.getActiveTab();
    if (!activeTab?.id || UrlManager.isRestrictedUrl(activeTab.url)) {
      return buildRestrictedContext(activeTab);
    }

    try {
      await ensureContentScript(activeTab.id);
      const res = (await chrome.tabs.sendMessage(activeTab.id, {
        type: 'GET_DOM_SNAPSHOT',
      })) as DomSnapshotResponse;
      if (res?.success && res.pageContext) {
        return res.pageContext;
      }
    } catch {
      // Fall back to restricted metadata if scripting is blocked (e.g. PDF/Chrome Web Store)
    }

    return buildRestrictedContext(activeTab);
  }

  async function executeSingleAction(
    action: AgentAction,
    highlight: boolean,
  ): Promise<ActionResult> {
    switch (action.type) {
      case 'navigate':
        return tabManager.navigate(action.url);
      case 'open_tab':
        return tabManager.openTab(action.url);
      case 'switch_tab':
        return tabManager.switchTab(action.tabId);
      case 'close_tab':
        return tabManager.closeTab(action.tabId);
      case 'go_back':
        return tabManager.goBack();
      case 'go_forward':
        return tabManager.goForward();
      case 'reload':
        return tabManager.reload();
      default: {
        const activeTab = await tabManager.getActiveTab();
        if (!activeTab?.id || UrlManager.isRestrictedUrl(activeTab.url)) {
          return {
            success: false,
            message: 'Active page does not permit DOM actions; navigate to a web URL first.',
          };
        }
        await ensureContentScript(activeTab.id);
        return (await chrome.tabs.sendMessage(activeTab.id, {
          type: 'EXECUTE_ACTION',
          payload: { action, highlight },
        })) as ActionResult;
      }
    }
  }

  async function fetchAgentWithTimeout(
    proxyBase: string,
    headers: Record<string, string>,
    body: string,
    outerSignal: AbortSignal,
  ): Promise<Response> {
    const timeoutController = new AbortController();
    const timeoutId = setTimeout(() => timeoutController.abort(), 45_000);
    const onOuterAbort = () => timeoutController.abort();
    outerSignal.addEventListener('abort', onOuterAbort, { once: true });

    try {
      try {
        return await fetch(`${proxyBase}/api/agent`, {
          method: 'POST',
          headers,
          body,
          signal: timeoutController.signal,
        });
      } catch (err) {
        if (timeoutController.signal.aborted && !outerSignal.aborted) {
          throw new Error(
            'Proxy request timed out after 45s. Verify the Worker is running and reachable.',
          );
        }
        if (
          !outerSignal.aborted &&
          !timeoutController.signal.aborted &&
          /^http:\/\/localhost(:\d+)?$/i.test(proxyBase)
        ) {
          const ipv4Base = proxyBase.replace(/^http:\/\/localhost/i, 'http://127.0.0.1');
          return await fetch(`${ipv4Base}/api/agent`, {
            method: 'POST',
            headers,
            body,
            signal: timeoutController.signal,
          });
        }
        throw err;
      }
    } finally {
      clearTimeout(timeoutId);
      outerSignal.removeEventListener('abort', onOuterAbort);
    }
  }

  async function runAgentTask(prompt: string, overrideSettings?: Partial<ExtensionSettings>): Promise<void> {
    cancelActiveRun();

    const runId = crypto.randomUUID();
    activeRunId = runId;
    steps = [];
    startKeepAlive();

    const baseSettings = await loadSettings();
    const settings: ExtensionSettings = {
      ...baseSettings,
      ...(overrideSettings ?? {}),
      apiKeys: {
        ...baseSettings.apiKeys,
        ...(overrideSettings?.apiKeys ?? {}),
      },
    };
    const proxyBase = settings.proxyUrl.replace(/\/+$/, '');
    const history: ActionHistoryEntry[] = [];

    const isAborted = () => cancelledRunIds.has(runId) || activeRunId !== runId;

    try {
      for (let stepNum = 1; stepNum <= DEFAULT_MAX_STEPS; stepNum++) {
        if (isAborted()) return;

        setState('Thinking', runId);

        const [pageContext, tabs] = await Promise.all([
          getPageContext(),
          tabManager.getAllTabs(),
        ]);

        if (isAborted()) return;

        const controller = new AbortController();
        activeAbortController = controller;

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-LLM-Provider': settings.llmProvider || 'auto',
        };
        if (settings.authToken) {
          headers['X-ClickME-Token'] = settings.authToken;
        }
        if (settings.apiKeys?.geminiApiKey) {
          headers['X-Gemini-Key'] = settings.apiKeys.geminiApiKey;
        }
        if (settings.apiKeys?.groqApiKey) {
          headers['X-Groq-Key'] = settings.apiKeys.groqApiKey;
        }

        const response = await fetchAgentWithTimeout(
          proxyBase,
          headers,
          JSON.stringify({
            prompt,
            pageContext,
            tabs,
            history,
          }),
          controller.signal,
        );

        activeAbortController = null;

        if (!response.ok) {
          const errBody = await response.text();
          throw new Error(`Proxy error (${response.status}): ${errBody}`);
        }

        const rawJson = (await response.json()) as unknown;
        const plan = parseAgentResponse(rawJson);

        const stepLog: AgentStepLog = {
          id: `${runId}-${stepNum}`,
          step: stepNum,
          thought: plan.thought,
          spokenResponse: plan.spoken_response,
          actions: plan.actions.map((action) => ({ action })),
          status:
            plan.requires_confirmation && plan.actions.length > 0
              ? 'awaiting_confirmation'
              : 'running',
          timestamp: Date.now(),
        };

        steps = [...steps, stepLog];
        broadcast({ type: 'AGENT_STEP_UPDATE', payload: { runId, stepLog } });

        if (plan.requires_confirmation && plan.actions.length > 0) {
          broadcast({
            type: 'AGENT_FINAL_RESPONSE',
            payload: {
              runId,
              spokenResponse: plan.spoken_response,
              done: false,
            },
          });

          const approved = await new Promise<boolean>((resolve) => {
            confirmationResolver = resolve;
          });
          confirmationResolver = null;

          if (!approved || isAborted()) {
            stepLog.status = 'error';
            broadcast({ type: 'AGENT_STEP_UPDATE', payload: { runId, stepLog } });
            broadcast({
              type: 'AGENT_FINAL_RESPONSE',
              payload: { runId, spokenResponse: 'Action cancelled.', done: true },
            });
            setState('Idle', runId);
            activeRunId = null;
            return;
          }

          stepLog.status = 'running';
          broadcast({ type: 'AGENT_STEP_UPDATE', payload: { runId, stepLog } });
        }

        if (plan.actions.length > 0) {
          setState('Executing', runId);

          for (let i = 0; i < plan.actions.length; i++) {
            if (isAborted()) return;
            const action = plan.actions[i];
            let result: ActionResult;

            try {
              result = await executeSingleAction(action, settings.highlightElements);
            } catch (err) {
              result = {
                success: false,
                message: err instanceof Error ? err.message : String(err),
              };
            }

            stepLog.actions[i] = { action, result };
            history.push({
              step: stepNum,
              thought: plan.thought,
              action,
              result,
            });

            broadcast({ type: 'AGENT_STEP_UPDATE', payload: { runId, stepLog } });

            if (!result.success) {
              stepLog.status = 'error';
              break;
            }
          }

          if (stepLog.status !== 'error') {
            stepLog.status = 'done';
          }
          broadcast({ type: 'AGENT_STEP_UPDATE', payload: { runId, stepLog } });

          await new Promise((r) => setTimeout(r, ACTION_SETTLE_DELAY_MS));
        } else {
          stepLog.status = 'done';
          broadcast({ type: 'AGENT_STEP_UPDATE', payload: { runId, stepLog } });
        }

        if (plan.done || plan.actions.length === 0) {
          broadcast({
            type: 'AGENT_FINAL_RESPONSE',
            payload: {
              runId,
              spokenResponse: plan.spoken_response,
              done: true,
            },
          });
          setState('Idle', runId);
          activeRunId = null;
          return;
        }
      }

      broadcast({
        type: 'AGENT_FINAL_RESPONSE',
        payload: {
          runId,
          spokenResponse: 'Reached the maximum step limit for this task.',
          done: true,
        },
      });
      setState('Idle', runId);
      activeRunId = null;
    } catch (err) {
      if (isAborted() || (err as Error)?.name === 'AbortError') {
        if (!isAborted()) {
          broadcast({
            type: 'AGENT_FINAL_RESPONSE',
            payload: {
              runId,
              spokenResponse: 'Request timed out.',
              done: true,
              error: 'Request timed out.',
            },
          });
        }
        setState('Idle', runId);
        activeRunId = null;
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      broadcast({
        type: 'AGENT_FINAL_RESPONSE',
        payload: {
          runId,
          spokenResponse: 'Sorry, I encountered an error executing that task.',
          done: true,
          error: message,
        },
      });
      setState('Idle', runId, message);
      activeRunId = null;
    } finally {
      if (activeRunId === null) {
        stopKeepAlive();
      }
    }
  }

  router
    .on('PING', () => ({ ok: true }))
    .on('GET_AGENT_STATUS', () => ({
      state,
      activeRunId,
      steps,
      awaitingConfirmation: confirmationResolver !== null,
    }))
    .on('START_AGENT_TASK', (msg) => {
      const prompt = msg.payload.prompt.trim();
      if (!prompt) {
        return { success: false, error: 'Prompt cannot be empty' };
      }
      void runAgentTask(prompt, msg.payload.settings);
      return { success: true };
    })
    .on('CANCEL_AGENT_TASK', () => {
      cancelActiveRun();
      return { success: true };
    })
    .on('CONFIRM_AGENT_ACTIONS', (msg) => {
      if (confirmationResolver && msg.payload.runId === activeRunId) {
        confirmationResolver(msg.payload.approved);
        return { success: true };
      }
      return { success: false, error: 'No matching confirmation pending' };
    })
    .listen();
});
