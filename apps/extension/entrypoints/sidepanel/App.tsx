import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  messageClient,
  type AgentStatusResponse,
  type ClickMeRuntimeMessage,
} from '@clickme/messaging';
import {
  DEFAULT_ELEVENLABS_VOICE_ID,
  DEFAULT_PROXY_URL,
  type AgentAction,
  type AgentState,
  type AgentStepLog,
  type ExtensionSettings,
  type LlmChoice,
  type SttProviderChoice,
  type UserApiKeys,
} from '@clickme/shared';
import { VoiceSession } from '@clickme/voice';

const SETTINGS_STORAGE_KEY = 'clickme_settings';

const DEFAULT_KEYS: UserApiKeys = {
  geminiApiKey: '',
  groqApiKey: '',
  assemblyaiApiKey: '',
  gradiumApiKey: '',
  elevenlabsApiKey: '',
};

const DEFAULT_SETTINGS: ExtensionSettings = {
  userName: '',
  onboardingComplete: false,
  llmProvider: 'auto',
  sttProvider: 'assemblyai',
  apiKeys: DEFAULT_KEYS,
  proxyUrl: DEFAULT_PROXY_URL,
  authToken: '',
  voiceId: DEFAULT_ELEVENLABS_VOICE_ID,
  highlightElements: true,
  autoSpeak: true,
  sttMode: 'streaming',
};

const SUGGESTIONS = [
  'Summarize this active page',
  'Open GitHub and search for ClickME',
  'Scroll down and list key links on this page',
];

function formatActionSummary(action: AgentAction): string {
  switch (action.type) {
    case 'navigate':
      return `NAVIGATE ${action.url}`;
    case 'open_tab':
      return `OPEN_TAB ${action.url}`;
    case 'switch_tab':
      return `SWITCH_TAB #${action.tabId}`;
    case 'close_tab':
      return `CLOSE_TAB${action.tabId ? ` #${action.tabId}` : ''}`;
    case 'go_back':
      return 'GO_BACK';
    case 'go_forward':
      return 'GO_FORWARD';
    case 'reload':
      return 'RELOAD';
    case 'click':
      return `CLICK #${action.elementId}`;
    case 'type':
      return `TYPE #${action.elementId} "${action.text}"${action.pressEnter ? ' ↵' : ''}`;
    case 'scroll':
      return `SCROLL ${action.direction.toUpperCase()}${action.amount ? ` ${action.amount}px` : ''}`;
    case 'select_option':
      return `SELECT #${action.elementId} "${action.value}"`;
    case 'press_key':
      return `KEY ${action.key}`;
    case 'extract_text':
      return `EXTRACT_TEXT${action.selector ? ` (${action.selector})` : ''}`;
    case 'wait':
      return `WAIT ${action.ms}ms`;
  }
}

function SparkleEmblem() {
  return (
    <div className="sparkle-emblem" aria-hidden="true">
      <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
        <defs>
          <linearGradient id="clickme-star" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="50%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#FBBF24" />
          </linearGradient>
        </defs>
        <path
          d="M16 2C16.8 10.2 21.8 15.2 30 16C21.8 16.8 16.8 21.8 16 30C15.2 21.8 10.2 16.8 2 16C10.2 15.2 15.2 10.2 16 2Z"
          fill="url(#clickme-star)"
        />
      </svg>
    </div>
  );
}

