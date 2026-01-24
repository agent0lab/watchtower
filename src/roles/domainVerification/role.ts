import type { SDK } from 'agent0-sdk';
import type { WatchtowerConfig } from '../../runtime/config.js';
import type { RoleContext, RolePlugin, WatchtowerFeedbackIntent } from '../types.js';

/**
 * Placeholder for future domain verification watchtower.
 * Intentionally returns no targets yet (safe no-op deployment).
 */
export const domainVerificationRole: RolePlugin<unknown, unknown> = {
  roleId: 'domainVerification',
  serviceName: 'DomainVerificationWatchtower',

  async loadTargets(_sdk: SDK, _cfg: WatchtowerConfig, _ctx: RoleContext): Promise<unknown[]> {
    return [];
  },

  async checkTarget(_target: unknown): Promise<unknown> {
    return { ok: false, error: 'not_implemented' };
  },

  toFeedbackIntents(): WatchtowerFeedbackIntent[] {
    return [];
  },
};


