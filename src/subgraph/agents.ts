import type { SDK } from 'agent0-sdk';

export interface AgentEndpoints {
  /**
   * Agent ID format: "chainId:agentId"
   */
  agentId: string;
  endpoints: Array<{
    type: 'mcp' | 'a2a' | 'web';
    url: string;
    hostname: string;
  }>;
}

function hostnameForUrl(raw: string): string {
  const s = raw.trim();
  const normalized = s.startsWith('http://') || s.startsWith('https://') ? s : `https://${s}`;
  const u = new URL(normalized);
  return u.hostname.toLowerCase();
}

/**
 * Query agents with their A2A/MCP endpoint URLs directly from the subgraph.
 *
 * We do this via `sdk.subgraphClient.query()` (not `searchAgents()`), because
 * AgentSummary does not expose endpoint URLs.
 */
export async function loadAgentEndpointsFromSubgraph(
  sdk: SDK,
  opts?: { allowlist?: Set<string> }
): Promise<AgentEndpoints[]> {
  const subgraph = sdk.getSubgraphClient();
  if (!subgraph) {
    throw new Error('SDK has no subgraph client configured; ensure chainId is supported by DEFAULT_SUBGRAPH_URLS');
  }

  const pageSize = 250;
  let skip = 0;
  const out: AgentEndpoints[] = [];

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const query = `
      query GetAgentsWithEndpoints($first: Int!, $skip: Int!) {
        agents(
          where: { registrationFile_not: null }
          first: $first
          skip: $skip
          orderBy: createdAt
          orderDirection: asc
        ) {
          id
          registrationFile {
            mcpEndpoint
            a2aEndpoint
            webEndpoint
          }
        }
      }
    `;

    const data = await subgraph.query<{
      agents: Array<{
        id: string;
        registrationFile?: {
          mcpEndpoint?: string | null;
          a2aEndpoint?: string | null;
          webEndpoint?: string | null;
        } | null;
      }>;
    }>(query, { first: pageSize, skip });

    const agents = data.agents ?? [];
    if (agents.length === 0) break;

    for (const a of agents) {
      if (opts?.allowlist && !opts.allowlist.has(a.id)) continue;

      const endpoints: AgentEndpoints['endpoints'] = [];
      const mcp = a.registrationFile?.mcpEndpoint?.trim();
      const a2a = a.registrationFile?.a2aEndpoint?.trim();
      const web = a.registrationFile?.webEndpoint?.trim();

      if (mcp) endpoints.push({ type: 'mcp', url: mcp, hostname: hostnameForUrl(mcp) });
      if (a2a) endpoints.push({ type: 'a2a', url: a2a, hostname: hostnameForUrl(a2a) });
      if (web) endpoints.push({ type: 'web', url: web, hostname: hostnameForUrl(web) });

      if (endpoints.length > 0) out.push({ agentId: a.id, endpoints });
    }

    skip += agents.length;
  }

  return out;
}

/**
 * STAR-gated mode: build an allowlist of agent IDs that have received
 * tag1="STAR" from a specific reviewer address.
 *
 * IMPORTANT: we use a direct GraphQL query to match tag1 exactly, because
 * SubgraphClient.searchFeedback() matches tags across tag1 OR tag2.
 */
export async function loadStarAllowlist(sdk: SDK, starReviewerAddress: string): Promise<Set<string>> {
  const subgraph = sdk.getSubgraphClient();
  if (!subgraph) {
    throw new Error('SDK has no subgraph client configured; ensure chainId is supported by DEFAULT_SUBGRAPH_URLS');
  }

  const reviewer = starReviewerAddress.toLowerCase();
  const pageSize = 1000;
  let skip = 0;
  const allow = new Set<string>();

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const query = `
      query StarFeedback($first: Int!, $skip: Int!, $reviewer: Bytes!) {
        feedbacks(
          where: { tag1: "STAR", clientAddress: $reviewer, isRevoked: false }
          first: $first
          skip: $skip
          orderBy: createdAt
          orderDirection: desc
        ) {
          agent { id }
        }
      }
    `;

    const data = await subgraph.query<{
      feedbacks: Array<{ agent?: { id?: string | null } | null }>;
    }>(query, { first: pageSize, skip, reviewer });

    const feedbacks = data.feedbacks ?? [];
    if (feedbacks.length === 0) break;

    for (const fb of feedbacks) {
      const id = fb.agent?.id;
      if (id) allow.add(id);
    }

    skip += feedbacks.length;
  }

  return allow;
}


