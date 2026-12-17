// Local API server: wraps the Lambda handler so dev needs no AWS.
import { createServer } from "node:http";
import { api } from "./src/handler.mjs";

const port = process.env.PORT || 8787;
createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const result = await api({
    rawPath: new URL(req.url, "http://x").pathname,
    requestContext: { http: { method: req.method } },
    body: Buffer.concat(chunks).toString() || undefined,
  });
  res.writeHead(result.statusCode, result.headers);
  res.end(result.body);
}).listen(port, () => console.log(`good-guy API on http://localhost:${port}`));
