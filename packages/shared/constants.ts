export const APP_NAME = 'ClickME';
export const DEFAULT_MAX_STEPS = 10;
export const DEFAULT_PROXY_URL = 'http://127.0.0.1:8787';
export const MAX_EXTRACTED_ELEMENTS = 120;
export const MAX_PAGE_TEXT_LENGTH = 2000;
export const ACTION_SETTLE_DELAY_MS = 350;
export const MAX_WAIT_MS = 10_000;

export const AGENT_STATES = [
  'Idle',
  'Listening',
  'Thinking',
  'Executing',
  'Speaking',
] as const;

export const DEFAULT_ELEVENLABS_VOICE_ID = '21m00Tcm4TlvDq8ikWAM';
