// DynamoDB when TABLE_NAME is set (Lambda), in-memory otherwise (local dev).
const memory = new Map();
let ddb = null;

async function client() {
  if (!ddb) {
    const { DynamoDBClient } = await import("@aws-sdk/client-dynamodb");
    const { DynamoDBDocumentClient } = await import("@aws-sdk/lib-dynamodb");
    ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
  }
  return ddb;
}

export async function saveJob(job) {
  if (!process.env.TABLE_NAME) { memory.set(job.id, job); return job; }
  const { PutCommand } = await import("@aws-sdk/lib-dynamodb");
  await (await client()).send(new PutCommand({ TableName: process.env.TABLE_NAME, Item: job }));
  return job;
}

export async function getJob(id) {
  if (!process.env.TABLE_NAME) return memory.get(id) || null;
  const { GetCommand } = await import("@aws-sdk/lib-dynamodb");
  const r = await (await client()).send(
    new GetCommand({ TableName: process.env.TABLE_NAME, Key: { id } }));
  return r.Item || null;
}
