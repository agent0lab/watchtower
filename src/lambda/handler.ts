import type { Handler } from 'aws-lambda';
import { runOnce } from '../runtime/run-once.js';

/**
 * AWS Lambda handler for EventBridge scheduled invocations.
 */
export const handler: Handler = async () => {
  await runOnce();
  return { ok: true };
};


