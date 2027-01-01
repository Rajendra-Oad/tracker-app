import compression from "compression";
import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, "dist");
const publicDir = path.join(__dirname, "public");
const port = Number(process.env.PORT) || 3000;

const app = express();

app.disable("x-powered-by");
app.use(compression());
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:"],
        fontSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        workerSrc: ["'self'", "blob:"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  }),
);

function setCacheHeaders(res, filePath) {
  const normalized = filePath.replace(/\\/g, "/");
  if (
    normalized.endsWith("/index.html") ||
    normalized.endsWith("/sw.js") ||
    /\/workbox-[^/]+\.js$/.test(normalized) ||
    normalized.endsWith("/registerSW.js") ||
    normalized.endsWith("/manifest.json") ||
    normalized.endsWith("/manifest-light.webmanifest")
  ) {
    res.setHeader("Cache-Control", "no-cache");
    return;
  }
  if (normalized.includes("/assets/")) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  }
}

app.use(express.static(distDir, { index: false, setHeaders: setCacheHeaders }));
app.use(express.static(publicDir, { index: false, setHeaders: setCacheHeaders }));

// Return 404 for unknown paths that look like file requests instead of falling back to index.html.
app.use((req, res, next) => {
  if (path.extname(req.path)) {
    res.status(404).type("text/plain").send("Not found");
    return;
  }
  next();
});

app.get("/{*splat}", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(path.join(distDir, "index.html"));
});

app.listen(port, () => {
  console.log(`HTF server listening on port ${port}`);
});
