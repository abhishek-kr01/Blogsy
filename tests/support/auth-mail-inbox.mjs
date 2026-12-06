import { createServer } from "node:http";
import { URL } from "node:url";

const inbox = [];
createServer(async (request, response) => {
  if (request.method === "POST" && request.url === "/api/v1/send") {
    let body = "";
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 100_000) {
        response.writeHead(413).end();
        return;
      }
    }
    try {
      const message = JSON.parse(body);
      inbox.push({
        to: message.To[0].Email,
        subject: message.Subject,
        text: message.Text,
      });
      if (inbox.length > 50) inbox.shift();
      response.writeHead(200).end("{}");
    } catch {
      response.writeHead(400).end();
    }
    return;
  }
  if (request.method === "GET" && request.url?.startsWith("/messages")) {
    const url = new URL(request.url, "http://127.0.0.1");
    response.writeHead(200, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    response.end(
      JSON.stringify(
        inbox.filter((message) => message.to === url.searchParams.get("to")),
      ),
    );
    return;
  }
  response.writeHead(404).end();
}).listen(8025, "127.0.0.1");
