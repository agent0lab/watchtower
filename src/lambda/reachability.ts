import type { Handler } from 'aws-lambda';
import { runOnce } from '../runtime/run-once.js';
import { reachabilityRole } from '../roles/reachability/role.js';

/**
 * AWS Lambda handler for the Reachability watchtower role.
 */
export const handler: Handler = async () => {
  await runOnce({ role: reachabilityRole });
  return { ok: true, role: 'reachability' };
};


