import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';

export interface IdempotencyKey {
  roleId: string;
  chainId: number;
  agentId: string;
  targetType: string;
  targetKey: string;
}

export interface RecordSuccessInput extends IdempotencyKey {
  txHash: string;
}

export class IdempotencyStore {
  constructor(
    private ddb: DynamoDBDocumentClient,
    private tableName: string,
    private windowDays: number
  ) {}

  private key(input: IdempotencyKey): string {
    return `${input.roleId}:${input.chainId}:${input.agentId}:${input.targetType}:${input.targetKey}`;
  }

  async shouldPost(input: IdempotencyKey): Promise<boolean> {
    const pk = this.key(input);
    const res = await this.ddb.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { pk },
        ConsistentRead: false,
      })
    );

    const item = res.Item as { lastSuccessAt?: number } | undefined;
    if (!item?.lastSuccessAt) return true;

    const windowMs = Math.max(1, this.windowDays) * 24 * 60 * 60 * 1000;
    const ageMs = Date.now() - item.lastSuccessAt;
    return ageMs >= windowMs;
  }

  async recordSuccess(input: RecordSuccessInput): Promise<void> {
    const pk = this.key(input);
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          pk,
          roleId: input.roleId,
          chainId: input.chainId,
          agentId: input.agentId,
          targetType: input.targetType,
          targetKey: input.targetKey,
          lastSuccessAt: Date.now(),
          lastTxHash: input.txHash,
        },
      })
    );
  }
}



