import { loadConfigFromEnv } from './config.js';
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { runRole } from './engine.js';
import type { RolePlugin } from '../roles/types.js';

export async function runOnce(params: { role: RolePlugin<any, any> }): Promise<void> {
  const cfg = loadConfigFromEnv();

  const secrets = new SecretsManagerClient({});
  const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

  const secret = await secrets.send(new GetSecretValueCommand({ SecretId: cfg.privateKeySecretId }));
  const secretString = secret.SecretString;
  if (!secretString) throw new Error('SecretsManager secret has no SecretString');

  let privateKey: string;
  if (secretString.trim().startsWith('{')) {
    const parsed = JSON.parse(secretString) as { privateKey?: string };
    if (!parsed.privateKey) throw new Error('SecretsManager JSON secret missing "privateKey"');
    privateKey = parsed.privateKey;
  } else {
    privateKey = secretString.trim();
  }

  await runRole({
    cfg,
    privateKey,
    ddb,
    role: params.role,
  });
}



