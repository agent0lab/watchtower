export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export function log(level: LogLevel, msg: string, fields?: Record<string, unknown>): void {
  const line = {
    level,
    msg,
    ts: new Date().toISOString(),
    ...(fields ? { fields } : {}),
  };

  // CloudWatch-friendly JSON logs
  if (level === 'error') {
    // eslint-disable-next-line no-console
    console.error(JSON.stringify(line));
  } else if (level === 'warn') {
    // eslint-disable-next-line no-console
    console.warn(JSON.stringify(line));
  } else {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(line));
  }
}

export function logInfo(msg: string, fields?: Record<string, unknown>): void {
  log('info', msg, fields);
}

export function logWarn(msg: string, fields?: Record<string, unknown>): void {
  log('warn', msg, fields);
}

export function logError(msg: string, fields?: Record<string, unknown>): void {
  log('error', msg, fields);
}



