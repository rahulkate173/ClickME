import type { AgentAction } from '@clickme/shared';

export class ToolSelector {
  partitionActions(actions: AgentAction[]): {
    browserActions: AgentAction[];
    domActions: AgentAction[];
  } {
    const browserTypes = new Set([
      'navigate',
      'open_tab',
      'switch_tab',
      'close_tab',
      'go_back',
      'go_forward',
      'reload',
    ]);
    return {
      browserActions: actions.filter((a) => browserTypes.has(a.type)),
      domActions: actions.filter((a) => !browserTypes.has(a.type)),
    };
  }
}
