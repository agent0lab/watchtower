export type EndpointType = 'mcp' | 'a2a' | 'web';

export interface WatchtowerConfig {
  chains: number[];
  rpcUrlByChainId: Record<number, string>;
  /**
   * ARN or name of SecretsManager secret containing the watchtower EOA private key.
   * Supported secret formats:
   * - plaintext: "0xabc..." or "abc..."
   * - JSON: { "privateKey": "0xabc..." }
   */
  privateKeySecretId: string;
  /**
   * DynamoDB table name for idempotency.
   */
  ddbTableName: string;
  /**
   * If true, only scan agents that have received `tag1=STAR` feedback
   * from `starReviewerAddress` on the same chain.
   */
  starModeEnabled: boolean;
  starReviewerAddress?: string;
  /**
   * How many days to suppress repeat postings for the same (chain,agent,endpointType,hostname).
   */
  idempotencyWindowDays: number;
  /**
   * Max in-process concurrency for endpoint checks (and postings). Keep conservative for Lambda.
   */
  maxConcurrency: number;
  /**
   * HTTP request timeout (ms) per endpoint probe.
   */
  requestTimeoutMs: number;
  /**
   * Retry count for reachability probe before declaring unreachable.
   */
  probeRetries: number;
}

function parseBool(v: string | undefined): boolean {
  if (!v) return false;
  return ['1', 'true', 'yes', 'y', 'on'].includes(v.toLowerCase());
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

function parseChains(v: string): number[] {
  const parts = v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const chains = parts.map((p) => Number(p));
  if (chains.some((c) => !Number.isFinite(c) || c <= 0)) {
    throw new Error(`Invalid CHAINS value: ${v}`);
  }
  return chains;
}

export function loadConfigFromEnv(): WatchtowerConfig {
  const chains = parseChains(requireEnv('CHAINS'));

  const rpcUrlByChainId: Record<number, string> = {};
  for (const chainId of chains) {
    const key = `RPC_URL_${chainId}`;
    rpcUrlByChainId[chainId] = requireEnv(key);
  }

  const starModeEnabled = parseBool(process.env.STAR_MODE_ENABLED);
  const starReviewerAddress = process.env.STAR_REVIEWER_ADDRESS;
  if (starModeEnabled && !starReviewerAddress) {
    throw new Error('STAR_MODE_ENABLED=true requires STAR_REVIEWER_ADDRESS');
  }

  const idempotencyWindowDays = Number(process.env.IDEMPOTENCY_WINDOW_DAYS ?? '7');
  const maxConcurrency = Number(process.env.MAX_CONCURRENCY ?? '10');
  const requestTimeoutMs = Number(process.env.REQUEST_TIMEOUT_MS ?? '8000');
  const probeRetries = Number(process.env.PROBE_RETRIES ?? '1');

  return {
    chains,
    rpcUrlByChainId,
    privateKeySecretId: requireEnv('WATCHTOWER_PRIVATE_KEY_SECRET_ID'),
    ddbTableName: requireEnv('DDB_TABLE_NAME'),
    starModeEnabled,
    starReviewerAddress,
    idempotencyWindowDays: Number.isFinite(idempotencyWindowDays) ? idempotencyWindowDays : 7,
    maxConcurrency: Number.isFinite(maxConcurrency) ? maxConcurrency : 10,
    requestTimeoutMs: Number.isFinite(requestTimeoutMs) ? requestTimeoutMs : 8000,
    probeRetries: Number.isFinite(probeRetries) ? probeRetries : 1,
  };
}



