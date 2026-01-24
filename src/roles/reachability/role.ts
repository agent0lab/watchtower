import type { SDK } from 'agent0-sdk';
import type { WatchtowerConfig } from '../../runtime/config.js';
import type { RoleContext, RolePlugin, WatchtowerFeedbackIntent } from '../types.js';
import { loadAgentEndpointsFromSubgraph } from '../../subgraph/agents.js';
import { checkReachable } from '../../checks/reachability.js';

export type ReachabilityTarget = {
  agentId: string;
  endpointType: 'mcp' | 'a2a' | 'web';
  url: string;
  hostname: string;
};

export type ReachabilityCheckResult =
  | { ok: true; normalizedUrl: string; status?: number }
  | { ok: false; error: string };

function normalizeUrl(raw: string): string {
  const s = raw.trim();
  if (!s) throw new Error('Empty endpoint URL');
  if (s.startsWith('http://') || s.startsWith('https://')) return s;
  return `https://${s}`;
}

const TAG1_REACHABLE = 'reachable';

export const reachabilityRole: RolePlugin<ReachabilityTarget, ReachabilityCheckResult> = {
  roleId: 'reachability',
  serviceName: 'ReachabilityWatchtower',

  async loadTargets(sdk: SDK, cfg: WatchtowerConfig, ctx: RoleContext): Promise<ReachabilityTarget[]> {
    // Optional STAR gating remains a controller concern today, so we keep it in the role:
    // when enabled, we pass allowlist into the subgraph fetch.
    let allowlist: Set<string> | undefined;
    if (cfg.starModeEnabled) {
      if (!cfg.starReviewerAddress) throw new Error('STAR mode enabled but no STAR_REVIEWER_ADDRESS configured');
      const { loadStarAllowlist } = await import('../../subgraph/agents.js');
      allowlist = await loadStarAllowlist(sdk, cfg.starReviewerAddress);
    }

    const agents = await loadAgentEndpointsFromSubgraph(sdk, { allowlist });
    const targets: ReachabilityTarget[] = [];
    for (const agent of agents) {
      for (const ep of agent.endpoints) {
        targets.push({
          agentId: agent.agentId,
          endpointType: ep.type,
          url: ep.url,
          hostname: ep.hostname,
        });
      }
    }
    return targets;
  },

  async checkTarget(target: ReachabilityTarget, cfg: WatchtowerConfig): Promise<ReachabilityCheckResult> {
    const normalizedUrl = normalizeUrl(target.url);
    const reachable = await checkReachable(normalizedUrl, {
      timeoutMs: cfg.requestTimeoutMs,
      retries: cfg.probeRetries,
    });
    if (!reachable.ok) return { ok: false, error: reachable.error };
    return { ok: true, normalizedUrl, status: reachable.status };
  },

  toFeedbackIntents(target: ReachabilityTarget, check: ReachabilityCheckResult): WatchtowerFeedbackIntent[] {
    if (!check.ok) return [];

    // Reachability semantics (per request): boolean-ish, value=1, valueDecimals=0.
    // SDK encodes value/valueDecimals internally; we pass value=1.
    return [
      {
        agentId: target.agentId,
        value: 1,
        tag1: TAG1_REACHABLE,
        tag2: target.endpointType,
        endpoint: check.normalizedUrl,
        idempotency: {
          targetType: target.endpointType,
          targetKey: target.hostname,
        },
      },
    ];
  },
};


