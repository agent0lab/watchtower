export interface ReachabilityOptions {
  timeoutMs: number;
  retries: number;
}

export type ReachabilityResult =
  | { ok: true; status?: number }
  | { ok: false; error: string };

function normalizeUrl(raw: string): string {
  const s = raw.trim();
  if (!s) throw new Error('Empty endpoint URL');
  if (s.startsWith('http://') || s.startsWith('https://')) return s;
  // Default to https if scheme missing.
  return `https://${s}`;
}

async function probeOnce(url: string, timeoutMs: number): Promise<ReachabilityResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Prefer HEAD; some endpoints don't support it, so fall back to GET.
    const head = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
    }).catch(() => null);

    if (head) {
      // Consider 2xx/3xx/401/403 reachable (server is up, even if auth required).
      const status = head.status;
      if (status >= 200 && status < 400) return { ok: true, status };
      if (status === 401 || status === 403) return { ok: true, status };
      // Some servers return 405 for HEAD; fall through to GET.
    }

    const get = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    });

    const status = get.status;
    if (status >= 200 && status < 400) return { ok: true, status };
    if (status === 401 || status === 403) return { ok: true, status };

    return { ok: false, error: `HTTP status ${status}` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkReachable(rawUrl: string, opts: ReachabilityOptions): Promise<ReachabilityResult> {
  const url = normalizeUrl(rawUrl);
  const retries = Math.max(0, Math.floor(opts.retries || 0));
  const timeoutMs = Math.max(1000, Math.floor(opts.timeoutMs || 8000));

  let last: ReachabilityResult = { ok: false, error: 'uninitialized' };
  for (let attempt = 0; attempt <= retries; attempt++) {
    last = await probeOnce(url, timeoutMs);
    if (last.ok) return last;
    // small backoff
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
  }
  return last;
}



