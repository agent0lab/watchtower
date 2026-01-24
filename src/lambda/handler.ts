import type { Handler } from 'aws-lambda';
import { runOnce } from '../runtime/run-once.js';
import { reachabilityRole } from '../roles/reachability/role.js';

/**
 * AWS Lambda handler for EventBridge scheduled invocations.
 */
export const handler: Handler = async () => {
  // Backwards-compatible default: reachability role.
  await runOnce({ role: reachabilityRole });
  return { ok: true };
};



