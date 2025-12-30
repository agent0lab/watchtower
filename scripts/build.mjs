import esbuild from 'esbuild';

/**
 * Bundles the watchtower for Node.js / AWS Lambda.
 *
 * Notes:
 * - `agent0-sdk` is a local workspace dependency (file:../agent0-ts).
 * - We bundle everything into `dist/index.js` for easier Lambda deployment.
 */

await esbuild.build({
  entryPoints: {
    index: 'src/index.ts',
    'lambda/handler': 'src/lambda/handler.ts',
  },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  sourcemap: true,
  logLevel: 'info',
  external: [
    // Keep AWS SDK external in Lambda runtime? We ship v3 deps, so do NOT externalize.
  ],
});


