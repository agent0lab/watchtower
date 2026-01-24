import type { SDK } from 'agent0-sdk';
import type { WatchtowerConfig } from '../runtime/config.js';

export type WatchtowerFeedbackIntent = {
  agentId: string;
  value: number | string;
  tag1?: string;
  tag2?: string;
  /**
   * ERC-8004 on-chain `endpoint` field (Jan 2026). For Reachability we store the full normalized URL.
   */
  endpoint?: string;
  /**
   * Used for DynamoDB idempotency keying (must be stable across runs).
   */
  idempotency: {
    targetType: string;
    targetKey: string;
  };
};

export type RoleContext = {
  chainId: number;
};

export interface RolePlugin<TTarget = unknown, TCheckResult = unknown> {
  roleId: string;
  serviceName: string;

  loadTargets(sdk: SDK, cfg: WatchtowerConfig, ctx: RoleContext): Promise<TTarget[]>;
  checkTarget(target: TTarget, cfg: WatchtowerConfig, ctx: RoleContext): Promise<TCheckResult>;
  toFeedbackIntents(target: TTarget, check: TCheckResult, ctx: RoleContext): WatchtowerFeedbackIntent[];
}


