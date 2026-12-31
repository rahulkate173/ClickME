import type { ActionResult, AgentAction } from '@clickme/shared';
import { clickElement } from './tools/click-element.js';
import { extractText } from './tools/extract-text.js';
import { pressKey } from './tools/press-key.js';
import { scrollPage } from './tools/scroll-page.js';
import { selectOption } from './tools/select-option.js';
import { typeText } from './tools/type-text.js';
import { waitMs } from './tools/wait.js';
import { ToolValidator } from './validator.js';

export interface DomExecutionOptions {
  highlight?: boolean;
}

export class ToolExecutor {
  private readonly validator = new ToolValidator();

  async executeDomAction(rawAction: AgentAction, options: DomExecutionOptions = {}): Promise<ActionResult> {
    const action = this.validator.validate(rawAction);

    switch (action.type) {
      case 'click':
        return clickElement(action.elementId, { highlight: options.highlight });
      case 'type':
        return typeText(action.elementId, action.text, {
          pressEnter: action.pressEnter,
          highlight: options.highlight,
        });
      case 'scroll':
        return scrollPage(action.direction, action.amount);
      case 'select_option':
        return selectOption(action.elementId, action.value, { highlight: options.highlight });
      case 'press_key':
        return pressKey(action.key);
      case 'extract_text':
        return extractText(action.selector);
      case 'wait':
        return waitMs(action.ms);
      default:
        return {
          success: false,
          message: `Action "${action.type}" must be executed in background service worker`,
        };
    }
  }
}
