export type BrowserToolScope = 'background' | 'content';

export interface BrowserToolDefinition {
  type: string;
  scope: BrowserToolScope;
  description: string;
}

export class ToolRegistry {
  private readonly tools = new Map<string, BrowserToolDefinition>();

  constructor() {
    this.registerDefaults();
  }

  register(def: BrowserToolDefinition): void {
    this.tools.set(def.type, def);
  }

  get(type: string): BrowserToolDefinition | undefined {
    return this.tools.get(type);
  }

  list(): BrowserToolDefinition[] {
    return Array.from(this.tools.values());
  }

  private registerDefaults(): void {
    const defaults: BrowserToolDefinition[] = [
      { type: 'navigate', scope: 'background', description: 'Navigate active tab to URL' },
      { type: 'open_tab', scope: 'background', description: 'Open URL in a new tab' },
      { type: 'switch_tab', scope: 'background', description: 'Switch to tab by tabId' },
      { type: 'close_tab', scope: 'background', description: 'Close active or specified tab' },
      { type: 'go_back', scope: 'background', description: 'Go back in tab history' },
      { type: 'go_forward', scope: 'background', description: 'Go forward in tab history' },
      { type: 'reload', scope: 'background', description: 'Reload active tab' },
      { type: 'click', scope: 'content', description: 'Click element by data-clickme-id' },
      { type: 'type', scope: 'content', description: 'Type text into input or contenteditable' },
      { type: 'scroll', scope: 'content', description: 'Scroll the page' },
      { type: 'select_option', scope: 'content', description: 'Select option in <select>' },
      { type: 'press_key', scope: 'content', description: 'Dispatch keyboard key press' },
      { type: 'extract_text', scope: 'content', description: 'Extract readable page text' },
      { type: 'wait', scope: 'content', description: 'Pause execution for ms' },
    ];
    for (const def of defaults) {
      this.register(def);
    }
  }
}
