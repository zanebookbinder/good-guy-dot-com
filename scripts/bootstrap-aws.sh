#!/usr/bin/env bash
# One-time, idempotent AWS setup so GitHub Actions can deploy on every push.
# Safe to re-run: everything is create-if-missing / put-if-changed.
#
#   ./scripts/bootstrap-aws.sh [github-owner/repo]
#
# Requires: aws CLI logged in, gh CLI logged in (for setting repo variables).
set -euo pipefail

REPO="${1:-zanebookbinder/good-guy-dot-com}"
REGION="${AWS_REGION:-us-east-1}"
ROLE_NAME="good-guy-github-deploy"
POLICY_NAME="good-guy-deploy-policy"

ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
echo "Account $ACCOUNT_ID, repo $REPO, region $REGION"

# 1. GitHub OIDC identity provider (create if missing)
OIDC_ARN="arn:aws:iam::$ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"
if ! aws iam get-open-id-connect-provider --open-id-connect-provider-arn "$OIDC_ARN" >/dev/null 2>&1; then
  aws iam create-open-id-connect-provider \
    --url https://token.actions.githubusercontent.com \
    --client-id-list sts.amazonaws.com \
    --thumbprint-list 6938fd4d98bab03faadb39e9b4fda63b3780aea1 >/dev/null
  echo "Created GitHub OIDC provider"
else
  echo "GitHub OIDC provider exists"
fi

# 2. Deploy role, assumable only by this repo's main branch.
#    Repos may use GitHub's immutable OIDC subject (repo:owner@id/name@id), so ask GitHub
#    for the real prefix and fall back to the classic repo:owner/name.
SUB_PREFIX=$(gh api "repos/$REPO/actions/oidc/customization/sub" -q .sub_claim_prefix 2>/dev/null || true)
SUB_PREFIX="${SUB_PREFIX:-repo:$REPO}"
echo "OIDC subject prefix: $SUB_PREFIX"
TRUST=$(cat <<JSON
{"Version":"2012-10-17","Statement":[{
  "Effect":"Allow",
  "Principal":{"Federated":"$OIDC_ARN"},
  "Action":"sts:AssumeRoleWithWebIdentity",
  "Condition":{"StringEquals":{
    "token.actions.githubusercontent.com:aud":"sts.amazonaws.com",
    "token.actions.githubusercontent.com:sub":"$SUB_PREFIX:ref:refs/heads/main"}}}]}
JSON
)
if aws iam get-role --role-name "$ROLE_NAME" >/dev/null 2>&1; then
  aws iam update-assume-role-policy --role-name "$ROLE_NAME" --policy-document "$TRUST"
  echo "Updated trust policy on $ROLE_NAME"
else
  aws iam create-role --role-name "$ROLE_NAME" \
    --assume-role-policy-document "$TRUST" >/dev/null
  echo "Created role $ROLE_NAME"
fi

# 3. Permissions: SAM/CloudFormation deploys + Amplify. Broad because SAM
#    creates Lambda/API/Dynamo/S3/IAM roles; scope down if you care.
POLICY=$(cat <<'JSON'
{"Version":"2012-10-17","Statement":[{
  "Effect":"Allow",
  "Action":["cloudformation:*","lambda:*","apigateway:*","dynamodb:*",
            "s3:*","sns:*","iam:*","amplify:*","logs:*","sts:GetCallerIdentity"],
  "Resource":"*"}]}
JSON
)
aws iam put-role-policy --role-name "$ROLE_NAME" \
  --policy-name "$POLICY_NAME" --policy-document "$POLICY"
echo "Set deploy policy"

ROLE_ARN="arn:aws:iam::$ACCOUNT_ID:role/$ROLE_NAME"

# 4. Tell GitHub which role to assume
if command -v gh >/dev/null; then
  gh variable set AWS_DEPLOY_ROLE_ARN --repo "$REPO" --body "$ROLE_ARN"
  echo "Set repo variable AWS_DEPLOY_ROLE_ARN"
else
  echo "gh CLI not found. Set this repo variable yourself:"
  echo "  AWS_DEPLOY_ROLE_ARN = $ROLE_ARN"
fi

echo
echo "Done. Optional, for real research (Settings > Secrets and variables > Actions):"
echo "  variable SEARCH_PROVIDER = tavily (or brave)"
echo "  secret   SEARCH_API_KEY"
echo "  secret   ANTHROPIC_API_KEY"
echo "Push to main and the Deploy workflow does the rest."
