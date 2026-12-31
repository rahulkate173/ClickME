import type { ActionResult } from '@clickme/shared';
import { PageReader } from '@clickme/browser-core';

export async function extractText(selector?: string): Promise<ActionResult> {
  try {
    const text = new PageReader().extractSelectorText(selector);
    return {
      success: true,
      message: `Extracted ${text.length} chars${selector ? ` from ${selector}` : ''}`,
      data: { text },
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}
