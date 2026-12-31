export type AgentState = 'Idle' | 'Listening' | 'Thinking' | 'Executing' | 'Speaking';

export interface InteractiveElement {
  id: number;
  tag: string;
  role?: string;
  text: string;
  placeholder?: string;
  ariaLabel?: string;
  type?: string;
  value?: string;
  href?: string;
  disabled?: boolean;
  inViewport: boolean;
}

export interface PageContext {
  url: string;
  title: string;
  viewport: {
    width: number;
    height: number;
  };
  scroll: {
    x: number;
    y: number;
    maxScrollY: number;
  };
  pageText?: string;
  elements: InteractiveElement[];
  restricted?: boolean;
}

export interface TabInfo {
  tabId: number;
  windowId: number;
  url: string;
  title: string;
  active: boolean;
}

export type ScrollDirection = 'up' | 'down' | 'top' | 'bottom';

export type AgentAction =
  | { type: 'navigate'; url: string }
  | { type: 'open_tab'; url: string }
  | { type: 'switch_tab'; tabId: number }
  | { type: 'close_tab'; tabId?: number }
  | { type: 'go_back' }
  | { type: 'go_forward' }
  | { type: 'reload' }
  | { type: 'click'; elementId: number }
  | { type: 'type'; elementId: number; text: string; pressEnter?: boolean }
  | { type: 'scroll'; direction: ScrollDirection; amount?: number }
  | { type: 'select_option'; elementId: number; value: string }
  | { type: 'press_key'; key: string }
  | { type: 'extract_text'; selector?: string }
  | { type: 'wait'; ms: number };

export interface AgentResponse {
  thought: string;
  spoken_response: string;
  done: boolean;
  requires_confirmation: boolean;
  actions: AgentAction[];
}

export interface ActionResult {
  success: boolean;
  message?: string;
  data?: unknown;
}

export interface ActionHistoryEntry {
  step: number;
  thought: string;
  action: AgentAction;
  result: ActionResult;
}

export interface AgentStepActionLog {
  action: AgentAction;
  result?: ActionResult;
}

export interface AgentStepLog {
  id: string;
  step: number;
  thought: string;
  spokenResponse: string;
  actions: AgentStepActionLog[];
  status: 'pending' | 'running' | 'done' | 'error' | 'awaiting_confirmation';
  timestamp: number;
}

export type LlmChoice = 'auto' | 'gemini' | 'groq';
export type SttProviderChoice = 'assemblyai' | 'gradium';

export interface UserApiKeys {
  geminiApiKey: string;
  groqApiKey: string;
  assemblyaiApiKey: string;
  gradiumApiKey: string;
  elevenlabsApiKey: string;
}

export interface ExtensionSettings {
  userName: string;
  onboardingComplete: boolean;
  llmProvider: LlmChoice;
  sttProvider: SttProviderChoice;
  apiKeys: UserApiKeys;
  proxyUrl: string;
  authToken: string;
  voiceId: string;
  highlightElements: boolean;
  autoSpeak: boolean;
  sttMode: 'streaming' | 'fallback';
}

export interface AgentRequestPayload {
  prompt: string;
  pageContext: PageContext;
  tabs: TabInfo[];
  history: ActionHistoryEntry[];
}
