/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * lekcja-logic.js — czysta logika lekcji w krokach (paczka v11, spec 16): bez DOM i localStorage (testy: node tools/testy.js).
 *
 *   lessonCards(ast)            karty z podstrony Markdown (ELM.markdown.parse): { rules: [karta], trap: karta | null, source }
 *                               source: „sekcje” (jest „Kiedy używamy”, „Budowa”…), „przyklady” (wstęp i przykłady), „wstep” (sam wstęp)
 *   exercise(ast)               sekcja „Ćwiczenie” z odpowiedziami do samooceny: { blocks, answers } albo null
 *   create(o)                   nowa lekcja; o: { stop, day, mode, ids, guess, earlier, rules, trap }
 *   answer(state, res)          odpowiedź na bieżący krok; res: { ok, points, max, skipped, journal }. Błąd dokłada poprawkę na końcu
 *   next(state)                 dalej bez odpowiedzi (karta)
 *   current(state), isDone(state), progress(state), checksDone(state), result(state)
 *   restore(raw, o)             stan z sessionStorage albo null (inny dzień, inny przystanek, zmienione zadania)
 *   pickEarlier(sources, rng)   pytanie z wcześniejszej drogi: { stop, id } albo null
 *
 * Stan: { v, stop, day, mode, at, queue: [krok] }. Krok: { k, id?, from?, n?, ok?, points?, max?, j? }
 *   k: "guess" (zgadywanka, poza wynikiem), "rule" i "trap" (karty), "check" (pytanie do zaliczenia), "self" (samoocena),
 *      "earlier" (z wcześniejszej drogi, poza wynikiem), "fix" (poprawka, poza wynikiem)
 *   mode: "quiz" (3 z 4), "set" (cały zestaw, 80% punktów), "self" („Wyszło mi”)
 * Wynik liczy się wyłącznie z kroków „check”, a każde pytanie ma taki krok jeden: poprawka nigdy go nie zmienia.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const VERSION = 1;
  const MAX_FIXES = 2;
  const MAX_RULES = 3;
  const POINTS = 4;        // punktów albo zwrotów na karcie
  const TABLE_ROWS = 6;
  const PAIRS = 3;
  const LONG = 300;        // znaków; dłuższy tekst nie mieści się na ekranie telefonu

  const RE_RULE = /^(kiedy używamy|kluczowe zwroty|kluczowe myśli)/i;
  const RE_BUILD = /^budowa/i;
  const RE_EXAMPLES = /^(przykłady$|przykładowy dialog)/i; // te najpierw; potem każdy nagłówek „Przykład…” (js/callouts.js)

  const RE_ANSWERS = /^(przykładowe )?odpowiedzi/i; // klucz do ćwiczenia, nie przykłady

  // =====================================================================
  // KARTY Z PODSTRONY
  // =====================================================================

  function sections(ast) {
    const out = [{ title: "", blocks: [] }];
    ((ast && ast.blocks) || []).forEach(function (b) {
      if (b.type === "heading" && b.level === 1) return;
      if (b.type === "heading" && b.level === 2) { out.push({ title: b.text.trim(), blocks: [] }); return; }
      out[out.length - 1].blocks.push(b);
    });
    return out;
  }

  function typeOf(title) {
    const r = title && ELM.callouts.ruleFor(title);
    return r ? r.type : null;
  }

  function chunk(list, size) {
    const out = [];
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
  }

  /** Akapit z samego pogrubienia („**Powitanie**”) → tekst podtytułu albo null. */
  function subhead(b) {
    const m = b.type === "paragraph" && b.lines.length === 1 ? /^\*\*([^*]+)\*\*:?$/.exec(b.lines[0]) : null;
    return m ? m[1].replace(/:$/, "") : null;
  }

  /** Pary z tabeli dwukolumnowej. Etykieta drugiej kolumny jest potrzebna tylko wtedy, gdy nie jest nią tłumaczenie. */
  function pairs(table) {
    const label = /^(polski|po polsku)$/i.test(table.header[1]) ? "" : table.header[1];
    return table.rows.map(function (r) { return { en: r[0], pl: r[1], label: label }; });
  }

  /** Długa wypowiedź → pierwsze pełne zdania (reszta jest pod „Cała lekcja”). Kursywa i pogrubienie zostają domknięte. */
  function shorten(text) {
    if (text.length <= LONG) return text;
    const italic = /^\*(?!\*)/.test(text);
    const re = /[.!?…](?=\s)/g;
    let m, end = 0;
    while ((m = re.exec(text)) && (m.index < LONG || !end)) {
      if ((text.slice(0, m.index).split("**").length - 1) % 2 === 0) end = m.index + 1; // nie w środku pogrubienia
    }
    return end ? text.slice(0, end) + " …" + (italic ? "*" : "") : text;
  }

  function ruleCards(section) {
    const out = [];
    let title = section.title;
    section.blocks.forEach(function (b) {
      const sub = subhead(b);
      if (sub) { title = sub; return; }
      if (b.type === "list") chunk(b.items, POINTS).forEach(function (items) { out.push({ kind: "rule", title: title, blocks: [Object.assign({}, b, { items: items })] }); });
      else if (b.type === "table" && b.header.length === 2) chunk(pairs(b), POINTS).forEach(function (p) { out.push({ kind: "rule", title: title, pairs: p }); });
      else if (b.type === "table") chunk(b.rows, TABLE_ROWS).forEach(function (rows) { out.push({ kind: "rule", title: title, blocks: [Object.assign({}, b, { rows: rows })], table: true }); });
    });
    if (!out.length && section.blocks.length) out.push({ kind: "rule", title: section.title, blocks: section.blocks.slice(0, 1) });
    return out;
  }

  /** Budowa: pierwsza tabela, a bez tabeli pierwsza lista albo akapit. */
  function buildCard(section) {
    const table = section.blocks.find(function (b) { return b.type === "table"; });
    if (table) return { kind: "rule", title: section.title, blocks: [Object.assign({}, table, { rows: table.rows.slice(0, TABLE_ROWS) })], table: true };
    const list = section.blocks.find(function (b) { return b.type === "list"; });
    const block = list ? Object.assign({}, list, { items: list.items.slice(0, POINTS) }) : section.blocks[0];
    return block ? { kind: "rule", title: section.title, blocks: [block] } : null;
  }

  /** Przykłady: { pairs } z tabeli, { lines } z dialogu albo { blocks } z wypowiedzi. */
  function examplesOf(section) {
    if (!section) return null;
    const table = section.blocks.find(function (b) { return b.type === "table" && b.header.length === 2; });
    if (table) return { pairs: pairs(table) };
    const quote = section.blocks.find(function (b) { return b.type === "quote"; });
    if (quote) {
      const lines = quote.lines.filter(function (l) { return l.trim() && l.trim() !== "…"; });
      return lines.length > 1 ? { lines: lines.slice(0, POINTS) } : { blocks: [Object.assign({}, quote, { lines: lines.map(shorten) })] };
    }
    const first = section.blocks.find(function (b) { return !subhead(b); });
    return first ? { blocks: [first] } : null;
  }

  function exampleCard(section, ex, from) {
    const card = { kind: "examples", title: section.title };
    if (ex.pairs) {
      card.pairs = ex.pairs.slice(from || 0, (from || 0) + PAIRS);
      return card.pairs.length ? card : null;
    }
    return Object.assign(card, ex);
  }

  function lessonCards(ast) {
    const all = sections(ast);
    const find = function (re) { return all.find(function (s) { return re.test(s.title); }); };
    const rule = find(RE_RULE), build = find(RE_BUILD);
    const exSection = find(RE_EXAMPLES) || all.find(function (s) { return typeOf(s.title) === "examples" && !RE_RULE.test(s.title) && !RE_ANSWERS.test(s.title); });
    const trapSection = all.find(function (s) { return typeOf(s.title) === "trap"; });
    const ex = examplesOf(exSection);

    const first = rule ? ruleCards(rule) : [];
    const second = [build ? buildCard(build) : null, ex ? exampleCard(exSection, ex) : null].filter(Boolean);
    let rules, source;
    if (first.length || build) {
      // Dalsze punkty tylko w wolnych miejscach: budowa i przykłady są ważniejsze niż piąty zwrot
      rules = first.slice(0, MAX_RULES - second.length).concat(second);
      source = "sekcje";
    } else {
      const intro = { kind: "intro", title: "", blocks: all[0].blocks.filter(function (b) { return b.type === "paragraph"; }).slice(0, 1) };
      rules = [intro];
      source = ex ? "przyklady" : "wstep";
      if (ex && ex.pairs) {
        const n = intro.blocks.length && intro.blocks[0].lines.join(" ").length > LONG ? 1 : 2; // długi wstęp: drugi przykład na następnej karcie
        intro.pairs = ex.pairs.slice(0, n);
        const more = ex.pairs.length > n + 1 ? exampleCard(exSection, ex, n) : null;
        if (more) rules.push(more);
      } else if (ex) rules.push(exampleCard(exSection, ex));
    }
    const list = trapSection && trapSection.blocks.find(function (b) { return b.type === "list" && b.items.length; });
    return {
      rules: rules,
      trap: list ? { kind: "trap", title: trapSection.title, blocks: [Object.assign({}, list, { items: list.items.slice(0, 1) })] } : null,
      source: source
    };
  }

  function exercise(ast) {
    const all = sections(ast);
    const task = all.find(function (s) { return /^ćwiczenie/i.test(s.title); });
    const key = all.find(function (s) { return RE_ANSWERS.test(s.title); });
    return task && task.blocks.length ? { blocks: task.blocks, answers: key ? key.blocks : [] } : null;
  }

  // =====================================================================
  // KOLEJKA KROKÓW
  // =====================================================================

  function create(o) {
    const queue = [];
    if (o.guess) queue.push({ k: "guess", id: o.guess });
    for (let i = 0; i < o.rules; i++) queue.push({ k: "rule", n: i });
    if (o.trap) queue.push({ k: "trap" });
    if (o.mode === "self") queue.push({ k: "self" });
    else {
      // Pytanie ze zgadywanki wraca jako ostatnie: między zgadywaniem a liczoną próbą jest cała zasada
      const ids = o.ids.filter(function (id) { return id !== o.guess; }).concat(o.guess ? [o.guess] : []);
      ids.forEach(function (id) { queue.push({ k: "check", id: id }); });
    }
    if (o.earlier) queue.push({ k: "earlier", id: o.earlier.id, from: o.earlier.stop });
    return { v: VERSION, stop: o.stop, day: o.day, mode: o.mode, at: 0, queue: queue };
  }

  function current(state) { return state.queue[state.at] || null; }
  function isDone(state) { return state.at >= state.queue.length; }
  function next(state) { return isDone(state) ? state : Object.assign({}, state, { at: state.at + 1 }); }

  function answer(state, res) {
    const step = current(state);
    if (!step || step.k === "rule" || step.k === "trap") return state;
    const saved = Object.assign({}, step, { ok: !!res.ok });
    if (step.k === "check") {
      saved.points = res.skipped ? 0 : typeof res.points === "number" ? res.points : res.ok ? 1 : 0;
      saved.max = res.skipped ? 0 : res.max || 1;
    }
    if (res.journal) saved.j = 1;
    const queue = state.queue.slice();
    queue[state.at] = saved;
    if (!res.ok && !res.skipped && (step.k === "check" || step.k === "earlier" || step.k === "fix")) {
      const fixes = queue.filter(function (s) { return s.k === "fix" && s.id === step.id; }).length;
      if (fixes < MAX_FIXES) queue.push({ k: "fix", id: step.id, from: step.from });
    }
    return Object.assign({}, state, { queue: queue, at: state.at + 1 });
  }

  function progress(state) { return { done: state.at, total: state.queue.length }; }

  /** Wszystkie kroki decydujące o zaliczeniu mają odpowiedź (poprawki mogą jeszcze trwać): wynik można zapisać. */
  function checksDone(state) {
    return !state.queue.some(function (s) { return (s.k === "check" || s.k === "self") && s.ok === undefined; });
  }

  function result(state) {
    const checks = state.queue.filter(function (s) { return s.k === "check"; });
    const self = state.queue.find(function (s) { return s.k === "self"; });
    const L = ELM.szlakLogic;
    const score = checks.reduce(function (n, s) { return n + (s.points || 0); }, 0);
    const total = checks.reduce(function (n, s) { return n + (s.max === undefined ? 1 : s.max); }, 0);
    const passed = state.mode === "self" ? !!(self && self.ok)
      : state.mode === "set" ? total > 0 && Math.round(100 * score / total) >= L.PASS_SET_PERCENT
        : score >= L.PASS_QUIZ;
    return {
      mode: state.mode, score: score, total: total, passed: passed,
      need: state.mode === "set" ? Math.ceil(total * (L.PASS_SET_PERCENT - 0.5) / 100) : L.PASS_QUIZ,
      wrong: state.queue.filter(function (s) { return (s.k === "check" || s.k === "earlier") && s.ok === false; }).map(function (s) { return s.id; }),
      journal: state.queue.filter(function (s) { return s.j; }).length
    };
  }

  /** o: { stop, day, mode, ids, rules, trap } policzone z bieżącej treści. Lekcja przerwana wczoraj zaczyna się od nowa. */
  function restore(raw, o) {
    if (!raw || raw.v !== VERSION || raw.stop !== o.stop || raw.day !== o.day || raw.mode !== o.mode) return null;
    if (!Array.isArray(raw.queue) || !raw.queue.length || !Number.isInteger(raw.at) || raw.at < 0 || raw.at > raw.queue.length) return null;
    if (raw.queue.some(function (s) { return !s || typeof s !== "object"; })) return null;
    const count = function (k) { return raw.queue.filter(function (s) { return s.k === k; }).length; };
    const known = raw.queue.every(function (s) { return s.from || !s.id || o.ids.indexOf(s.id) !== -1; });
    const same = count("rule") === o.rules && count("trap") === (o.trap ? 1 : 0) && count("check") === (o.mode === "self" ? 0 : o.ids.length);
    return known && same ? raw : null;
  }

  // =====================================================================
  // PYTANIE Z WCZEŚNIEJSZEJ DROGI
  // =====================================================================

  /** sources: [{ stop, seen: "RRRR-MM-DD" | "", items: [zadanie] }]. Losuje z najdawniej widzianej jednej trzeciej przystanków. */
  function pickEarlier(sources, rng) {
    rng = rng || Math.random;
    const list = sources.filter(function (s) { return s.items.length; })
      .sort(function (a, b) { return a.seen < b.seen ? -1 : a.seen > b.seen ? 1 : 0; });
    if (!list.length) return null;
    const s = list[Math.floor(rng() * Math.ceil(list.length / 3))];
    return { stop: s.stop, id: s.items[Math.floor(rng() * s.items.length)].id };
  }

  ELM.lekcjaLogic = {
    MAX_FIXES: MAX_FIXES, lessonCards: lessonCards, exercise: exercise,
    create: create, answer: answer, next: next, current: current, isDone: isDone, progress: progress,
    checksDone: checksDone, result: result, restore: restore, pickEarlier: pickEarlier
  };
})(window.ELM);
