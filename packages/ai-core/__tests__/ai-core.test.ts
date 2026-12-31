import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import {
  AgentPlannerGraph,
  GeminiProvider,
  GroqProvider,
  IntentParser,
  PromptBuilder,
  createLangSmithObservability,
} from '../index.js';
import { StructuredAgentOutputZodSchema, type AgentRequestPayload } from '@clickme/shared';

const sampleRequest: AgentRequestPayload = {
  prompt: 'Search for AI news',
  pageContext: {
    url: 'https://example.com',
    title: 'Example',
    viewport: { width: 1280, height: 720 },
    scroll: { x: 0, y: 0, maxScrollY: 400 },
    pageText: 'Welcome to Example',
    elements: [
      { id: 1, tag: 'input', type: 'search', placeholder: 'Search', inViewport: true, text: '' },
    ],
  },
  tabs: [{ tabId: 10, windowId: 1, url: 'https://example.com', title: 'Example', active: true }],
  history: [],
};

describe('ai-core with LangChain, LangGraph, and LangSmith', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds prompt containing elements and tabs', () => {
    const prompt = new PromptBuilder().buildUserPrompt(sampleRequest);
    expect(prompt).toContain('USER COMMAND: Search for AI news');
    expect(prompt).toContain('[1] <input>');
    expect(prompt).toContain('tabId=10 (ACTIVE)');
  });

  it('parses fenced JSON responses cleanly', () => {
    const parser = new IntentParser();
    const res = parser.parse(
      '```json\n{"thought":"Type query","spoken_response":"Searching now.","done":false,"requires_confirmation":false,"actions":[{"type":"type","elementId":1,"text":"AI news","pressEnter":true}]}\n```',
    );
    expect(res.actions[0]).toEqual({
      type: 'type',
      elementId: 1,
      text: 'AI news',
      pressEnter: true,
    });
  });

  it('retries via LangGraph conditional edge when an invalid elementId is emitted', async () => {
    const invokeMock = vi
      .fn()
      .mockResolvedValueOnce({
        thought: 'Click element 99',
        spoken_response: 'Clicking search.',
        done: false,
        requires_confirmation: false,
        actions: [{ type: 'click', elementId: 99 }],
      })
      .mockResolvedValueOnce({
        thought: 'Use valid element 1',
        spoken_response: 'Typing search query.',
        done: false,
        requires_confirmation: false,
        actions: [{ type: 'type', elementId: 1, text: 'AI news', pressEnter: true }],
      });

    const fakeModel = {
      withStructuredOutput: vi.fn().mockReturnValue({ invoke: invokeMock }),
    } as unknown as BaseChatModel;

    const graph = new AgentPlannerGraph(fakeModel, 'test-provider');
    const plan = await graph.invoke(sampleRequest);

    expect(invokeMock).toHaveBeenCalledTimes(2);
    expect(plan.actions[0]).toEqual({
      type: 'type',
      elementId: 1,
      text: 'AI news',
      pressEnter: true,
    });
  });

  it('retries via LangGraph when an action is missing a required field like tabId', async () => {
    const invokeMock = vi
      .fn()
      .mockResolvedValueOnce({
        thought: 'Switch tab',
        spoken_response: 'Switching tab.',
        done: false,
        requires_confirmation: false,
        actions: [{ type: 'switch_tab' }],
      })
      .mockResolvedValueOnce({
        thought: 'Switch to tab 10',
        spoken_response: 'Switching to Example tab.',
        done: false,
        requires_confirmation: false,
        actions: [{ type: 'switch_tab', tabId: '10' }],
      });

    const fakeModel = {
      withStructuredOutput: vi.fn().mockReturnValue({ invoke: invokeMock }),
    } as unknown as BaseChatModel;

    const graph = new AgentPlannerGraph(fakeModel, 'groq');
    const plan = await graph.invoke(sampleRequest);

    expect(invokeMock).toHaveBeenCalledTimes(2);
    expect(plan.actions[0]).toEqual({ type: 'switch_tab', tabId: 10 });
  });

  it('instantiates ChatGoogleGenerativeAI and ChatGroq models with Gemini-safe responseSchema', () => {
    const gemini = new GeminiProvider({ apiKey: 'gem-test', model: 'gemini-2.5-flash' });
    const groq = new GroqProvider({ apiKey: 'groq-test', model: 'llama-3.3-70b-versatile' });

    const geminiModel = gemini.getChatModel();
    expect(geminiModel).toBeDefined();
    expect(groq.getChatModel()).toBeDefined();

    // Ensure Gemini structured output schema has no array "type" fields (which Gemini Protobuf rejects)
    const structured = geminiModel.withStructuredOutput(StructuredAgentOutputZodSchema);
    const serialized = JSON.stringify(structured);
    expect(serialized).not.toContain('"type":["');
    expect(serialized).not.toContain('"anyOf"');
  });

  it('configures LangSmith observability only when enabled with API key', async () => {
    const disabled = createLangSmithObservability({ enabled: false, apiKey: 'ls-key' });
    expect(disabled.enabled).toBe(false);
    expect(disabled.tracer).toBeNull();
    await expect(disabled.flush()).resolves.toBeUndefined();

    const enabled = createLangSmithObservability({
      enabled: true,
      apiKey: 'ls-test-key',
      projectName: 'clickme-test',
    });
    expect(enabled.enabled).toBe(true);
    expect(enabled.tracer).not.toBeNull();
    expect(enabled.client).not.toBeNull();
  });
});
