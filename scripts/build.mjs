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
    // Backwards-compatible default handler (reachability)
    'lambda/handler': 'src/lambda/handler.ts',
    // Role-specific handlers (preferred for multi-watchtower deployments)
    // NOTE: We emit these at the dist root to avoid nested-path handler resolution issues in Lambda.
    // CloudFormation Handler uses `reachability.handler` (no slash).
    reachability: 'src/lambda/reachability.ts',
    domainVerification: 'src/lambda/domainVerification.ts',
  },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node20',
  // AWS Lambda Node.js runtime loads handler modules as CommonJS by default.
  // Emit CJS bundles so `lambda/<role>.handler` resolves without requiring a package.json `"type":"module"` in the zip.
  format: 'cjs',
  sourcemap: true,
  logLevel: 'info',
  external: [
    // Keep AWS SDK external in Lambda runtime? We ship v3 deps, so do NOT externalize.
  ],
});


