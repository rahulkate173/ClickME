import { describe, expect, it } from 'vitest';
import {
  AgentActionSchema,
  AgentRequestSchema,
  AgentResponseSchema,
  parseAgentResponse,
} from '../schemas.js';

describe('shared schemas', () => {
  it('parses strict agent action payloads', () => {
    const sample = {
      thought: 'Need to search for ClickME on GitHub.',
      spoken_response: 'Opening GitHub and searching for ClickME.',
      done: false,
      requires_confirmation: false,
      actions: [
        { type: 'navigate', url: 'https://github.com' },
        { type: 'click', elementId: 4 },
        { type: 'type', elementId: 5, text: 'ClickME', pressEnter: true },
        { type: 'scroll', direction: 'down', amount: 500 },
        { type: 'wait', ms: 1000 },
      ],
    };

    const parsed = AgentResponseSchema.parse(sample);
    expect(parsed.actions).toHaveLength(5);
    expect(parsed.done).toBe(false);
  });

  it('strips null fields emitted by strict JSON schema providers', () => {
    const rawFromGrok = {
      thought: 'Click submit',
      spoken_response: 'Clicking submit now.',
      done: false,
      requires_confirmation: true,
      actions: [
        {
          type: 'click',
          url: null,
          tabId: null,
          elementId: 12,
          text: null,
          pressEnter: null,
          direction: null,
          amount: null,
          value: null,
          key: null,
          selector: null,
          ms: null,
        },
      ],
    };

    const parsed = parseAgentResponse(rawFromGrok);
    expect(parsed.actions[0]).toEqual({ type: 'click', elementId: 12 });
    expect(parsed.requires_confirmation).toBe(true);
  });

  it('rejects wait ms above MAX_WAIT_MS', () => {
    const bad = AgentActionSchema.safeParse({ type: 'wait', ms: 60000 });
    expect(bad.success).toBe(false);
  });

  it('validates AgentRequestSchema', () => {
    const req = AgentRequestSchema.parse({
      prompt: 'Scroll down',
      pageContext: {
        url: 'https://example.com',
        title: 'Example',
        viewport: { width: 1280, height: 800 },
        scroll: { x: 0, y: 0, maxScrollY: 1200 },
        elements: [{ id: 1, tag: 'a', text: 'More info', inViewport: true }],
      },
      tabs: [{ tabId: 1, windowId: 1, url: 'https://example.com', title: 'Example', active: true }],
      history: [],
    });
    expect(req.prompt).toBe('Scroll down');
  });
});
