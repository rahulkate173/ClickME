import { MAX_WAIT_MS, type ActionResult } from '@clickme/shared';

export async function waitMs(ms: number): Promise<ActionResult> {
  const clamped = Math.max(0, Math.min(ms, MAX_WAIT_MS));
  await new Promise((resolve) => setTimeout(resolve, clamped));
  return { success: true, message: `Waited ${clamped}ms` };
}
