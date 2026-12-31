import { z } from 'zod';
import { MAX_WAIT_MS } from './constants.js';

export const InteractiveElementSchema = z.object({
  id: z.number().int().positive(),
  tag: z.string(),
  role: z.string().optional(),
  text: z.string(),
  placeholder: z.string().optional(),
  ariaLabel: z.string().optional(),
  type: z.string().optional(),
  value: z.string().optional(),
  href: z.string().optional(),
  disabled: z.boolean().optional(),
  inViewport: z.boolean(),
});

export const PageContextSchema = z.object({
  url: z.string(),
  title: z.string(),
  viewport: z.object({
    width: z.number(),
    height: z.number(),
  }),
  scroll: z.object({
    x: z.number(),
    y: z.number(),
    maxScrollY: z.number(),
  }),
  pageText: z.string().optional(),
  elements: z.array(InteractiveElementSchema),
  restricted: z.boolean().optional(),
});

export const TabInfoSchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int(),
  url: z.string(),
  title: z.string(),
  active: z.boolean(),
});

export const AgentActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('navigate'), url: z.string().min(1) }),
  z.object({ type: z.literal('open_tab'), url: z.string().min(1) }),
  z.object({ type: z.literal('switch_tab'), tabId: z.number().int() }),
  z.object({ type: z.literal('close_tab'), tabId: z.number().int().optional() }),
  z.object({ type: z.literal('go_back') }),
  z.object({ type: z.literal('go_forward') }),
  z.object({ type: z.literal('reload') }),
  z.object({ type: z.literal('click'), elementId: z.number().int().positive() }),
  z.object({
    type: z.literal('type'),
    elementId: z.number().int().positive(),
    text: z.string(),
    pressEnter: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('scroll'),
    direction: z.enum(['up', 'down', 'top', 'bottom']),
    amount: z.number().positive().optional(),
  }),
  z.object({
    type: z.literal('select_option'),
    elementId: z.number().int().positive(),
    value: z.string(),
  }),
  z.object({ type: z.literal('press_key'), key: z.string().min(1) }),
  z.object({ type: z.literal('extract_text'), selector: z.string().optional() }),
  z.object({
    type: z.literal('wait'),
    ms: z.number().int().nonnegative().max(MAX_WAIT_MS),
  }),
]);

export const AgentResponseSchema = z.object({
  thought: z.string().min(1),
  spoken_response: z.string().min(1),
  done: z.boolean(),
  requires_confirmation: z.boolean(),
  actions: z.array(AgentActionSchema),
});

export const ActionResultSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  data: z.unknown().optional(),
});

export const ActionHistoryEntrySchema = z.object({
  step: z.number().int().positive(),
  thought: z.string(),
  action: AgentActionSchema,
  result: ActionResultSchema,
});

export const AgentRequestSchema = z.object({
  prompt: z.string().min(1).max(4000),
  pageContext: PageContextSchema,
  tabs: z.array(TabInfoSchema),
  history: z.array(ActionHistoryEntrySchema).default([]),
});

export const TtsRequestSchema = z.object({
  text: z.string().min(1).max(2500),
  voiceId: z.string().min(1).max(128).optional(),
});

export const SttTokenRequestSchema = z.object({
  sampleRate: z.number().int().min(8000).max(48000).optional(),
  expiresInSeconds: z.number().int().min(30).max(600).optional(),
});

export const StructuredAgentOutputZodSchema = z.object({
  thought: z.string().describe('Brief reasoning about what is on screen and what to do next.'),
  spoken_response: z
    .string()
    .describe('Short, natural 1-sentence status or answer to speak to the user.'),
  done: z.boolean().describe('True only when the user goal is fully satisfied or cannot proceed.'),
  requires_confirmation: z
    .boolean()
    .describe(
      'True before irreversible or sensitive actions such as purchases, deletions, or sending messages.',
    ),
  actions: z
    .array(
      z.object({
        type: z.enum([
          'navigate',
          'open_tab',
          'switch_tab',
          'close_tab',
          'go_back',
          'go_forward',
          'reload',
          'click',
          'type',
          'scroll',
          'select_option',
          'press_key',
          'extract_text',
          'wait',
        ]),
        url: z.string().optional(),
        tabId: z.number().int().optional(),
        elementId: z.number().int().optional(),
        text: z.string().optional(),
        pressEnter: z.boolean().optional(),
        direction: z.enum(['up', 'down', 'top', 'bottom']).optional(),
        amount: z.number().int().optional(),
        value: z.string().optional(),
        key: z.string().optional(),
        selector: z.string().optional(),
        ms: z.number().int().optional(),
      }),
    )
    .describe('Ordered browser or DOM actions to execute next. Empty array when done is true.'),
});

export const StructuredAgentOutputNullableZodSchema = z.object({
  thought: z.string().describe('Brief reasoning about what is on screen and what to do next.'),
  spoken_response: z
    .string()
    .describe('Short, natural 1-sentence status or answer to speak to the user.'),
  done: z.boolean().describe('True only when the user goal is fully satisfied or cannot proceed.'),
  requires_confirmation: z
    .boolean()
    .describe(
      'True before irreversible or sensitive actions such as purchases, deletions, or sending messages.',
    ),
  actions: z
    .array(
      z.object({
        type: z.enum([
          'navigate',
          'open_tab',
          'switch_tab',
          'close_tab',
          'go_back',
          'go_forward',
          'reload',
          'click',
          'type',
          'scroll',
          'select_option',
          'press_key',
          'extract_text',
          'wait',
        ]),
        url: z.string().nullable().optional(),
        tabId: z.number().int().nullable().optional(),
        elementId: z.number().int().nullable().optional(),
        text: z.string().nullable().optional(),
        pressEnter: z.boolean().nullable().optional(),
        direction: z.enum(['up', 'down', 'top', 'bottom']).nullable().optional(),
        amount: z.number().int().nullable().optional(),
        value: z.string().nullable().optional(),
        key: z.string().nullable().optional(),
        selector: z.string().nullable().optional(),
        ms: z.number().int().nullable().optional(),
      }),
    )
    .describe('Ordered browser or DOM actions to execute next. Empty array when done is true.'),
});