export function App() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [revealKeys, setRevealKeys] = useState(false);

  // Draft state for onboarding/settings form
  const [draft, setDraft] = useState<ExtensionSettings>(DEFAULT_SETTINGS);

  const [agentState, setAgentState] = useState<AgentState>('Idle');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [steps, setSteps] = useState<AgentStepLog[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const [pendingPromptText, setPendingPromptText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micPermissionNeeded, setMicPermissionNeeded] = useState(false);
  const [showNoticeStrip, setShowNoticeStrip] = useState(true);
  const [activeTabLabel, setActiveTabLabel] = useState('Extensions');
  const [healthStatus, setHealthStatus] = useState<string | null>(null);
  const [waveBars, setWaveBars] = useState<number[]>(() => new Array(12).fill(0.18));

  const voiceRef = useRef<VoiceSession | null>(null);
  if (!voiceRef.current) {
    voiceRef.current = new VoiceSession();
  }
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const isListeningRef = useRef(isListening);
  isListeningRef.current = isListening;

  const effectiveState: AgentState = useMemo(() => {
    if (isListening) return 'Listening';
    if (isSpeaking) return 'Speaking';
    return agentState;
  }, [agentState, isListening, isSpeaking]);

  const isOnboardingRequired = settingsLoaded && (!settings.onboardingComplete || !settings.userName.trim());
  const showingSetupScreen = isOnboardingRequired || showSetup;

  const persistSettings = useCallback((next: ExtensionSettings) => {
    setSettings(next);
    setDraft(next);
    chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: next }).catch(() => {});
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<ExtensionSettings>) => {
      setSettings((prev) => {
        const next: ExtensionSettings = {
          ...prev,
          ...patch,
          apiKeys: {
            ...prev.apiKeys,
            ...(patch.apiKeys ?? {}),
          },
        };
        setDraft(next);
        chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: next }).catch(() => {});
        return next;
      });
    },
    [],
  );

  const speakText = useCallback(async (text: string) => {
    const cfg = settingsRef.current;
    if (!cfg.autoSpeak || !text.trim()) return;
    try {
      await voiceRef.current?.speak(
        text,
        {
          proxyUrl: cfg.proxyUrl,
          authToken: cfg.authToken,
          elevenlabsApiKey: cfg.apiKeys.elevenlabsApiKey,
          voiceId: cfg.voiceId,
        },
        {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
          onError: () => setIsSpeaking(false),
        },
      );
    } catch {
      setIsSpeaking(false);
    }
  }, []);

  const submitPrompt = useCallback(async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    setSteps([]);
    setAwaitingConfirmation(false);
    setTranscript(trimmed);
    voiceRef.current?.stopSpeaking();

    await messageClient.sendToRuntime({
      type: 'START_AGENT_TASK',
      payload: {
        prompt: trimmed,
        settings: settingsRef.current,
      },
    });
  }, []);

  const stopListeningAndRun = useCallback(async () => {
    if (!isListeningRef.current) return;
    setIsListening(false);
    setWaveBars(new Array(12).fill(0.18));
    try {
      const text = await voiceRef.current?.stopListening();
      if (text?.trim()) {
        await submitPrompt(text.trim());
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }, [submitPrompt]);

  const startListening = useCallback(async () => {
    setErrorMsg(null);
    setMicPermissionNeeded(false);
    voiceRef.current?.stopSpeaking();
    setIsSpeaking(false);
    setTranscript('');
    setIsListening(true);

    const cfg = settingsRef.current;
    try {
      await voiceRef.current?.startListening({
        proxyUrl: cfg.proxyUrl,
        authToken: cfg.authToken,
        sttProvider: cfg.sttProvider,
        assemblyaiApiKey: cfg.apiKeys.assemblyaiApiKey,
        gradiumApiKey: cfg.apiKeys.gradiumApiKey,
        sttMode: cfg.sttMode,
        onPartialTranscript: (partial) => {
          setTranscript(partial);
        },
        onFinalTranscript: (finalText) => {
          setTranscript(finalText);
          if (isListeningRef.current) {
            setIsListening(false);
            setWaveBars(new Array(12).fill(0.18));
            voiceRef.current?.stopListeningSync();
            void submitPrompt(finalText);
          }
        },
        onAudioLevel: (_level, bars) => {
          setWaveBars(bars.slice(0, 12).map((b) => Math.max(0.18, Math.min(1, b))));
        },
        onError: (err) => {
          setErrorMsg(err.message);
        },
      });
    } catch (err) {
      setIsListening(false);
      setWaveBars(new Array(12).fill(0.18));
      const msg = err instanceof Error ? err.message : String(err);
      if (/permission|notallowed|dismissed/i.test(msg)) {
        setMicPermissionNeeded(true);
      } else {
        setErrorMsg(msg);
      }
    }
  }, [submitPrompt]);

  const toggleMic = useCallback(() => {
    if (isListeningRef.current) {
      void stopListeningAndRun();
    } else {
      void startListening();
    }
  }, [startListening, stopListeningAndRun]);

  const emergencyStop = useCallback(async () => {
    voiceRef.current?.emergencyStop();
    setIsListening(false);
    setIsSpeaking(false);
    setAwaitingConfirmation(false);
    setWaveBars(new Array(12).fill(0.18));
    setAgentState('Idle');
    await messageClient.sendToRuntime({ type: 'CANCEL_AGENT_TASK' });
  }, []);

  // Maintain persistent port to keep MV3 background worker alive while sidepanel is open
  useEffect(() => {
    let port: chrome.runtime.Port | null = null;
    let disposed = false;

    const connectPort = () => {
      if (disposed) return;
      try {
        port = chrome.runtime.connect({ name: 'clickme-sidepanel' });
        port.onDisconnect.addListener(() => {
          port = null;
          if (!disposed) {
            setTimeout(connectPort, 500);
          }
        });
      } catch {
        // Ignore if runtime is reloading
      }
    };

    connectPort();
    return () => {
      disposed = true;
      port?.disconnect();
    };
  }, []);

  // Watchdog: recover cleanly if background service worker becomes inactive while Thinking/Executing
  useEffect(() => {
    if (agentState !== 'Thinking' && agentState !== 'Executing') return;

    const timer = window.setInterval(() => {
      messageClient
        .sendToRuntime<AgentStatusResponse>({ type: 'GET_AGENT_STATUS' })
        .then((status) => {
          if (status && status.state === 'Idle' && !status.activeRunId) {
            setAgentState('Idle');
            setErrorMsg((prev) => prev ?? 'Agent session reset (background worker restarted). Please try again.');
          }
        })
        .catch(() => {});
    }, 5000);

    return () => window.clearInterval(timer);
  }, [agentState]);

  // Load persisted profile & API keys + sync background state + active tab title
  useEffect(() => {
    chrome.storage.local
      .get(SETTINGS_STORAGE_KEY)
      .then((res) => {
        const saved = res?.[SETTINGS_STORAGE_KEY] as Partial<ExtensionSettings> | undefined;
        if (saved) {
          const merged: ExtensionSettings = {
            ...DEFAULT_SETTINGS,
            ...saved,
            apiKeys: {
              ...DEFAULT_KEYS,
              ...(saved.apiKeys ?? {}),
            },
          };
          setSettings(merged);
          setDraft(merged);
        }
      })
      .finally(() => {
        setSettingsLoaded(true);
      });

    chrome.tabs
      ?.query?.({ active: true, lastFocusedWindow: true })
      .then(([tab]) => {
        if (tab?.title) {
          setActiveTabLabel(tab.title);
        }
      })
      .catch(() => {});

    messageClient
      .sendToRuntime<AgentStatusResponse>({ type: 'GET_AGENT_STATUS' })
      .then((status) => {
        if (status) {
          setAgentState(status.state);
          setActiveRunId(status.activeRunId);
          setSteps(status.steps ?? []);
          setAwaitingConfirmation(status.awaitingConfirmation);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (effectiveState === 'Idle' || effectiveState === 'Listening') {
      if (effectiveState === 'Idle') {
        setWaveBars(new Array(12).fill(0.18));
      }
      return;
    }

    const timer = window.setInterval(() => {
      setWaveBars((prev) =>
        prev.map((_, idx) => {
          const t = Date.now() / 160 + idx * 0.45;
          const amp = effectiveState === 'Speaking' ? 0.72 : 0.42;
          return 0.2 + Math.abs(Math.sin(t)) * amp;
        }),
      );
    }, 85);

    return () => window.clearInterval(timer);
  }, [effectiveState]);

  useEffect(() => {
    const listener = (message: ClickMeRuntimeMessage) => {
      switch (message.type) {
        case 'AGENT_STATE_UPDATE':
          setAgentState(message.payload.state);
          if (message.payload.runId) setActiveRunId(message.payload.runId);
          if (message.payload.error) setErrorMsg(message.payload.error);
          break;

        case 'AGENT_STEP_UPDATE': {
          const { runId, stepLog } = message.payload;
          setActiveRunId(runId);
          setAwaitingConfirmation(stepLog.status === 'awaiting_confirmation');
          if (stepLog.status === 'awaiting_confirmation') {
            setPendingPromptText(stepLog.spokenResponse);
          }
          setSteps((prev) => {
            const idx = prev.findIndex((s) => s.id === stepLog.id);
            if (idx === -1) return [...prev, stepLog];
            const copy = [...prev];
            copy[idx] = stepLog;
            return copy;
          });
          break;
        }

        case 'AGENT_FINAL_RESPONSE':
          setAwaitingConfirmation(false);
          if (message.payload.error) setErrorMsg(message.payload.error);
          void speakText(message.payload.spokenResponse);
          break;

        case 'TOGGLE_MIC_COMMAND':
          toggleMic();
          break;

        case 'MIC_PERMISSION_GRANTED':
          setMicPermissionNeeded(false);
          setErrorMsg(null);
          break;
      }
    };

    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, [speakText, toggleMic]);

  const handleSaveOnboarding = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = draft.userName.trim();
    if (!cleanedName) return;

    const sanitizeKey = (val: string) => {
      let s = val.trim();
      if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
        s = s.slice(1, -1).trim();
      }
      return s.replace(/^bearer\s+/i, '').trim();
    };

    const next: ExtensionSettings = {
      ...draft,
      userName: cleanedName,
      onboardingComplete: true,
      apiKeys: {
        geminiApiKey: sanitizeKey(draft.apiKeys.geminiApiKey),
        groqApiKey: sanitizeKey(draft.apiKeys.groqApiKey),
        assemblyaiApiKey: sanitizeKey(draft.apiKeys.assemblyaiApiKey),
        gradiumApiKey: sanitizeKey(draft.apiKeys.gradiumApiKey),
        elevenlabsApiKey: sanitizeKey(draft.apiKeys.elevenlabsApiKey),
      },
      proxyUrl: draft.proxyUrl.trim() || DEFAULT_PROXY_URL,
      authToken: draft.authToken.trim(),
      voiceId: draft.voiceId.trim() || DEFAULT_ELEVENLABS_VOICE_ID,
    };

    persistSettings(next);
    setShowSetup(false);
    setErrorMsg(null);
  };

  const handleResetProfile = () => {
    persistSettings(DEFAULT_SETTINGS);
    setSteps([]);
    setTranscript('');
    setShowSetup(true);
  };

  const testProxyHealth = async () => {
    setHealthStatus('Checking...');
    try {
      const base = (draft.proxyUrl || DEFAULT_PROXY_URL).replace(/\/+$/, '');
      const res = await fetch(`${base}/api/health`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { llmProvider?: string; sttProvider?: string };
      setHealthStatus(`OK (${data.llmProvider ?? 'gemini'} / ${data.sttProvider ?? 'assemblyai'})`);
    } catch (err) {
      setHealthStatus(`Failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const openMicPermissionPage = () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('permissions.html') });
  };

  const handleConfirm = async (approved: boolean) => {
    if (!activeRunId) return;
    setAwaitingConfirmation(false);
    await messageClient.sendToRuntime({
      type: 'CONFIRM_AGENT_ACTIONS',
      payload: { runId: activeRunId, approved },
    });
  };

  const isBusy = effectiveState !== 'Idle';
  const showFeed = steps.length > 0 || Boolean(transcript) || isListening;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-left">
          {isBusy ? (
            <span className="state-pill">
              <span className="pulse-dot" />
              {effectiveState}
            </span>
          ) : settings.userName ? (
            <button
              type="button"
              className="user-chip"
              onClick={() => {
                setDraft(settings);
                setShowSetup((v) => !v);
              }}
              title="Edit profile & API keys"
            >
              <span>{settings.userName}</span>
            </button>
          ) : (
            <span className="user-chip">ClickME</span>
          )}
        </div>

        <div className="top-actions">
          {settings.onboardingComplete && (
            <button
              type="button"
              className="ghost-icon-btn"
              title="Profile & API Keys"
              onClick={() => {
                setDraft(settings);
                setShowSetup((v) => !v);
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="5" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="12" cy="19" r="1.8" />
              </svg>
            </button>
          )}
          <button
            type="button"
            className="ghost-icon-btn"
            title={showingSetupScreen && settings.onboardingComplete ? 'Close settings' : 'Reset session'}
            onClick={() => {
              if (showingSetupScreen && settings.onboardingComplete) {
                setShowSetup(false);
              } else {
                setSteps([]);
                setTranscript('');
                setErrorMsg(null);
              }
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </header>

      <div className="viewport-area">
        {showingSetupScreen ? (
          <form className="setup-card" onSubmit={handleSaveOnboarding}>
            <div className="setup-head">
              <SparkleEmblem />
              <h1 className="setup-title">
                {settings.onboardingComplete ? 'Profile & API Keys' : 'Welcome to ClickME'}
              </h1>
              <p className="setup-sub">
                Enter your name and provider API keys once. Everything is stored locally in Chrome
                storage.
              </p>
            </div>

            <div className="setup-section">
              <div className="section-label">Your Profile</div>
              <label className="field-label">
                Display Name *
                <input
                  className="field-input"
                  required
                  value={draft.userName}
                  onChange={(e) => setDraft({ ...draft, userName: e.target.value })}
                  placeholder="e.g. Rahul"
                />
              </label>
              <label className="field-label">
                Default LLM Provider
                <select
                  className="field-select"
                  value={draft.llmProvider}
                  onChange={(e) =>
                    setDraft({ ...draft, llmProvider: e.target.value as LlmChoice })
                  }
                >
                  <option value="auto">Auto (uses available Gemini / Groq key)</option>
                  <option value="gemini">Gemini (LangGraph)</option>
                  <option value="groq">Groq (LangGraph)</option>
                </select>
              </label>
              <label className="field-label">
                Speech-to-Text Provider
                <select
                  className="field-select"
                  value={draft.sttProvider}
                  onChange={(e) =>
                    setDraft({ ...draft, sttProvider: e.target.value as SttProviderChoice })
                  }
                >
                  <option value="assemblyai">AssemblyAI</option>
                  <option value="gradium">Gradium</option>
                </select>
              </label>
            </div>

            <div className="setup-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="section-label">Provider API Keys (Stored Locally)</div>
                <button
                  type="button"
                  className="toggle-vis-btn"
                  onClick={() => setRevealKeys((v) => !v)}
                >
                  {revealKeys ? 'Hide' : 'Show'}
                </button>
              </div>

              <label className="field-label">
                Gemini API Key
                <input
                  className="field-input"
                  type={revealKeys ? 'text' : 'password'}
                  value={draft.apiKeys.geminiApiKey}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      apiKeys: { ...draft.apiKeys, geminiApiKey: e.target.value },
                    })
                  }
                  placeholder="AIza..."
                />
              </label>

              <label className="field-label">
                Groq API Key
                <input
                  className="field-input"
                  type={revealKeys ? 'text' : 'password'}
                  value={draft.apiKeys.groqApiKey}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      apiKeys: { ...draft.apiKeys, groqApiKey: e.target.value },
                    })
                  }
                  placeholder="gsk_..."
                />
              </label>

              <label className="field-label">
                AssemblyAI API Key
                <input
                  className="field-input"
                  type={revealKeys ? 'text' : 'password'}
                  value={draft.apiKeys.assemblyaiApiKey}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      apiKeys: { ...draft.apiKeys, assemblyaiApiKey: e.target.value },
                    })
                  }
                  placeholder="AssemblyAI key"
                />
              </label>

              <label className="field-label">
                Gradium API Key
                <input
                  className="field-input"
                  type={revealKeys ? 'text' : 'password'}
                  value={draft.apiKeys.gradiumApiKey}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      apiKeys: { ...draft.apiKeys, gradiumApiKey: e.target.value },
                    })
                  }
                  placeholder="Gradium key"
                />
              </label>

              <label className="field-label">
                ElevenLabs API Key
                <input
                  className="field-input"
                  type={revealKeys ? 'text' : 'password'}
                  value={draft.apiKeys.elevenlabsApiKey}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      apiKeys: { ...draft.apiKeys, elevenlabsApiKey: e.target.value },
                    })
                  }
                  placeholder="sk_..."
                />
              </label>
            </div>

            <button
              type="button"
              className="secondary-cta"
              onClick={() => setShowAdvanced((v) => !v)}
            >
              {showAdvanced ? 'Hide Worker & Voice Options' : 'Worker Proxy & Voice Options'}
            </button>

            {showAdvanced && (
              <div className="setup-section">
                <label className="field-label">
                  Cloudflare Worker Proxy URL
                  <input
                    className="field-input"
                    value={draft.proxyUrl}
                    onChange={(e) => setDraft({ ...draft, proxyUrl: e.target.value })}
                    placeholder="http://localhost:8787"
                  />
                </label>
                <label className="field-label">
                  Proxy Auth Token (optional)
                  <input
                    className="field-input"
                    type={revealKeys ? 'text' : 'password'}
                    value={draft.authToken}
                    onChange={(e) => setDraft({ ...draft, authToken: e.target.value })}
                    placeholder="X-ClickME-Token"
                  />
                </label>
                <label className="field-label">
                  ElevenLabs Voice ID
                  <input
                    className="field-input"
                    value={draft.voiceId}
                    onChange={(e) => setDraft({ ...draft, voiceId: e.target.value })}
                  />
                </label>
                <label className="checkbox-row">
                  <span>Highlight elements on page</span>
                  <input
                    type="checkbox"
                    checked={draft.highlightElements}
                    onChange={(e) => setDraft({ ...draft, highlightElements: e.target.checked })}
                  />
                </label>
                <label className="checkbox-row">
                  <span>Auto-speak voice responses</span>
                  <input
                    type="checkbox"
                    checked={draft.autoSpeak}
                    onChange={(e) => setDraft({ ...draft, autoSpeak: e.target.checked })}
                  />
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button type="button" className="toggle-vis-btn" onClick={testProxyHealth}>
                    Test Proxy
                  </button>
                  {healthStatus && <span className="setup-sub">{healthStatus}</span>}
                </div>
              </div>
            )}

            <button type="submit" className="save-cta" disabled={!draft.userName.trim()}>
              Save &amp; Jump In
            </button>

            {settings.onboardingComplete && (
              <button type="button" className="secondary-cta" onClick={handleResetProfile}>
                Sign out &amp; clear stored keys
              </button>
            )}
          </form>
        ) : !showFeed ? (
          <div className="hero-container">
            <div className="hero-header">
              <SparkleEmblem />
              <h1 className="hero-title">Let&apos;s jump in, {settings.userName || 'there'}</h1>
            </div>

            <div className="suggestions-stack">
              {SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="suggestion-pill"
                  onClick={() => void submitPrompt(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="feed-list">
            {transcript && <div className="user-bubble">{transcript}</div>}

            {steps.map((step) => (
              <div key={step.id} className="step-card">
                <div className="step-header">
                  <span className="step-badge">STEP {step.step}</span>
                  <span className="step-status">{step.status.replace('_', ' ')}</span>
                </div>
                <div className="step-thought">{step.thought}</div>
                {step.actions.map((item, idx) => (
                  <div key={idx} className="action-row">
                    <span className="action-code">{formatActionSummary(item.action)}</span>
                    {item.result && (
                      <span className={`action-result ${item.result.success ? '' : 'err'}`}>
                        {item.result.success ? 'OK' : 'ERR'}
                      </span>
                    )}
                  </div>
                ))}
                {step.spokenResponse && <div className="spoken-line">{step.spokenResponse}</div>}
              </div>
            ))}

            {awaitingConfirmation && (
              <div className="banner">
                <div className="section-label">Confirmation Required</div>
                <div>{pendingPromptText || 'Approve the planned action to continue?'}</div>
                <div className="banner-actions">
                  <button
                    type="button"
                    className="save-cta"
                    style={{ padding: '7px 12px', width: 'auto' }}
                    onClick={() => void handleConfirm(true)}
                  >
                    Confirm &amp; Execute
                  </button>
                  <button
                    type="button"
                    className="secondary-cta"
                    onClick={() => void handleConfirm(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {micPermissionNeeded && !showingSetupScreen && (
          <div className="banner">
            <strong>Microphone permission required.</strong> Grant mic access once in a Chrome tab to
            enable voice commands.
            <div className="banner-actions">
              <button
                type="button"
                className="save-cta"
                style={{ padding: '7px 12px', width: 'auto' }}
                onClick={openMicPermissionPage}
              >
                Grant Mic Permission
              </button>
            </div>
          </div>
        )}

        {errorMsg && !showingSetupScreen && (
          <div className="banner">
            <div className="section-label">Notice</div>
            <div>{errorMsg}</div>
          </div>
        )}
      </div>

      {!showingSetupScreen && (
        <footer className="composer-dock">
          <div className="composer-card">
            {(showNoticeStrip || isBusy) && (
              <div className="composer-notice">
                <div className="composer-notice-left">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <span className="composer-notice-text">
                    {isBusy ? `${effectiveState}…` : activeTabLabel}
                  </span>
                </div>
                {isBusy ? (
                  <button
                    type="button"
                    className="stop-pill-btn"
                    onClick={() => void emergencyStop()}
                  >
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ghost-icon-btn"
                    style={{ width: 20, height: 20 }}
                    onClick={() => setShowNoticeStrip(false)}
                    title="Dismiss"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                )}
              </div>
            )}

            <textarea
              className="composer-input"
              rows={1}
              value={isListening ? transcript : textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (!textInput.trim() || agentState === 'Thinking' || agentState === 'Executing') {
                    return;
                  }
                  const cmd = textInput.trim();
                  setTextInput('');
                  void submitPrompt(cmd);
                }
              }}
              placeholder={isListening ? 'Listening… speak your command' : 'Ask ClickME or speak'}
              disabled={isListening || agentState === 'Thinking' || agentState === 'Executing'}
            />

            <div className="composer-toolbar">
              <div className="toolbar-left">
                <button
                  type="button"
                  className="ghost-icon-btn"
                  title="New task"
                  onClick={() => {
                    setSteps([]);
                    setTranscript('');
                    setErrorMsg(null);
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </button>

                {isBusy && (
                  <div className="waveform" aria-hidden="true">
                    {waveBars.map((bar, idx) => (
                      <div
                        key={idx}
                        className="wave-bar"
                        style={{ height: `${Math.round(bar * 16)}px` }}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="toolbar-right">
                <select
                  className="model-select"
                  value={settings.llmProvider}
                  onChange={(e) =>
                    updateSettings({ llmProvider: e.target.value as LlmChoice })
                  }
                  title="Select LLM provider"
                >
                  <option value="auto">Auto</option>
                  <option value="gemini">Gemini</option>
                  <option value="groq">Groq</option>
                </select>

                {textInput.trim() ? (
                  <button
                    type="button"
                    className="voice-action-btn send-ready"
                    title="Run command"
                    disabled={agentState === 'Thinking' || agentState === 'Executing'}
                    onClick={() => {
                      const cmd = textInput.trim();
                      setTextInput('');
                      void submitPrompt(cmd);
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <line x1="12" y1="19" x2="12" y2="5" />
                      <polyline points="5 12 12 5 19 12" />
                    </svg>
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`voice-action-btn ${isListening ? 'listening' : ''}`}
                    title={isListening ? 'Stop listening & execute' : 'Speak command (Alt+Shift+M)'}
                    disabled={!isListening && (agentState === 'Thinking' || agentState === 'Executing')}
                    onClick={toggleMic}
                  >
                    {isListening ? (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="6" y="6" width="12" height="12" rx="2" />
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                        <line x1="12" y1="19" x2="12" y2="22" />
                      </svg>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

export default App;
