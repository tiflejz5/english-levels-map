/*
 * zbuduj-liczby.js — liczby treści i przykładowe zadania strony głównej, policzone z danych:
 *
 *   dane/liczby.js   ELM.LICZBY = { lekcje, zadania, fiszki, przyklady: [{ level, prompt, options, correct, explanation }] }
 *
 *   lekcje    przystanki-lekcje Szlaku (szlak/szlak.json)
 *   zadania   zadania w zestawach (cwiczenia/cwiczenia-indeks.js) i w quizach przystanków (szlak/quizy/)
 *   fiszki    karty w gotowych taliach (dane/fiszki/fiszki-indeks.js)
 *
 * Uruchamiaj po zbuduj-szlak, zbuduj-cwiczenia i zbuduj-fiszki (npm run build i npm run dane robią to w tej kolejności).
 * Zgodność pliku z danymi sprawdza npm test.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "dane", "liczby.js");
const SAMPLES = ["szlak-a1-02-02", "szlak-a2-01-01", "szlak-a2-06-03"]; // krótkie, zrozumiałe bez kontekstu

function fromScript(file, name) {
  const ELM = {};
  new Function("window", "ELM", fs.readFileSync(path.join(ROOT, file), "utf8"))({ ELM: ELM }, ELM);
  return ELM[name];
}

function quizzes() {
  const dir = path.join(ROOT, "szlak", "quizy");
  const out = [];
  fs.readdirSync(dir).sort().forEach(function (lvl) {
    fs.readdirSync(path.join(dir, lvl)).filter(function (f) { return /\.json$/.test(f); }).sort().forEach(function (f) {
      out.push(JSON.parse(fs.readFileSync(path.join(dir, lvl, f), "utf8")));
    });
  });
  return out;
}

function sum(list) { return list.reduce(function (n, x) { return n + x; }, 0); }

function build() {
  const szlak = JSON.parse(fs.readFileSync(path.join(ROOT, "szlak", "szlak.json"), "utf8"));
  const q = quizzes();
  const sets = Object.values(fromScript("cwiczenia/cwiczenia-indeks.js", "CWICZENIA").sets);
  const decks = fromScript("dane/fiszki/fiszki-indeks.js", "FISZKI_INDEX").decks;
  return {
    lekcje: sum(szlak.levels.map(function (l) { return sum(l.units.map(function (u) { return u.stops.filter(function (s) { return s.type === "lesson"; }).length; })); })),
    zadania: sum(sets.map(function (s) { return s.count; })) + sum(q.map(function (x) { return x.items.length; })),
    fiszki: sum(decks.map(function (d) { return d.count; })),
    przyklady: SAMPLES.map(function (id) {
      const quiz = q.find(function (x) { return x.items.some(function (it) { return it.id === id; }); });
      const it = quiz.items.find(function (x) { return x.id === id; });
      return { level: quiz.level, prompt: it.prompt, options: it.options, correct: it.correct, explanation: it.explanation };
    })
  };
}

module.exports = { build: build, fromScript: fromScript, OUT: OUT };

if (require.main === module) {
  const data = build();
  fs.writeFileSync(OUT, "/* Liczby treści i przykładowe zadania strony głównej — GENEROWANY przez tools/zbuduj-liczby.js, nie edytuj ręcznie. */\nwindow.ELM = window.ELM || {};\nELM.LICZBY = " + JSON.stringify(data) + ";\n", "utf8");
  console.log("Liczby: lekcje " + data.lekcje + ", zadania " + data.zadania + ", fiszki " + data.fiszki + ", przykładowe zadania " + data.przyklady.length);
}
