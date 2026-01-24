export interface MetricDefinition {
  name: string;
  unit?: string;
  value: number;
}

/**
 * Emit CloudWatch Embedded Metric Format (EMF) by logging a JSON object.
 * CloudWatch automatically extracts metrics from the log stream.
 */
export function emitEmfMetric(params: {
  namespace: string;
  dimensions: Record<string, string>;
  metrics: MetricDefinition[];
  timestampMs?: number;
}): void {
  const timestampMs = params.timestampMs ?? Date.now();
  const dims = params.dimensions;

  const metricDefs = params.metrics.map((m) => ({
    Name: m.name,
    Unit: m.unit ?? 'Count',
  }));

  const line: Record<string, unknown> = {
    ...dims,
    _aws: {
      Timestamp: timestampMs,
      CloudWatchMetrics: [
        {
          Namespace: params.namespace,
          Dimensions: [Object.keys(dims)],
          Metrics: metricDefs,
        },
      ],
    },
  };

  for (const m of params.metrics) {
    line[m.name] = m.value;
  }

  // eslint-disable-next-line no-console
  console.log(JSON.stringify(line));
}



