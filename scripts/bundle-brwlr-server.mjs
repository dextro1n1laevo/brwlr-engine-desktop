import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const rootDir = process.cwd();
const outputDir = path.join(rootDir, "src-tauri", "resources", "brwlr-server");
const sourceDir = process.env.BRWLR_OUTPUT_DIR
  ? path.resolve(process.env.BRWLR_OUTPUT_DIR)
  : path.join(rootDir, "brwlr-source", ".output");

function ensureCleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function writePlaceholderServer(targetDir) {
  const serverDir = path.join(targetDir, "server");
  fs.mkdirSync(serverDir, { recursive: true });
  const stub = `import http from "node:http";

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";

const html = \`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Brwlr-Engine Desktop</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        background: #09090b;
        color: #f4f4f5;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .box {
        max-width: 560px;
        padding: 2rem 2.25rem;
        border-radius: 14px;
        background: #18181b;
        border: 1px solid #27272a;
        line-height: 1.6;
      }
      h1 { margin-top: 0; color: #f97316; font-size: 1.4rem; }
      code {
        background: #27272a;
        padding: 0.15rem 0.4rem;
        border-radius: 4px;
        font-size: 0.9em;
      }
    </style>
  </head>
  <body>
    <div class="box">
      <h1>Brwlr-Engine Desktop Shell Ready</h1>
      <p>The local Tauri v2 Node server launcher is running on <code>http://\${host}:\${port}</code>.</p>
      <p>This build was packaged in standalone shell mode. To embed the full private <strong>Brwlr-Engine</strong> Nitro build, add a read-only GitHub token secret named <code>BRWLR_SOURCE_TOKEN</code> to the repository and re-run the desktop release workflow.</p>
    </div>
  </body>
</html>\`;

const server = http.createServer((_req, res) => {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
});

server.listen(port, host, () => {
  console.log(\`[brwlr-desktop] server listening on http://\${host}:\${port}\`);
});
`;
  fs.writeFileSync(path.join(serverDir, "index.mjs"), stub, "utf8");
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateDefaultIcon(iconPath) {
  fs.mkdirSync(path.dirname(iconPath), { recursive: true });
  const size = 512;
  const raw = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const dx = x - size / 2;
      const dy = y - size / 2;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const inRing = dist < 190 && dist > 125;
      const inCore = dist < 72;
      if (inRing || inCore) {
        raw[idx] = 249;
        raw[idx + 1] = 115;
        raw[idx + 2] = 22;
        raw[idx + 3] = 255;
      } else {
        raw[idx] = 15;
        raw[idx + 1] = 15;
        raw[idx + 2] = 20;
        raw[idx + 3] = 255;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  fs.writeFileSync(iconPath, png);
}

ensureCleanDir(outputDir);

if (fs.existsSync(path.join(sourceDir, "server", "index.mjs"))) {
  console.log(`[bundle-brwlr-server] Copying Nitro .output from ${sourceDir}`);
  fs.cpSync(sourceDir, outputDir, { recursive: true });
} else {
  console.log("[bundle-brwlr-server] No built Nitro .output found; writing standalone launcher stub.");
  writePlaceholderServer(outputDir);
}

const iconFile = path.join(rootDir, "assets", "icon.png");
if (!fs.existsSync(iconFile)) {
  generateDefaultIcon(iconFile);
  console.log(`[bundle-brwlr-server] Generated default app icon at ${iconFile}`);
}
