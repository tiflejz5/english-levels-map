/*
 * serwer-testowy.js — wspólne części narzędzi przeglądarkowych (tools/wydajnosc.js, tools/e2e-offline.js):
 * znalezienie Chromium / Chrome / Edge, pakiet playwright-core i mały serwer statyczny bez zależności.
 *
 * Serwer kompresuje odpowiedzi gzipem (jak GitHub Pages) i potrafi wystawić stronę w podfolderze
 * (GitHub Pages: /english-levels-map/), żeby test wykrył ścieżki bezwzględne. Opcja h2: HTTP/2 (tak serwuje
 * GitHub Pages) z jednorazowym certyfikatem z polecenia openssl; bez openssl zostaje HTTP/1.1.
 */
"use strict";

const childProcess = require("child_process");
const fs = require("fs");
const http = require("http");
const http2 = require("http2");
const os = require("os");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.join(__dirname, "..");
const MIME = { ".webmanifest": "application/manifest+json",
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json",
  ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2",
  ".md": "text/markdown; charset=utf-8", ".webmanifest": "application/manifest+json"
};

function findBrowser() {
  const env = process.env.CHROME_PATH;
  if (env && fs.existsSync(env)) return env;
  const cands = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  ];
  const dir = path.join(os.homedir(), "AppData", "Local", "ms-playwright");
  if (fs.existsSync(dir)) {
    fs.readdirSync(dir).filter(function (d) { return /^chromium-\d+$/.test(d); }).sort().reverse().forEach(function (d) {
      cands.unshift(path.join(dir, d, "chrome-win64", "chrome.exe"), path.join(dir, d, "chrome-linux", "chrome"));
    });
  }
  return cands.find(function (p) { return fs.existsSync(p); }) || null;
}

/** { chromium, exe } albo null z komunikatem (brak pakietu / przeglądarki nie jest błędem). */
function browserOrNull(name) {
  let pw = null;
  try { pw = require("playwright-core"); } catch (e) { try { pw = require("playwright"); } catch (e2) { pw = null; } }
  const exe = findBrowser();
  if (pw && exe) return { chromium: pw.chromium, exe: exe };
  console.log(name + ": pomijam (" + (!pw ? "brak pakietu playwright-core" : "brak przeglądarki, ustaw CHROME_PATH") + ").");
  return null;
}

/** Jednorazowy certyfikat dla 127.0.0.1 (tylko do pomiaru, w folderze tymczasowym) albo null. */
function selfSigned() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "elm-cert-"));
  try {
    const names = ["openssl", "C:/Program Files/Git/usr/bin/openssl.exe", "C:/Program Files/Git/mingw64/bin/openssl.exe"];
    const args = ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=localhost", "-keyout", path.join(dir, "k.pem"), "-out", path.join(dir, "c.pem")];
    const done = names.some(function (n) { return childProcess.spawnSync(n, args, { env: Object.assign({}, process.env, { MSYS_NO_PATHCONV: "1" }) }).status === 0; });
    return done ? { key: fs.readFileSync(path.join(dir, "k.pem")), cert: fs.readFileSync(path.join(dir, "c.pem")) } : null;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/**
 * Uruchamia serwer. opts.base — podfolder ("/english-levels-map/"), opts.override(rel) — podmiana treści pliku
 * (Buffer / tekst; np. nowa wersja sw.js w teście aktualizacji), opts.h2 — HTTP/2,
 * opts.delay(rel) — opóźnienie odpowiedzi w ms, opts.offline() — zrywa połączenia. Zwraca { url, close, h2 }.
 */
function start(opts) {
  opts = opts || {};
  const base = opts.base || "/";
  const root = opts.root || ROOT;
  const zipped = new Map();
  const cert = opts.h2 ? selfSigned() : null;
  const sessions = new Set();
  const handler = function (req, res) {
    if (opts.offline && opts.offline()) { req.destroy(); return; }
    const url = decodeURIComponent(req.url.split("?")[0]);
    if (url.indexOf(base) !== 0) { res.writeHead(404); res.end("nie ma"); return; }
    const rel = url.slice(base.length) || "index.html";
    const file = path.join(root, rel);
    const own = opts.override ? opts.override(rel) : null;
    if (own == null && (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory())) { res.writeHead(404); res.end("nie ma"); return; }
    const ext = path.extname(rel);
    const head = { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": "no-cache" };
    let body = own != null ? Buffer.from(own) : fs.readFileSync(file);
    if (!/\.(woff2|png)$/.test(ext) && /gzip/.test(req.headers["accept-encoding"] || "")) {
      const key = rel + ":" + body.length + ":" + (own != null ? own : "");
      if (!zipped.has(key)) zipped.set(key, zlib.gzipSync(body, { level: 9 }));
      body = zipped.get(key);
      head["Content-Encoding"] = "gzip";
    }
    head["Content-Length"] = body.length;
    const send = function () { res.writeHead(200, head); res.end(body); };
    const wait = opts.delay ? opts.delay(rel) : 0;
    if (wait) setTimeout(send, wait); else send();
  };
  const server = cert ? http2.createSecureServer(cert, handler) : http.createServer(handler);
  server.on("session", function (x) { sessions.add(x); x.on("close", function () { sessions.delete(x); }); });
  return new Promise(function (resolve) {
    server.listen(0, "127.0.0.1", function () {
      resolve({
        h2: !!cert,
        url: (cert ? "https" : "http") + "://127.0.0.1:" + server.address().port + base,
        close: function () { if (server.closeAllConnections) server.closeAllConnections(); sessions.forEach(function (x) { x.destroy(); }); return new Promise(function (r) { server.close(r); }); }
      });
    });
  });
}

module.exports = { ROOT: ROOT, browserOrNull: browserOrNull, start: start };
