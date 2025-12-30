import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { SDK } from 'agent0-sdk';
import { loadAgentEndpointsFromSubgraph, loadStarAllowlist } from '../subgraph/agents.js';
import { checkReachable } from '../checks/reachability.js';
import { IdempotencyStore } from '../storage/idempotency.js';
import { postReachabilityFeedback } from '../feedback/post.js';
import { createLimiter } from '../utils/limit.js';
import { logInfo, logWarn } from '../utils/logging.js';
import { emitEmfMetric } from '../utils/metrics.js';
import type { EndpointType, WatchtowerConfig } from './config.js';

export interface RunWatchtowerInput {
  cfg: WatchtowerConfig;
  privateKey: string;
  ddb: DynamoDBDocumentClient;
}

export async function runWatchtower(input: RunWatchtowerInput): Promise<void> {
  const { cfg, privateKey, ddb } = input;

  const runStartedAt = Date.now();
  const limiter = createLimiter(cfg.maxConcurrency);
  const idempotency = new IdempotencyStore(ddb, cfg.ddbTableName, cfg.idempotencyWindowDays);

  for (const chainId of cfg.chains) {
    const chainStartedAt = Date.now();
    let endpointsChecked = 0;
    let endpointsReachable = 0;
    let feedbackPosted = 0;
    let feedbackSkippedIdempotency = 0;
    let feedbackFailed = 0;
    let endpointsUnreachable = 0;

    const rpcUrl = cfg.rpcUrlByChainId[chainId];
    if (!rpcUrl) throw new Error(`Missing rpcUrl for chain ${chainId}`);

    const sdk = new SDK({
      chainId,
      rpcUrl,
      signer: privateKey,
    });

    let allowlist: Set<string> | undefined;
    if (cfg.starModeEnabled) {
      if (!cfg.starReviewerAddress) {
        throw new Error('STAR mode enabled but no starReviewerAddress configured');
      }
      allowlist = await loadStarAllowlist(sdk, cfg.starReviewerAddress);
      logInfo('star_allowlist_loaded', { chainId, allowlistSize: allowlist.size });
    }

    const agents = await loadAgentEndpointsFromSubgraph(sdk, { allowlist });
    logInfo('agents_loaded', { chainId, agents: agents.length });

    const tasks: Array<Promise<void>> = [];

    for (const agent of agents) {
      for (const endpoint of agent.endpoints) {
        const endpointType: EndpointType = endpoint.type;
        const hostname = endpoint.hostname;

        tasks.push(
          limiter(async () => {
            endpointsChecked += 1;
            const reachable = await checkReachable(endpoint.url, {
              timeoutMs: cfg.requestTimeoutMs,
              retries: cfg.probeRetries,
            });

            if (!reachable.ok) {
              endpointsUnreachable += 1;
              logWarn('endpoint_unreachable', {
                chainId,
                agentId: agent.agentId,
                endpointType,
                hostname,
                error: reachable.error,
              });
              return;
            }

            endpointsReachable += 1;
            const shouldPost = await idempotency.shouldPost({
              chainId,
              agentId: agent.agentId,
              endpointType,
              hostname,
            });

            if (!shouldPost) {
              feedbackSkippedIdempotency += 1;
              logInfo('idempotency_skip', { chainId, agentId: agent.agentId, endpointType, hostname });
              return;
            }

            try {
              const txHash = await postReachabilityFeedback(sdk, {
                agentId: agent.agentId,
                endpointType,
                hostname,
              });

              await idempotency.recordSuccess({
                chainId,
                agentId: agent.agentId,
                endpointType,
                hostname,
                txHash,
              });

              feedbackPosted += 1;
              logInfo('feedback_posted', {
                chainId,
                agentId: agent.agentId,
                endpointType,
                hostname,
                txHash,
              });
            } catch (err) {
              feedbackFailed += 1;
              logWarn('feedback_failed', {
                chainId,
                agentId: agent.agentId,
                endpointType,
                hostname,
                error: err instanceof Error ? err.message : String(err),
              });
            }
          })
        );
      }
    }

    // Ensure we await all tasks for this chain before moving on.
    await Promise.all(tasks);

    emitEmfMetric({
      namespace: 'Agent0/Watchtower',
      dimensions: {
        Service: 'ReachabilityWatchtower',
        ChainId: String(chainId),
      },
      metrics: [
        { name: 'EndpointsChecked', unit: 'Count', value: endpointsChecked },
        { name: 'EndpointsReachable', unit: 'Count', value: endpointsReachable },
        { name: 'EndpointsUnreachable', unit: 'Count', value: endpointsUnreachable },
        { name: 'FeedbackPosted', unit: 'Count', value: feedbackPosted },
        { name: 'FeedbackFailed', unit: 'Count', value: feedbackFailed },
        { name: 'FeedbackSkippedIdempotency', unit: 'Count', value: feedbackSkippedIdempotency },
        { name: 'ChainRunMs', unit: 'Milliseconds', value: Date.now() - chainStartedAt },
      ],
    });
  }

  emitEmfMetric({
    namespace: 'Agent0/Watchtower',
    dimensions: {
      Service: 'ReachabilityWatchtower',
      ChainId: 'all',
    },
    metrics: [{ name: 'TotalRunMs', unit: 'Milliseconds', value: Date.now() - runStartedAt }],
  });
}


