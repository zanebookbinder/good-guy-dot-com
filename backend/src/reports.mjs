import { randomUUID } from "node:crypto";
import { underDailyLimit } from "./budget.mjs";

// "Report a problem": saved to DynamoDB (REPORTS_TABLE) and emailed via SNS (REPORT_TOPIC_ARN).
// Locally: kept in memory and logged.
const memory = [];
const MAX_EMAILS_PER_DAY = Number(process.env.MAX_REPORT_EMAILS_PER_DAY || 50);
const clip = (v, n) => String(v ?? "").slice(0, n);

export async function submitReport(body) {
  const text = clip(body.text, 2000).trim();
  if (!text) throw Object.assign(new Error("text is required"), { status: 400 });
  const report = {
    id: randomUUID(), createdAt: new Date().toISOString(),
    person: clip(body.person, 120), categoryId: clip(body.categoryId, 60), card: clip(body.card, 120),
    score: body.score == null ? null : Number(body.score), summary: clip(body.summary, 1200), text,
  };
  if (process.env.REPORTS_TABLE) {
    const { DynamoDBClient } = await import("@aws-sdk/client-dynamodb");
    const { DynamoDBDocumentClient, PutCommand } = await import("@aws-sdk/lib-dynamodb");
    await DynamoDBDocumentClient.from(new DynamoDBClient({}))
      .send(new PutCommand({ TableName: process.env.REPORTS_TABLE, Item: report }));
  } else { memory.push(report); console.log("[report]", report); }

  // Email (capped per day so spam can't flood the inbox; reports are still stored).
  if (process.env.REPORT_TOPIC_ARN && (await underDailyLimit("report-emails", MAX_EMAILS_PER_DAY))) {
    const { SNSClient, PublishCommand } = await import("@aws-sdk/client-sns");
    await new SNSClient({}).send(new PublishCommand({
      TopicArn: process.env.REPORT_TOPIC_ARN,
      Subject: clip(`good-guy report: ${report.person || "?"} / ${report.card || "general"}`, 100),
      Message: [
        `Person: ${report.person || "(none)"}`,
        `Card: ${report.card || "(general)"}${report.score != null ? ` (score ${report.score})` : ""}`,
        `Time: ${report.createdAt}`, "", "Report:", report.text,
        ...(report.summary ? ["", "Card summary at the time:", report.summary] : []),
        "", `Report id: ${report.id}`,
      ].join("\n"),
    }));
  }
  return report.id;
}
