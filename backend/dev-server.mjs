// Local API server: wraps the Lambda handler so dev needs no AWS.
import { createServer } from "node:http";
import { api } from "./src/handler.mjs";

const port = process.env.PORT || 8787;
createServer(async (req, res) => {
  if (req.method === "OPTIONS") { // CORS preflight (browser sends it for JSON POSTs)
    res.writeHead(204, {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type",
    });
    return res.end();
  }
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
