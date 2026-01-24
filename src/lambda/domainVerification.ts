import type { Handler } from 'aws-lambda';
import { runOnce } from '../runtime/run-once.js';
import { domainVerificationRole } from '../roles/domainVerification/role.js';

/**
 * AWS Lambda handler for the Domain Verification watchtower role.
 * Currently a safe no-op (loads zero targets).
 */
export const handler: Handler = async () => {
  await runOnce({ role: domainVerificationRole });
  return { ok: true, role: 'domainVerification' };
};


