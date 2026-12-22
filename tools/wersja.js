/*
 * wersja.js — jeden numer wersji plików strony (dawniej ręczne podbijanie ?v= w kilkudziesięciu miejscach).
 *
 *   npm run wersja              numer o 1 większy
 *   npm run wersja -- 200       podany numer (tylko większy od obecnego)
 *   npm run wersja -- --sprawdz tylko sprawdza, czy wszędzie jest ten sam (kod 1, gdy nie)
 *
 * Numer stoi w index.html (?v=… przy plikach startowych; pliki wczytywane na żądanie biorą go stamtąd — js/trasy.js)
 * i w sw.js (VERSION: pamięć podręczna tej wersji). Uruchom przed KAŻDĄ publikacją zmian w js/, css/, treściach
 * albo index.html: bez tego osoby, które już były na stronie, dostaną starą wersję zapisaną na urządzeniu.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PAGE = path.join(ROOT, "index.html");
const SW = path.join(ROOT, "sw.js");
const SW_LINE = /(const VERSION = ")(\d+)(";)/;

/** { page: [różne numery w index.html], sw: numer, bare: [pliki js/css bez ?v=] } */
function read() {
  const html = fs.readFileSync(PAGE, "utf8");
  const nums = (html.match(/\?v=\d+/g) || []).map(function (x) { return Number(x.slice(3)); });
  const bare = [];
  html.replace(/\s(?:src|href)="([^":]+\.(?:js|css))"/g, function (all, f) { bare.push(f); });
  return { page: Array.from(new Set(nums)), sw: Number((SW_LINE.exec(fs.readFileSync(SW, "utf8")) || [])[2]), bare: bare };
}

function problem(v) {
  if (v.bare.length) return "pliki bez ?v= w index.html: " + v.bare.join(", ");
  if (v.page.length !== 1 || v.page[0] !== v.sw) return "różne numery: index.html " + v.page.join(", ") + ", sw.js " + v.sw;
  return "";
}

module.exports = { read: read, problem: problem };

if (require.main === module) {
  const arg = process.argv[2] || "";
  const now = read();
  if (arg === "--sprawdz") {
    const p = problem(now);
    console.log(p ? "BŁĄD: " + p : "Wersja " + now.sw + ": wszędzie ta sama");
    process.exit(p ? 1 : 0);
  }
  const max = Math.max.apply(null, now.page.concat(now.sw || 0));
  const next = arg ? Number(arg) : max + 1;
  if (!/^\d*$/.test(arg) || next <= max) { console.error("BŁĄD: podaj liczbę większą niż " + max); process.exit(1); }
  fs.writeFileSync(PAGE, fs.readFileSync(PAGE, "utf8").replace(/\?v=\d+/g, "?v=" + next));
  fs.writeFileSync(SW, fs.readFileSync(SW, "utf8").replace(SW_LINE, "$1" + next + "$3"));
  const p = problem(read());
  console.log(p ? "BŁĄD: " + p : "Wersja " + max + " → " + next + " (index.html, sw.js)");
  process.exit(p ? 1 : 0);
}
