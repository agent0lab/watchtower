import type { SDK } from 'agent0-sdk';
import type { EndpointType } from '../runtime/config.js';

export interface PostReachabilityFeedbackInput {
  agentId: string;
  endpointType: EndpointType;
  hostname: string;
}

function tag1ForType(t: EndpointType): string {
  return t === 'mcp' ? 'reachability_mcp' : 'reachability_a2a';
}

/**
 * Submit per-endpoint reachability feedback on-chain.
 *
 * Notes:
 * - We post minimal feedback (no IPFS), with tag1/tag2 and score=100.
 * - `agent0-ts` SDK expects tag strings; it will encode as bytes32 (truncating if > 32 bytes).
 */
export async function postReachabilityFeedback(sdk: SDK, input: PostReachabilityFeedbackInput): Promise<string> {
  const tag1 = tag1ForType(input.endpointType);
  const tag2 = input.hostname;
  const score = 100;

  if (typeof sdk.prepareFeedback !== 'function' || typeof sdk.giveFeedback !== 'function') {
    throw new Error('SDK missing prepareFeedback/giveFeedback');
  }

  const feedbackFile = sdk.prepareFeedback(input.agentId, score, [tag1, tag2]);

  await sdk.giveFeedback(input.agentId, feedbackFile);

  const txHash = sdk.web3Client.lastTxHash;
  if (!txHash) {
    throw new Error('Feedback submitted but SDK web3Client.lastTxHash was not set');
  }
  return txHash;
}


