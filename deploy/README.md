## Deploying the Reachability Watchtower on AWS

This folder contains a minimal CloudFormation template and guidance for deploying the watchtower as **AWS Lambda + EventBridge schedule**.

### What you deploy

- Lambda (Node.js 20.x) triggered weekly by EventBridge
- DynamoDB table for idempotency
- IAM role allowing:
  - `dynamodb:GetItem`, `dynamodb:PutItem`
  - `secretsmanager:GetSecretValue`
- (Observability/alarms are defined separately; see repo `watchtower/deploy/alarms.yaml` once created.)

### Build the Lambda bundle

From `watchtower/`:

```bash
npm install
npm run build
```

This produces:

- `dist/lambda/handler.js` (Lambda handler entrypoint)

### Package the bundle

Zip the `dist/` folder so the Lambda handler path is preserved:

```bash
cd watchtower
zip -r watchtower-dist.zip dist
```

### Deploy the infrastructure

You can deploy the CloudFormation stack with the AWS CLI (example):

```bash
aws cloudformation deploy \
  --stack-name agent0-reachability-watchtower \
  --template-file watchtower/deploy/template.yaml \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides \
    WatchtowerPrivateKeySecretId=YOUR_SECRET_ID \
    Chains="11155111" \
    RpcUrl11155111="https://..." \
    StarModeEnabled="false"
```

### Upload Lambda code

The template currently includes an inline placeholder. After creating the stack, upload your zip bundle:

```bash
aws lambda update-function-code \
  --function-name agent0-reachability-watchtower \
  --zip-file fileb://watchtower/watchtower-dist.zip
```

If you prefer a single-step deploy, replace the Lambda `Code` block with an S3-based artifact and use CI to upload before stack deploy.


