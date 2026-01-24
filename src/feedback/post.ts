import type { SDK } from 'agent0-sdk';

export interface PostFeedbackInput {
  agentId: string;
  /**
   * ERC-8004 (Jan 2026) on-chain fields.
   * SDK will encode (value,valueDecimals) internally.
   */
  value: number | string;
  tag1?: string;
  tag2?: string;
  endpoint?: string;
}

/**
 * Submit feedback on-chain using the Agent0 SDK.
 * Returns txHash when available (newer SDKs include it on the returned Feedback object).
 */
export async function postFeedback(sdk: SDK, input: PostFeedbackInput): Promise<{ txHash?: string }> {
  const feedback = await sdk.giveFeedback(input.agentId, input.value, input.tag1, input.tag2, input.endpoint);
  const txHash = (feedback as any)?.txHash;
  return { txHash: typeof txHash === 'string' && txHash.length > 0 ? txHash : undefined };
}


