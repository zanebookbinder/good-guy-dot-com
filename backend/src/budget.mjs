// Hard cap: $5/day of estimated API spend across ALL users. We reserve an
// estimate before researching and refuse new work once the day is spent.
// Estimates are deliberately padded; tune via env.
export const DAILY_BUDGET_USD = Number(process.env.DAILY_BUDGET_USD || 5);
export const COST_PER_CATEGORY_USD = Number(process.env.COST_PER_CATEGORY_USD || 0.05);
const memory = new Map(); // local dev only
let ddb = null;

const today = () => new Date().toISOString().slice(0, 10);

async function client() {
  if (!ddb) {
    const { DynamoDBClient } = await import("@aws-sdk/client-dynamodb");
    const { DynamoDBDocumentClient } = await import("@aws-sdk/lib-dynamodb");
    ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
  }
  return ddb;
}

// Atomically add `usd` to today's spend if it stays under the cap.
// Returns true if reserved, false if the day's budget is gone.
export async function reserveBudget(usd) {
  if (usd <= 0) return true; // fully cached: free
  if (!process.env.TABLE_NAME) {
    const spent = memory.get(today()) || 0;
    if (spent + usd > DAILY_BUDGET_USD) return false;
    memory.set(today(), spent + usd);
    return true;
  }
  const { UpdateCommand } = await import("@aws-sdk/lib-dynamodb");
  try {
    await (await client()).send(new UpdateCommand({
      TableName: process.env.TABLE_NAME,
      Key: { id: `budget#${today()}` },
      UpdateExpression: "ADD spentUsd :amt SET #ttl = :ttl", // ttl is a DynamoDB reserved word
      ExpressionAttributeNames: { "#ttl": "ttl" },
      ConditionExpression: "attribute_not_exists(spentUsd) OR spentUsd <= :max",
      ExpressionAttributeValues: {
        ":amt": usd,
        ":max": DAILY_BUDGET_USD - usd,
        ":ttl": Math.floor(Date.now() / 1000) + 3 * 24 * 3600,
      },
    }));
    return true;
  } catch (e) {
    if (e.name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}

// Count something per day and report whether we're still under `max` (e.g. emails sent).
const counters = new Map();
export async function underDailyLimit(name, max) {
  if (!process.env.TABLE_NAME) {
    const k = `${name}#${today()}`, n = (counters.get(k) || 0) + 1;
    counters.set(k, n); return n <= max;
  }
  const { UpdateCommand } = await import("@aws-sdk/lib-dynamodb");
  try {
    await (await client()).send(new UpdateCommand({
      TableName: process.env.TABLE_NAME, Key: { id: `counter#${name}#${today()}` },
      UpdateExpression: "ADD cnt :one SET #ttl = :ttl",
      ConditionExpression: "attribute_not_exists(cnt) OR cnt < :max",
      ExpressionAttributeNames: { "#ttl": "ttl" },
      ExpressionAttributeValues: { ":one": 1, ":max": max, ":ttl": Math.floor(Date.now() / 1000) + 3 * 24 * 3600 },
    }));
    return true;
  } catch (e) {
    if (e.name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}