/**
 * Normalizes loosely structured LLM JSON (for instance, null fields emitted under strict JSON schemas)
 * into a validated AgentResponse.
 */
export function parseAgentResponse(raw: unknown): z.infer<typeof AgentResponseSchema> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Agent response must be a JSON object');
  }
  const obj = raw as Record<string, unknown>;
  const rawActions = Array.isArray(obj.actions) ? obj.actions : [];

  const cleanedActions = rawActions.map((item) => {
    if (!item || typeof item !== 'object') {
      throw new Error('Each action must be an object');
    }
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
      if (v === null || v === undefined) continue;
      if ((k === 'tabId' || k === 'elementId' || k === 'amount' || k === 'ms') && typeof v === 'string') {
        const num = Number(v);
        if (Number.isFinite(num)) {
          clean[k] = Math.trunc(num);
          continue;
        }
      }
      if (k === 'pressEnter' && typeof v === 'string') {
        clean[k] = v.toLowerCase() === 'true';
        continue;
      }
      clean[k] = v;
    }
    return clean;
  });

  return AgentResponseSchema.parse({
    thought: typeof obj.thought === 'string' && obj.thought.trim() ? obj.thought.trim() : 'Evaluating next step.',
    spoken_response:
      typeof obj.spoken_response === 'string' && obj.spoken_response.trim()
        ? obj.spoken_response.trim()
        : 'Working on it.',
    done: Boolean(obj.done),
    requires_confirmation: Boolean(obj.requires_confirmation),
    actions: cleanedActions,
  });
}

export const ACTION_TYPE_ENUM = [
  'navigate',
  'open_tab',
  'switch_tab',
  'close_tab',
  'go_back',
  'go_forward',
  'reload',
  'click',
  'type',
  'scroll',
  'select_option',
  'press_key',
  'extract_text',
  'wait',
] as const;

export const GEMINI_AGENT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    thought: {
      type: 'STRING',
      description: 'Brief reasoning about what is on screen and what to do next.',
    },
    spoken_response: {
      type: 'STRING',
      description: 'Short, natural 1-sentence status or answer to speak to the user.',
    },
    done: {
      type: 'BOOLEAN',
      description: 'True only when the user goal is fully satisfied or cannot proceed.',
    },
    requires_confirmation: {
      type: 'BOOLEAN',
      description:
        'True before irreversible/sensitive actions (purchases, deletions, sending messages, form submissions with personal data).',
    },
    actions: {
      type: 'ARRAY',
      description: 'Ordered browser or DOM actions to execute next. Empty array when done is true.',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            enum: [...ACTION_TYPE_ENUM],
          },
          url: { type: 'STRING', description: 'Target URL for navigate or open_tab.' },
          tabId: { type: 'INTEGER', description: 'Target tabId for switch_tab or close_tab.' },
          elementId: {
            type: 'INTEGER',
            description: 'Target data-clickme-id for click, type, or select_option.',
          },
          text: { type: 'STRING', description: 'Text to type for type action.' },
          pressEnter: { type: 'BOOLEAN', description: 'Whether to press Enter after typing.' },
          direction: {
            type: 'STRING',
            enum: ['up', 'down', 'top', 'bottom'],
            description: 'Scroll direction.',
          },
          amount: { type: 'INTEGER', description: 'Pixel amount for scroll up/down.' },
          value: { type: 'STRING', description: 'Option value or label for select_option.' },
          key: { type: 'STRING', description: 'Key name for press_key (e.g., Enter, Escape, Tab).' },
          selector: { type: 'STRING', description: 'Optional CSS selector for extract_text.' },
          ms: { type: 'INTEGER', description: 'Milliseconds to wait (0-10000).' },
        },
        required: ['type'],
      },
    },
  },
  required: ['thought', 'spoken_response', 'done', 'requires_confirmation', 'actions'],
} as const;

export const GROK_AGENT_RESPONSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    thought: { type: 'string' },
    spoken_response: { type: 'string' },
    done: { type: 'boolean' },
    requires_confirmation: { type: 'boolean' },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          type: { type: 'string', enum: [...ACTION_TYPE_ENUM] },
          url: { type: ['string', 'null'] },
          tabId: { type: ['integer', 'null'] },
          elementId: { type: ['integer', 'null'] },
          text: { type: ['string', 'null'] },
          pressEnter: { type: ['boolean', 'null'] },
          direction: { type: ['string', 'null'], enum: ['up', 'down', 'top', 'bottom', null] },
          amount: { type: ['integer', 'null'] },
          value: { type: ['string', 'null'] },
          key: { type: ['string', 'null'] },
          selector: { type: ['string', 'null'] },
          ms: { type: ['integer', 'null'] },
        },
        required: [
          'type',
          'url',
          'tabId',
          'elementId',
          'text',
          'pressEnter',
          'direction',
          'amount',
          'value',
          'key',
          'selector',
          'ms',
        ],
      },
    },
  },
  required: ['thought', 'spoken_response', 'done', 'requires_confirmation', 'actions'],
} as const;
