import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { SDK as Agent0Sdk } from 'agent0-sdk';
import { SDK } from 'agent0-sdk';
import { IdempotencyStore } from '../storage/idempotency.js';
import { createLimiter } from '../utils/limit.js';
import { logInfo, logWarn } from '../utils/logging.js';
import { emitEmfMetric } from '../utils/metrics.js';
import { postFeedback } from '../feedback/post.js';
import type { RolePlugin, RoleContext, WatchtowerFeedbackIntent } from '../roles/types.js';
import type { WatchtowerConfig } from './config.js';

export interface RunRoleInput {
  cfg: WatchtowerConfig;
  privateKey: string;
  ddb: DynamoDBDocumentClient;
  role: RolePlugin<any, any>;
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

export async function runRole(input: RunRoleInput): Promise<void> {
  const { cfg, privateKey, ddb, role } = input;

  const runStartedAt = Date.now();
  const limiter = createLimiter(cfg.maxConcurrency);
  // IMPORTANT: serialize on-chain transactions to avoid nonce races and RPC throttling.
  // We still allow concurrent HTTP reachability checks via `limiter`.
  const txLimiter = createLimiter(1);
  const idempotency = new IdempotencyStore(ddb, cfg.ddbTableName, cfg.idempotencyWindowDays);

  for (const chainId of cfg.chains) {
    const chainStartedAt = Date.now();

    let targetsLoaded = 0;
    let targetsChecked = 0;
    let intentsEmitted = 0;
    let feedbackPosted = 0;
    let feedbackSkippedIdempotency = 0;
    let feedbackFailed = 0;

    const rpcUrl = cfg.rpcUrlByChainId[chainId];
    if (!rpcUrl) throw new Error(`Missing rpcUrl for chain ${chainId}`);

    const sdk: Agent0Sdk = new SDK({
      chainId,
      rpcUrl,
      signer: privateKey,
    });

    const ctx: RoleContext = { chainId };

    const targets = await role.loadTargets(sdk, cfg, ctx);
    targetsLoaded = targets.length;
    logInfo('targets_loaded', { roleId: role.roleId, chainId, targets: targetsLoaded });

    const tasks: Array<Promise<void>> = [];

    for (const target of targets) {
      tasks.push(
        limiter(async () => {
          targetsChecked += 1;
          let check: unknown;
          try {
            check = await role.checkTarget(target, cfg, ctx);
          } catch (err) {
            logWarn('check_failed', {
              roleId: role.roleId,
              chainId,
              error: err instanceof Error ? err.message : String(err),
            });
            return;
          }

          const intents: WatchtowerFeedbackIntent[] = role.toFeedbackIntents(target, check, ctx) || [];
          intentsEmitted += intents.length;

          for (const intent of intents) {
            await txLimiter(async () => {
              const shouldPost = await idempotency.shouldPost({
                roleId: role.roleId,
                chainId,
                agentId: intent.agentId,
                targetType: intent.idempotency.targetType,
                targetKey: intent.idempotency.targetKey,
              });

              if (!shouldPost) {
                feedbackSkippedIdempotency += 1;
                logInfo('idempotency_skip', {
                  roleId: role.roleId,
                  chainId,
                  agentId: intent.agentId,
                  targetType: intent.idempotency.targetType,
                  targetKey: intent.idempotency.targetKey,
                });
                return;
              }

              try {
                const { txHash } = await postFeedback(sdk, {
                  agentId: intent.agentId,
                  value: intent.value,
                  tag1: intent.tag1,
                  tag2: intent.tag2,
                  endpoint: intent.endpoint,
                });
                await idempotency.recordSuccess({
                  roleId: role.roleId,
                  chainId,
                  agentId: intent.agentId,
                  targetType: intent.idempotency.targetType,
                  targetKey: intent.idempotency.targetKey,
                  txHash: isNonEmptyString(txHash) ? txHash : 'unknown',
                });

                feedbackPosted += 1;
                logInfo('feedback_posted', {
                  roleId: role.roleId,
                  chainId,
                  agentId: intent.agentId,
                  txHash: isNonEmptyString(txHash) ? txHash : undefined,
                  tag1: intent.tag1,
                  tag2: intent.tag2,
                  endpoint: intent.endpoint,
                  value: intent.value,
                });
              } catch (err) {
                feedbackFailed += 1;
                logWarn('feedback_failed', {
                  roleId: role.roleId,
                  chainId,
                  agentId: intent.agentId,
                  error: err instanceof Error ? err.message : String(err),
                });
              }
            });
          }
        })
      );
    }

    await Promise.all(tasks);

    emitEmfMetric({
      namespace: 'Agent0/Watchtower',
      dimensions: {
        Service: role.serviceName,
        Role: role.roleId,
        ChainId: String(chainId),
      },
      metrics: [
        { name: 'TargetsLoaded', unit: 'Count', value: targetsLoaded },
        { name: 'TargetsChecked', unit: 'Count', value: targetsChecked },
        { name: 'FeedbackIntents', unit: 'Count', value: intentsEmitted },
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
      Service: role.serviceName,
      Role: role.roleId,
      ChainId: 'all',
    },
    metrics: [{ name: 'TotalRunMs', unit: 'Milliseconds', value: Date.now() - runStartedAt }],
  });
}


