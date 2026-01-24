export type Task<T> = () => Promise<T>;

/**
 * Minimal in-process concurrency limiter.
 *
 * Usage:
 *   const limit = createLimiter(10)
 *   await Promise.all(items.map(item => limit(() => work(item))))
 */
export function createLimiter(maxConcurrency: number) {
  const max = Math.max(1, Math.floor(maxConcurrency || 1));
  let active = 0;
  const queue: Array<{
    run: () => void;
  }> = [];

  const dequeue = () => {
    if (active >= max) return;
    const next = queue.shift();
    if (!next) return;
    next.run();
  };

  return async function limit<T>(task: Task<T>): Promise<T> {
    return await new Promise<T>((resolve, reject) => {
      const run = () => {
        active += 1;
        task()
          .then(resolve, reject)
          .finally(() => {
            active -= 1;
            dequeue();
          });
      };

      if (active < max) {
        run();
      } else {
        queue.push({ run });
      }
    });
  };
}



