import type { AgentRequestPayload, InteractiveElement } from '@clickme/shared';

function formatElement(el: InteractiveElement): string {
  const parts: string[] = [`[${el.id}]`, `<${el.tag}>`];
  if (el.role) parts.push(`role=${el.role}`);
  if (el.type) parts.push(`type=${el.type}`);
  if (el.text) parts.push(`text=${JSON.stringify(el.text.slice(0, 80))}`);
  if (el.ariaLabel && el.ariaLabel !== el.text) {
    parts.push(`aria=${JSON.stringify(el.ariaLabel.slice(0, 60))}`);
  }
  if (el.placeholder) parts.push(`placeholder=${JSON.stringify(el.placeholder.slice(0, 50))}`);
  if (el.value) parts.push(`value=${JSON.stringify(el.value.slice(0, 50))}`);
  if (el.href) parts.push(`href=${JSON.stringify(el.href.slice(0, 100))}`);
  if (el.disabled) parts.push('disabled');
  if (!el.inViewport) parts.push('offscreen');
  return parts.join(' ');
}

export class PromptBuilder {
  buildSystemInstruction(): string {
    return [
      'You are ClickME, a voice-first autonomous browser agent inside a Chrome extension.',
      'Your job is to inspect the active tab DOM snapshot, open tabs, and prior action history, then output a strict JSON plan for the next step.',
      '',
      'Rules:',
      '1. Always respond with valid JSON matching the required schema: { thought, spoken_response, done, requires_confirmation, actions }.',
      '2. Keep spoken_response concise (one natural spoken sentence) because it is synthesized via Text-to-Speech.',
      '3. Available action shapes (include ALL required fields for each action):',
      '   - navigate: { type: "navigate", url } | open_tab: { type: "open_tab", url }',
      '   - switch_tab: { type: "switch_tab", tabId } (tabId MUST be an integer from OPEN TABS) | close_tab: { type: "close_tab", tabId? }',
      '   - go_back | go_forward | reload',
      '   - click: { type: "click", elementId } | type: { type: "type", elementId, text, pressEnter? }',
      '   - select_option: { type: "select_option", elementId, value }',
      '   - scroll: { type: "scroll", direction: "up"|"down"|"top"|"bottom", amount? }',
      '   - press_key: { type: "press_key", key } | extract_text: { type: "extract_text", selector? } | wait: { type: "wait", ms }',
      '4. For page interactions (click, type, select_option), ONLY target elementId integers present in pageContext.elements.',
      '4. For navigation, use navigate (current tab) or open_tab (new tab) with full https:// URLs, or switch_tab with an existing tabId.',
      '5. If the current page is restricted (e.g. chrome://newtab or extension page), use navigate or open_tab to go to a web URL instead of trying to click DOM elements.',
      '6. You may batch 1-3 closely coupled actions (e.g. type into a search box with pressEnter: true), then observe the updated DOM on the next step.',
      '7. Set requires_confirmation=true and explain clearly in spoken_response before destructive, financial, auth, or irreversible submissions (sending messages/emails, checkout, deleting items).',
      '8. Set done=true and actions=[] once the user goal is completed or if you are answering a question directly from pageText.',
      '9. If an action failed in history, adapt rather than repeating the exact same failing action.',
    ].join('\n');
  }

  buildUserPrompt(request: AgentRequestPayload): string {
    const { prompt, pageContext, tabs, history } = request;

    const tabsSummary = tabs
      .map((t) => `- tabId=${t.tabId}${t.active ? ' (ACTIVE)' : ''}: "${t.title}" <${t.url}>`)
      .join('\n');

    const elementsSummary =
      pageContext.elements.length > 0
        ? pageContext.elements.map(formatElement).join('\n')
        : '(no interactive elements extracted)';

    const historySummary =
      history.length > 0
        ? history
            .slice(-15)
            .map(
              (h) =>
                `Step ${h.step}: action=${JSON.stringify(h.action)} -> ${h.result.success ? 'OK' : 'ERR'}${
                  h.result.message ? ` (${h.result.message})` : ''
                }`,
            )
            .join('\n')
        : '(none yet)';

    return [
      `USER COMMAND: ${prompt}`,
      '',
      'ACTIVE PAGE:',
      `URL: ${pageContext.url}`,
      `Title: ${pageContext.title}`,
      `Viewport: ${pageContext.viewport.width}x${pageContext.viewport.height}, ScrollY: ${pageContext.scroll.y}/${pageContext.scroll.maxScrollY}`,
      pageContext.restricted ? 'Restricted Page: true (DOM actions unavailable; use navigate/open_tab/switch_tab)' : '',
      pageContext.pageText ? `Visible Text Snippet:\n${pageContext.pageText.slice(0, 1500)}` : '',
      '',
      'INTERACTIVE ELEMENTS:',
      elementsSummary,
      '',
      'OPEN TABS:',
      tabsSummary || '(none)',
      '',
      'ACTION HISTORY:',
      historySummary,
    ]
      .filter(Boolean)
      .join('\n');
  }
}
