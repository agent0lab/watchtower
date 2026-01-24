import { runOnce } from './runtime/run-once.js';
import { reachabilityRole } from './roles/reachability/role.js';

/**
 * Local entrypoint: `npm run build && npm run dev`
 * In AWS Lambda, we invoke `handler()` from `src/lambda/handler.ts` instead.
 */
runOnce({ role: reachabilityRole })
  .then(() => {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ level: 'info', msg: 'watchtower_run_completed' }));
    process.exit(0);
  })
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error(
      JSON.stringify({
        level: 'error',
        msg: 'watchtower_run_failed',
        error: err instanceof Error ? err.message : String(err),
      })
    );
    process.exit(1);
  });



