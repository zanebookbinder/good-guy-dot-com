import { slugify } from "./profile.mjs";

// One JSON file per person in S3: profiles/<slug>.json
//   { person, profile, categories: { fans: {score, summary, sources, evaluatedAt}, ... } }
// A category result is reused while fresh, so repeat searches (even with
// different category picks) only research what's missing or stale. Over
// time the file fills in and searches get free. Locally: in-memory.
export const FRESH_MS = 30 * 24 * 3600 * 1000; // re-research after 30 days
const memory = new Map();
let s3 = null;

async function client() {
  if (!s3) {
    const { S3Client } = await import("@aws-sdk/client-s3");
    s3 = new S3Client({});
  }
  return s3;
}
const key = (person) => `profiles/${slugify(person)}.json`;

export async function loadPerson(person) {
  if (!process.env.CACHE_BUCKET) return memory.get(slugify(person)) || null;
  try {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const r = await (await client()).send(
      new GetObjectCommand({ Bucket: process.env.CACHE_BUCKET, Key: key(person) }));
    return JSON.parse(await r.Body.transformToString());
  } catch (e) {
    if (e.name === "NoSuchKey") return null;
    throw e;
  }
}

export async function savePerson(record) {
  record.updatedAt = new Date().toISOString();
  if (!process.env.CACHE_BUCKET) { memory.set(slugify(record.person), record); return record; }
  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  await (await client()).send(new PutObjectCommand({
    Bucket: process.env.CACHE_BUCKET, Key: key(record.person),
    Body: JSON.stringify(record, null, 2), ContentType: "application/json",
  }));
  return record;
}

export const isFresh = (entry) =>
  entry && Date.now() - new Date(entry.evaluatedAt).getTime() < FRESH_MS;
