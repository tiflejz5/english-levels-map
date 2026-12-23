/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * nagrody-logic.js — czysta logika nagród (docs/rozbudowa-v11-kraina/spec/17-motywacja.md, sekcja 2): bez DOM i localStorage.
 *
 *   rozpoznaj(before, after, stopId)   nagroda za przystanek { size: "stop" | "unit" | "land", ... }; before i after to Szlak
 *                                      (ELM.szlakLogic.buildTrail) sprzed i po zapisaniu wyniku
 *   dobreOdpowiedzi(trail, state, unitId, size)   { good, total } z najlepszych podejść do quizów odcinka albo null
 *   zdanie(md)                         pierwszy angielski przykład z podstrony albo ""
 *   zdanieZQuizu(items)                pierwsze pytanie z luką, uzupełnione dobrą odpowiedzią, albo ""
 *   czyWspolna(data, page)             czy kilka przystanków prowadzi do tej samej podstrony (np. a1/slownictwo)
 *   zdaniaKrainy(data, level, pages, n)   n zdań z różnych miejsc krainy (pocztówka)
 *   zdaniaPrzystankow(data, ids, pages, n)   n zdań z podanych przystanków, w ich kolejności (pocztówka tygodnia)
 *
 * Nagroda wynika z zapisanego postępu, więc zamknięcie karty w trakcie animacji niczego nie gubi.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  function lessonsOf(trail, key, value) { return trail.nodes.filter(function (n) { return n.type === "lesson" && n[key] === value; }); }
  function allDone(list) { return list.length > 0 && list.every(function (n) { return n.status === "done"; }); }
  function byId(trail, id) { return trail.nodes.find(function (n) { return n.id === id; }) || null; }

  function rozpoznaj(before, after, stopId) {
    const n = byId(after, stopId), old = byId(before, stopId);
    if (!n || n.type !== "lesson") return null;
    const out = { size: "stop", stopId: stopId, level: n.level, land: n.land, unitId: n.unitId, unitTitle: n.unitTitle };
    // Powtórzony quiz zaliczonego przystanku: stempel był już wcześniej
    if (n.status !== "done" || (old && old.status === "done")) return out;
    if (allDone(lessonsOf(after, "unitId", n.unitId))) out.size = "unit";
    if (allDone(lessonsOf(after, "level", n.level))) out.size = "land";
    return out;
  }

  function dobreOdpowiedzi(trail, state, unitId, size) {
    let good = 0, total = 0;
    lessonsOf(trail, "unitId", unitId).forEach(function (n) {
      const r = state.stops[n.id];
      if (r && r.via === "quiz" && typeof r.best === "number") { good += r.best; total += size; }
    });
    return total ? { good: good, total: total } : null;
  }

  // ---------- zdanie „Umiesz już” ----------

  function clean(s) {
    return String(s).replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/[*`~]/g, "").replace(/\s+/g, " ").trim();
  }

  function firstRow(section) {
    const m = /^\|.*\n\|[ :|-]+\n\|([^|\n]*)\|/m.exec(section);
    return m ? m[1] : "";
  }

  /** Długi przykład (kilka zdań) skracamy do pierwszego zdania. */
  function short(s) {
    const m = s.length > 80 ? /^.{8,}?[.!?](?=\s+[A-Z])/.exec(s) : null;
    return m ? m[0] : s;
  }

  function zdanie(md) {
    const text = "\n" + String(md || "").replace(/\r/g, "");
    const sections = text.split(/\n(?=## )/).slice(1);
    const named = function (re) { return sections.find(function (s) { return re.test(s.split("\n")[0]); }) || ""; };
    const examples = clean(firstRow(named(/^## Przykłady/)));
    if (examples) return short(examples);
    const line = /^>\s*\*\*[^*]+\*\*\s*(.+)$/m.exec(named(/^## Przykład/)); // przykładowy dialog
    if (line) return short(clean(line[1]));
    const life = /^\*([^*]+(?:\*\*[^*]+\*\*[^*]*)*)\*/.exec(firstRow(named(/^## Życie/)).trim()); // „*zdanie* (tłumaczenie)”
    return life ? short(clean(life[1])) : "";
  }

  const ENGLISH = /\b(?:the|The|is|Is|are|my|My|she|She|he|He|you|You|they|They|we|We|was|have|it|It|I'm|I've)\b/;

  function zdanieZQuizu(items) {
    const it = (items || []).find(function (x) {
      return x.type === "multiple-choice" && typeof x.prompt === "string" && x.prompt.split("___").length === 2 &&
        !/[ąćęłńóśźż—(]/i.test(x.prompt) && ENGLISH.test(x.prompt) && x.options && /^[\w' -]+$/.test(x.options[x.correct] || "");
    });
    return it ? it.prompt.replace("___", it.options[it.correct]) : "";
  }

  function stopsOf(level) { return level.units.reduce(function (a, u) { return a.concat(u.stops.filter(function (s) { return s.type === "lesson"; })); }, []); }

  function czyWspolna(data, page) {
    return data.levels.reduce(function (n, lv) { return n + stopsOf(lv).filter(function (s) { return s.page === page; }).length; }, 0) > 1;
  }

  function zdaniaKrainy(data, level, pages, n) {
    const lv = data.levels.find(function (x) { return x.level === level; });
    const all = [];
    (lv ? stopsOf(lv) : []).forEach(function (s) {
      const z = zdanie(pages[s.page + ".md"]);
      if (z && z.length <= 48 && all.indexOf(z) === -1) all.push(z);
    });
    if (all.length <= n) return all;
    return Array.from({ length: n }, function (x, i) { return all[Math.round(i * (all.length - 1) / Math.max(1, n - 1))]; });
  }

  function zdaniaPrzystankow(data, ids, pages, n) {
    const page = {}, out = [];
    data.levels.forEach(function (lv) { stopsOf(lv).forEach(function (s) { page[s.id] = s.page; }); });
    ids.forEach(function (id) {
      const z = page[id] ? zdanie(pages[page[id] + ".md"]) : "";
      if (z && z.length <= 48 && out.length < n && out.indexOf(z) === -1) out.push(z);
    });
    return out;
  }

  ELM.nagrodyLogic = { zdaniaPrzystankow: zdaniaPrzystankow, rozpoznaj: rozpoznaj, dobreOdpowiedzi: dobreOdpowiedzi, zdanie: zdanie, zdanieZQuizu: zdanieZQuizu, czyWspolna: czyWspolna, zdaniaKrainy: zdaniaKrainy };
})(window.ELM);
