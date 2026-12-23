/*
 * zbuduj-krainy.js — grafiki kierunku „Kraina” z paczki docs/rozbudowa-v11-kraina/assets jako pliki .js
 * (działają z file://, bez fetch i bez masek z pliku; rysuje je js/sceny.js):
 *
 *   assets/sceny/<poziom>.js   ELM.SCENY.<poziom> = { svg, wzor }   scena krainy i kafelek podłoża (data:), wczytywane leniwie
 *   assets/stemple.js          ELM.STEMPLE = { a1: svg, … }         stemple krain (currentColor)
 *
 * Użycie: node tools/zbuduj-krainy.js (część npm run build). Grafiki zmieniaj w paczce, nie w assets/.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "docs", "rozbudowa-v11-kraina", "assets");
const OUT = path.join(ROOT, "assets", "sceny");
const LEVELS = ["a1", "a2", "b1", "b2", "c1", "c2"];
const HEAD = "/* PLIK GENEROWANY AUTOMATYCZNIE (tools/zbuduj-krainy.js) — nie edytuj ręcznie. */\nwindow.ELM = window.ELM || {};\n";

function read(dir, file) { return fs.readFileSync(path.join(SRC, dir, file), "utf8").replace(/\r?\n/g, "").trim(); }

/** Ten sam zapis co w makiecie (scripts/build_makieta.py): url("data:image/svg+xml,…"). */
function dataUrl(svg) { return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, "%27") + '")'; }

fs.mkdirSync(OUT, { recursive: true });
let kb = 0;
LEVELS.forEach(function (l) {
  const body = HEAD + "(ELM.SCENY = ELM.SCENY || {})." + l + " = " + JSON.stringify({ svg: read("krainy", "scena-" + l + ".svg"), wzor: dataUrl(read("wzory", "wzor-" + l + ".svg")) }) + ";\n";
  fs.writeFileSync(path.join(OUT, l + ".js"), body, "utf8");
  kb += body.length / 1024;
});
const stamps = {};
LEVELS.forEach(function (l) { stamps[l] = read("stemple", "stempel-" + l + ".svg"); });
fs.writeFileSync(path.join(ROOT, "assets", "stemple.js"), HEAD + "ELM.STEMPLE = " + JSON.stringify(stamps) + ";\n", "utf8");
console.log("Krainy: 6 scen ze wzorami (" + Math.round(kb) + " KB przed gzip), 6 stempli");
