#!/usr/bin/env node
/* Zero-dependency static file server for this site.
   Usage: node serve.js  (or: npm start)
   Port: $PORT if set, else 8613; falls forward if the port is taken. */

const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = path.normalize(path.join(ROOT, urlPath === "/" ? "index.html" : urlPath));

  // never serve anything outside the site directory
  if (!file.startsWith(ROOT + path.sep) && file !== path.join(ROOT, "index.html")) {
    res.writeHead(403).end("Forbidden");
    return;
  }

  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    res.end(data);
  });
});

let port = Number(process.env.PORT) || 8613;
server.on("error", (err) => {
  if (err.code === "EADDRINUSE" && !process.env.PORT) {
    port += 1;
    server.listen(port);
  } else {
    console.error(err.message);
    process.exit(1);
  }
});
server.listen(port, () => {
  console.log(`Claude meets Pareto → http://localhost:${server.address().port}`);
  console.log("Press Ctrl-C to stop.");
});
