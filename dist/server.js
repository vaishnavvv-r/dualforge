// src/server.ts
import "dotenv/config";
import { createServer } from "http";
var port = Number(process.env.PORT ?? 3e3);
var server = createServer((request, response) => {
  response.setHeader("Access-Control-Allow-Origin", process.env.FRONTEND_URL ?? "http://localhost:5173");
  response.setHeader("Access-Control-Allow-Headers", "content-type, authorization");
  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok", service: "dualforge-api" }));
    return;
  }
  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: "Not found" }));
});
server.listen(port, "0.0.0.0");
var shutdown = () => server.close(() => process.exit(0));
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
