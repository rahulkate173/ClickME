import type {
  ActionResult,
  AgentAction,
  AgentState,
  AgentStepLog,
  ExtensionSettings,
  PageContext,
} from '@clickme/shared';

export type MessageType =
  | 'PING'
  | 'ACTION_REQUEST'
  | 'ACTION_RESULT'
  | 'GET_DOM_SNAPSHOT'
  | 'EXECUTE_ACTION'
  | 'START_AGENT_TASK'
  | 'CANCEL_AGENT_TASK'
  | 'CONFIRM_AGENT_ACTIONS'
  | 'GET_AGENT_STATUS'
  | 'AGENT_STATE_UPDATE'
  | 'AGENT_STEP_UPDATE'
  | 'AGENT_FINAL_RESPONSE'
  | 'TOGGLE_MIC_COMMAND'
  | 'MIC_PERMISSION_GRANTED'
  | 'SETTINGS_UPDATED';

export interface ExtensionMessage<TPayload = unknown> {
  type: MessageType;
  payload: TPayload;
}

export type ClickMeRuntimeMessage =
  | { type: 'PING'; payload?: undefined }
  | { type: 'ACTION_REQUEST'; payload: { action: AgentAction; highlight?: boolean } }
  | { type: 'ACTION_RESULT'; payload: ActionResult }
  | { type: 'GET_DOM_SNAPSHOT'; payload?: { includeOffscreen?: boolean } }
  | { type: 'EXECUTE_ACTION'; payload: { action: AgentAction; highlight?: boolean } }
  | { type: 'START_AGENT_TASK'; payload: { prompt: string; settings?: Partial<ExtensionSettings> } }
  | { type: 'CANCEL_AGENT_TASK'; payload?: undefined }
  | { type: 'CONFIRM_AGENT_ACTIONS'; payload: { runId: string; approved: boolean } }
  | { type: 'GET_AGENT_STATUS'; payload?: undefined }
  | { type: 'AGENT_STATE_UPDATE'; payload: { runId?: string; state: AgentState; error?: string } }
  | { type: 'AGENT_STEP_UPDATE'; payload: { runId: string; stepLog: AgentStepLog } }
  | {
      type: 'AGENT_FINAL_RESPONSE';
      payload: { runId: string; spokenResponse: string; done: boolean; error?: string };
    }
  | { type: 'TOGGLE_MIC_COMMAND'; payload?: undefined }
  | { type: 'MIC_PERMISSION_GRANTED'; payload?: undefined }
  | { type: 'SETTINGS_UPDATED'; payload: ExtensionSettings };

export interface DomSnapshotResponse {
  success: boolean;
  pageContext?: PageContext;
  error?: string;
}

export interface AgentStatusResponse {
  state: AgentState;
  activeRunId: string | null;
  steps: AgentStepLog[];
  awaitingConfirmation: boolean;
}
