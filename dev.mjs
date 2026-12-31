import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const distFile = path.resolve("dist/index.html");
const startPort = Number(process.env.PORT) || 4173;

function listen(port) {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    fs.createReadStream(distFile).pipe(res);
  });
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE" && port < startPort + 10) {
      listen(port + 1);
    } else {
      console.error(err.message);
      process.exit(1);
    }
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`Our little island is running at http://localhost:${port}`);
  });
}

listen(startPort);
