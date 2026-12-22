/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * zadania-logic.js — zadania od nauczyciela bez serwera: czysta logika bez DOM (testy w tools/testy.js).
 *
 * KODY (wszystko, co przychodzi z linku albo wklejki, jest niezaufane: suma kontrolna wykrywa uszkodzenie,
 * NIE fałszerstwo, a każde pole ma zakres i limit):
 *   Z<wersja>.<treść>   zadanie w adresie #/zadanie/Z1.…
 *   W<wersja>.<treść>   wynik ucznia; zawiera całe zadanie, więc nauczyciel nie musi niczego przechowywać
 * <treść> to bajty zapisane cyframi i literami (base62): komunikatory nie psują takich kodów kursywą ani uciętym „-”.
 *
 * Zadanie, wersja 1:  próg (1 bajt, 0 = brak) · termin (2: dni od 2025-01-01, 0 = brak) · liczba kroków (1) ·
 *                     kroki (po 3) · tytuł (UTF-8) · suma kontrolna (3)
 * Wynik, wersja 1:    długość zadania (varint) · zadanie bez sumy · długość pseudonimu (1) · pseudonim · dzień (2) ·
 *                     kroki · suma kontrolna (4)
 *   krok: 0 = nie zaczęty | 1 = przeczytana lekcja | 2 = najlepszy % (1) · próby · odpowiedzi · błędy · n · n × (nr pytania · błędy)
 *
 * KROK to 3 bajty skrótu z „rodzaj:id” (stepKey): link jest krótki i nie zależy od kolejności treści. Zmiana id treści
 * unieważnia krok w starych linkach, a zmiana układu bajtów wymaga nowej wersji (stare trzeba dalej czytać).
 * Kolizji skrótów w bieżących treściach pilnuje npm test.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const VERSION = 1;
  const LIMITS = { steps: 20, title: 80, nick: 24, code: 2000, paste: 300000, codes: 200, hard: 5, count: 9999, question: 499 };
  const KINDS = { l: "Lekcja", s: "Zestaw", u: "Use of English", q: "Quiz", d: "Talia" };
  const EPOCH = Date.UTC(2025, 0, 1);
  const DAY = 86400000;

  // =====================================================================
  // TEKST I DATY
  // =====================================================================

  /** Jedna linia zwykłego tekstu: bez znaków sterujących, zerowej szerokości i odwracających kierunek, najwyżej max znaków. */
  function cleanText(value, max) {
    const s = String(value == null ? "" : value).slice(0, 4000).normalize("NFC").replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").replace(/[\p{Cf}\p{Co}\p{Cs}\p{Cn}]/gu, "");
    return Array.from(s.replace(/\s+/g, " ").trim()).slice(0, max).join("").trim();
  }

  function dayNumber(day) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || "");
    if (!m) return 0;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const n = Math.round((t - EPOCH) / DAY) + 1;
    return n > 0 && n < 65536 && new Date(t).toISOString().slice(0, 10) === day ? n : 0;
  }
  function dayText(n) { return n ? new Date(EPOCH + (n - 1) * DAY).toISOString().slice(0, 10) : null; }

  // =====================================================================
  // BAJTY I BASE62
  // =====================================================================

  function CodeError(kind, message) { const e = new Error(message); e.kind = kind; return e; }
  const DAMAGED = "Kod jest uszkodzony albo skopiowany tylko w części.";
  function damaged() { return CodeError("damaged", DAMAGED); }

  function fnv(bytes) {
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193) >>> 0;
    return h >>> 0;
  }
  function utf8(s) { return Array.from(new TextEncoder().encode(s)); }

  const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  function toText(bytes) {
    let n = 1n; // jedynka z przodu zachowuje zera na początku
    bytes.forEach(function (b) { n = n * 256n + BigInt(b); });
    let out = "";
    while (n > 0n) { out = ALPHABET[Number(n % 62n)] + out; n /= 62n; }
    return out;
  }
  function toBytes(text) {
    let n = 0n;
    for (const c of text) {
      const d = ALPHABET.indexOf(c);
      if (d === -1) throw damaged();
      n = n * 62n + BigInt(d);
    }
    const out = [];
    while (n > 255n) { out.push(Number(n % 256n)); n /= 256n; }
    if (n !== 1n) throw damaged();
    return out.reverse();
  }

  function varint(n) {
    const out = [];
    while (n > 127) { out.push((n & 127) | 128); n >>>= 7; }
    out.push(n);
    return out;
  }
  function two(n) { return [n >> 8, n & 255]; }

  /** Odczyt po kolei; wyjście poza dane albo wartość poza zakresem = kod uszkodzony. */
  function reader(bytes) {
    let i = 0;
    const r = {
      take: function (n) { if (n < 0 || i + n > bytes.length) throw damaged(); i += n; return bytes.slice(i - n, i); },
      byte: function (max) { const v = r.take(1)[0]; if (v > max) throw damaged(); return v; },
      two: function () { const b = r.take(2); return b[0] * 256 + b[1]; },
      varint: function (max) {
        let v = 0;
        for (let k = 0; k < 3; k++) {
          const b = r.take(1)[0];
          v += (b & 127) * Math.pow(128, k);
          if (b < 128) { if (v > max) throw damaged(); return v; }
        }
        throw damaged();
      },
      text: function (n, max) {
        let s;
        try { s = new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(r.take(n))); } catch (e) { throw damaged(); }
        const c = cleanText(s, max);
        if (!c) throw damaged();
        return c;
      },
      left: function () { return bytes.length - i; }
    };
    return r;
  }

  function seal(letter, bytes, size) {
    const head = letter + VERSION + ".";
    const h = fnv(utf8(head).concat(bytes));
    const sum = [h >>> 24, (h >>> 16) & 255, (h >>> 8) & 255, h & 255].slice(4 - size);
    return head + toText(bytes.concat(sum));
  }

  /** Sprawdza literę, wersję i sumę kontrolną; zwraca bajty bez sumy. */
  function unseal(letter, code, size) {
    const s = String(code == null ? "" : code);
    if (s.length > LIMITS.code) throw damaged();
    const m = /^([ZW])(\d{1,2})\.([0-9A-Za-z]+)$/.exec(s.trim());
    if (!m) throw damaged();
    if (m[1] !== letter) throw CodeError("other", letter === "Z" ? "To jest kod wyniku, a nie link do zadania." : "To jest link do zadania, a nie kod wyniku.");
    if (Number(m[2]) !== VERSION) throw CodeError("version", "Ten kod pochodzi z innej wersji aplikacji. Odśwież stronę i spróbuj jeszcze raz.");
    const all = toBytes(m[3]);
    if (all.length <= size) throw damaged();
    const bytes = all.slice(0, -size);
    if (seal(letter, bytes, size) !== m[0]) throw damaged();
    return bytes;
  }

  // =====================================================================
  // ZADANIE
  // =====================================================================

  /** Skrót kroku: 6 znaków szesnastkowych z „rodzaj:id”. */
  function stepKey(kind, id) {
    const h = fnv(utf8(kind + ":" + id));
    return ((h >>> 24) ^ (h & 0xffffff)).toString(16).padStart(6, "0");
  }
  function keyBytes(key) { return [0, 2, 4].map(function (i) { return parseInt(key.slice(i, i + 2), 16); }); }

  function assignmentBytes(a) {
    const title = cleanText(a.title, LIMITS.title);
    const steps = a.steps || [];
    if (!title) throw CodeError("input", "Wpisz tytuł zadania.");
    if (!steps.length) throw CodeError("input", "Dodaj co najmniej jeden element.");
    if (steps.length > LIMITS.steps) throw CodeError("input", "Zadanie może mieć najwyżej " + LIMITS.steps + " elementów.");
    if (new Set(steps).size !== steps.length || !steps.every(function (k) { return /^[0-9a-f]{6}$/.test(k); })) throw CodeError("input", "Lista elementów jest nieprawidłowa.");
    const threshold = a.threshold || 0;
    if (!Number.isInteger(threshold) || threshold < 0 || threshold > 100) throw CodeError("input", "Próg musi być liczbą od 0 do 100.");
    const due = a.due ? dayNumber(a.due) : 0;
    if (a.due && !due) throw CodeError("input", "Termin jest nieprawidłowy.");
    return [threshold].concat(two(due), [steps.length], [].concat.apply([], steps.map(keyBytes)), utf8(title));
  }

  function readAssignment(bytes) {
    const r = reader(bytes);
    const threshold = r.byte(100);
    const due = dayText(r.two());
    const n = r.byte(LIMITS.steps);
    if (!n) throw damaged();
    const steps = [];
    for (let i = 0; i < n; i++) steps.push(r.take(3).map(function (b) { return b.toString(16).padStart(2, "0"); }).join(""));
    if (new Set(steps).size !== n) throw damaged();
    return { version: VERSION, title: r.text(r.left(), LIMITS.title), due: due, threshold: threshold, steps: steps };
  }

  /** { title, steps: [stepKey…], due?: "RRRR-MM-DD", threshold?: 0–100 } → kod (rzuca błąd z polskim komunikatem). */
  function encodeAssignment(a) { return seal("Z", assignmentBytes(a), 3); }
  function decodeAssignment(code) {
    const a = readAssignment(unseal("Z", code, 3));
    a.code = encodeAssignment(a);
    return a;
  }

  /** Kod zadania z całego linku, adresu po # albo samego kodu (znaki po kodzie, np. kropka z komunikatora, są pomijane). */
  function findAssignmentCode(text) {
    const m = /(?:^|[^0-9A-Za-z])([ZW]\d{1,2}\.[0-9A-Za-z]+)/.exec(String(text || "").slice(0, LIMITS.code * 2).replace(/%2E/gi, "."));
    return m ? m[1] : "";
  }

  // =====================================================================
  // POSTĘP UCZNIA: { <stepKey>: { read: true } | { best, attempts, answered, wrong, hard: { <nr pytania>: liczba błędów } } }
  // =====================================================================

  function clamp(n, max) { return Number.isInteger(n) && n > 0 ? Math.min(n, max) : 0; }

  /** Postęp kroku z niepewnego źródła (zapis w przeglądarce, import). */
  function cleanStep(raw) {
    if (!raw || typeof raw !== "object") return null;
    if (raw.read === true) return { read: true };
    const attempts = clamp(raw.attempts, LIMITS.count);
    if (!attempts) return null;
    const hard = {};
    let n = 0;
    if (raw.hard && typeof raw.hard === "object") Object.keys(raw.hard).forEach(function (k) {
      const c = clamp(raw.hard[k], LIMITS.count);
      if (/^\d{1,3}$/.test(k) && Number(k) <= LIMITS.question && c && n < 200) { hard[Number(k)] = c; n++; }
    });
    const answered = clamp(raw.answered, LIMITS.count);
    return { best: clamp(raw.best, 100), attempts: attempts, answered: answered, wrong: Math.min(clamp(raw.wrong, LIMITS.count), answered), hard: hard };
  }

  /** Nowy stan kroku po ukończonej próbie: percent 0–100, answers [{ i: nr pytania od 0, ok }]. */
  function addAttempt(step, percent, answers) {
    const s = cleanStep(step) || { best: 0, attempts: 0, answered: 0, wrong: 0, hard: {} };
    if (s.read) return addAttempt(null, percent, answers);
    s.best = Math.max(s.best, clamp(Math.round(percent), 100));
    s.attempts = clamp(s.attempts + 1, LIMITS.count);
    answers.forEach(function (a) {
      s.answered = clamp(s.answered + 1, LIMITS.count);
      if (a.ok) return;
      s.wrong = clamp(s.wrong + 1, LIMITS.count);
      s.hard[a.i] = clamp((s.hard[a.i] || 0) + 1, LIMITS.count);
    });
    return cleanStep(s);
  }

  /** "todo" | "low" (próba poniżej progu) | "done". */
  function stepStatus(step, threshold) {
    if (!step) return "todo";
    if (step.read) return "done";
    return step.best >= (threshold || 0) ? "done" : "low";
  }

  /** Najtrudniejsze pytania kroku: [{ i, n }], najwięcej błędów najpierw. */
  function hardest(step, max) {
    if (!step || !step.hard) return [];
    return Object.keys(step.hard).map(function (k) { return { i: Number(k), n: step.hard[k] }; })
      .sort(function (a, b) { return b.n - a.n || a.i - b.i; }).slice(0, max || LIMITS.hard);
  }

  /** Podsumowanie; missing — kroki, których nie ma w treściach (nie liczą się). average = null, gdy nie ma jeszcze żadnego wyniku. */
  function summary(assignment, progress, missing) {
    const skip = missing || [];
    const keys = assignment.steps.filter(function (k) { return skip.indexOf(k) === -1; });
    let done = 0, attempts = 0, sum = 0, graded = 0;
    keys.forEach(function (k) {
      const s = progress[k];
      if (stepStatus(s, assignment.threshold) === "done") done++;
      if (s && s.attempts) { attempts += s.attempts; sum += s.best; graded++; }
    });
    return { done: done, total: keys.length, attempts: attempts, average: graded ? Math.round(sum / graded) : null };
  }

  // =====================================================================
  // WYNIK
  // =====================================================================

  /** { assignment, nick, day, steps: { klucz: postęp } } → kod wyniku. */
  function encodeResult(r) {
    const a = assignmentBytes(r.assignment);
    const nick = cleanText(r.nick, LIMITS.nick);
    if (!nick) throw CodeError("input", "Wpisz pseudonim.");
    const nb = utf8(nick);
    let out = varint(a.length).concat(a, [nb.length], nb, two(dayNumber(r.day)));
    r.assignment.steps.forEach(function (k) {
      const s = cleanStep((r.steps || {})[k]);
      if (!s) { out.push(0); return; }
      if (s.read) { out.push(1); return; }
      const hard = hardest(s);
      out = out.concat([2, s.best], varint(s.attempts), varint(s.answered), varint(s.wrong), [hard.length]);
      hard.forEach(function (h) { out = out.concat(varint(h.i), varint(h.n)); });
    });
    return seal("W", out, 4);
  }

  function decodeResult(code) {
    const r = reader(unseal("W", code, 4));
    const assignment = readAssignment(r.take(r.varint(LIMITS.code)));
    const nick = r.text(r.byte(255), LIMITS.nick);
    const day = dayText(r.two());
    const steps = {};
    assignment.steps.forEach(function (k) {
      const kind = r.byte(2);
      if (kind === 0) return;
      if (kind === 1) { steps[k] = { read: true }; return; }
      const s = { best: r.byte(100), attempts: r.varint(LIMITS.count), answered: r.varint(LIMITS.count), wrong: r.varint(LIMITS.count), hard: {} };
      const n = r.byte(LIMITS.hard);
      for (let i = 0; i < n; i++) { const q = r.varint(LIMITS.question); s.hard[q] = r.varint(LIMITS.count); }
      if (!s.attempts || s.wrong > s.answered) throw damaged();
      steps[k] = s;
    });
    if (r.left()) throw damaged();
    assignment.code = encodeAssignment(assignment);
    return { version: VERSION, assignment: assignment, nick: nick, day: day, steps: steps };
  }

  /**
   * Wiele kodów wklejonych naraz (z dowolnym tekstem dookoła):
   * { results, errors: [{ code: początek kodu, message }], duplicates, tooMany, links: liczba wklejonych linków do zadań }.
   */
  function parsePaste(text) {
    const raw = String(text == null ? "" : text);
    const src = raw.slice(0, LIMITS.paste);
    const found = src.match(/W\d{1,2}\.[0-9A-Za-z]+/g) || [];
    const unique = Array.from(new Set(found));
    const out = {
      results: [], errors: [], duplicates: found.length - unique.length,
      tooMany: unique.length > LIMITS.codes || raw.length > LIMITS.paste, links: (src.match(/Z\d{1,2}\.[0-9A-Za-z]{8,}/g) || []).length
    };
    unique.slice(0, LIMITS.codes).forEach(function (code) {
      try { out.results.push(decodeResult(code)); } catch (e) { out.errors.push({ code: code.slice(0, 14) + (code.length > 14 ? "…" : ""), message: e.message }); }
    });
    return out;
  }

  /** Wyniki pogrupowane według zadania, w kolejności wklejenia: [{ assignment, results }]. */
  function groupResults(results) {
    const map = new Map();
    results.forEach(function (r) {
      if (!map.has(r.assignment.code)) map.set(r.assignment.code, { assignment: r.assignment, results: [] });
      map.get(r.assignment.code).results.push(r);
    });
    return Array.from(map.values());
  }

  /** Błędy według tematu: [{ topic, answered, wrong, percent, students }], najwięcej błędów najpierw. topicOf(klucz) → nazwa. */
  function topicErrors(group, topicOf) {
    const map = new Map();
    group.results.forEach(function (r) {
      const seen = new Set();
      group.assignment.steps.forEach(function (k) {
        const s = r.steps[k];
        if (!s || !s.answered) return;
        const t = topicOf(k);
        if (!map.has(t)) map.set(t, { topic: t, answered: 0, wrong: 0, students: 0 });
        const m = map.get(t);
        m.answered += s.answered;
        m.wrong += s.wrong;
        if (s.wrong && !seen.has(t)) { seen.add(t); m.students++; }
      });
    });
    return Array.from(map.values()).filter(function (m) { return m.wrong; })
      .map(function (m) { m.percent = Math.round(100 * m.wrong / m.answered); return m; })
      .sort(function (a, b) { return b.wrong - a.wrong || b.percent - a.percent; });
  }

  /** Najtrudniejsze pytania klasy: [{ key, i, wrong, students }]; najpierw te, które sprawiły kłopot największej liczbie osób. */
  function classHardest(group, max) {
    const map = new Map();
    group.results.forEach(function (r) {
      Object.keys(r.steps).forEach(function (k) {
        hardest(r.steps[k]).forEach(function (h) {
          const id = k + ":" + h.i;
          if (!map.has(id)) map.set(id, { key: k, i: h.i, wrong: 0, students: 0 });
          map.get(id).wrong += h.n;
          map.get(id).students++;
        });
      });
    });
    return Array.from(map.values()).sort(function (a, b) { return b.students - a.students || b.wrong - a.wrong; }).slice(0, max || 10);
  }

  // =====================================================================
  // CSV (Excel z polskimi ustawieniami: średnik, UTF-8 z BOM)
  // =====================================================================

  /**
   * Pole CSV. Arkusz wykonuje jako formułę tekst zaczynający się od = + - @ (także po spacji, tabulatorze i w wersji
   * pełnej szerokości), dlatego taki tekst dostaje na początku apostrof. Liczby z aplikacji zostają liczbami.
   */
  function csvCell(value) {
    if (typeof value === "number" && isFinite(value)) return String(value);
    let s = String(value == null ? "" : value).replace(/[\r\n\t]+/g, " ");
    if (/^[\s\p{C}]*[=+\-@|%＝＋－＠]/u.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  /** Tabela jednego zadania. titleOf(klucz), hardText(wynik) → teksty kolumn. */
  function resultsCsv(group, titleOf, hardText) {
    const a = group.assignment;
    const rows = [["Zadanie", "Pseudonim", "Ostatnia praca", "Po terminie", "Zrobione", "Wszystkie", "Średni wynik %", "Próby"]
      .concat(a.steps.map(function (k) { return titleOf(k) + " (%)"; }), ["Najtrudniejsze pytania"])];
    group.results.forEach(function (r) {
      const s = summary(a, r.steps);
      rows.push([a.title, r.nick, r.day || "", isLate(r) ? "tak" : "nie", s.done, s.total, s.average === null ? "" : s.average, s.attempts]
        .concat(a.steps.map(function (k) { const x = r.steps[k]; return !x ? "" : x.read ? "przeczytane" : x.best; }), [hardText(r)]));
    });
    return "\ufeff" + rows.map(function (row) { return row.map(csvCell).join(";"); }).join("\r\n") + "\r\n";
  }

  function isLate(r) { return !!(r.assignment.due && r.day && r.day > r.assignment.due); }

  // =====================================================================
  // TREŚCI → KATALOG I PYTANIA
  // =====================================================================

  /**
   * Lista wszystkiego, co można zadać: [{ key, kind, id, title, level, sub, topic, href }].
   * src: { pages: ELM.NIEZBEDNIK.index, sets: ELM.CWICZENIA.sets, exams: ELM.EXAM_REGISTRY, c1: ELM.C1.manifest, trail: ELM.SZLAK, decks: ELM.FISZKI_INDEX.decks }
   */
  function buildCatalog(src) {
    const out = [];
    const topicTitle = {};
    function add(kind, id, o) { out.push(Object.assign({ key: stepKey(kind, id), kind: kind, id: id, level: "", sub: "" }, o)); }
    const cats = src.pages.categories || {};
    src.pages.levels.forEach(function (lvl) {
      lvl.items.forEach(function (it) {
        topicTitle[it.id] = it.title || it.label;
        add("l", it.id, { title: it.title || it.label, level: lvl.level, sub: cats[it.category] || "", topic: it.title || it.label, file: it.file, href: "#/" + it.file.replace(/\.md$/, "") });
      });
    });
    const examLabel = {};
    (src.exams.exams || []).forEach(function (e) { examLabel[e.id] = e.label; });
    Object.keys(src.sets).forEach(function (id) {
      const s = src.sets[id];
      const group = [examLabel[s.exam], s.group].filter(Boolean).join(", ");
      add("s", id, { title: s.title, level: s.level, sub: group || "Zadania do tematu", topic: topicTitle[s.topic] || group || s.title, count: s.count, href: "#/cwiczenia/zestaw/" + id });
    });
    (src.c1.sections || []).forEach(function (sec) {
      (sec.exerciseGroups || []).forEach(function (g) {
        g.sets.forEach(function (s) { add("u", s.id, { title: s.label, level: "C1", sub: "Certyfikat C1, Use of English " + g.label, topic: "Use of English " + g.label, exam: "certyfikat-c1" }); });
      });
    });
    const LEVEL = { "certyfikat-b2": "B2", "matura-podstawowa": "B1", "matura-rozszerzona": "B2" };
    Object.keys(src.exams.sets || {}).forEach(function (id) {
      const s = src.exams.sets[id];
      if (s.format === "c1") add("u", id, { title: s.label, level: LEVEL[s.exam] || "", sub: examLabel[s.exam] + ", " + s.group, topic: examLabel[s.exam] + ", " + s.group, exam: s.exam });
    });
    src.trail.levels.forEach(function (lv) {
      lv.units.forEach(function (u) {
        u.stops.forEach(function (st) {
          if (st.quiz) add("q", st.quiz, { title: "Quiz: " + st.title, level: lv.level, sub: "Szlak, " + u.title, topic: st.title, stop: st.id, count: 4 });
        });
      });
    });
    src.decks.forEach(function (d) {
      add("d", d.id, { title: d.title, level: String(d.level || "").replace("-", "–"), sub: "Fiszki", topic: "Fiszki: " + d.title, count: d.count, href: "#/powtorki/talie/talia/" + d.id });
    });
    return out;
  }

  /** Karty talii jako zadania silnika. Karty „basic” (bez wzorca do wpisania) to wybór z czterech tyłów tej samej talii. */
  function deckItems(deck) {
    const basic = deck.cards.filter(function (c) { return c.type === "basic"; });
    const stride = [7, 5, 3, 1].find(function (n) { return n === 1 || basic.length % n; }); // względnie pierwszy z liczbą kart: przejdzie przez wszystkie
    return deck.cards.map(function (c) {
      const base = { id: c.id, topic: null, level: /^[ABC][12]$/.test(c.level || "") ? c.level : null, tags: [], explanation: c.note || "" };
      if (c.type === "basic") {
        const at = basic.indexOf(c);
        const options = [c.back];
        for (let k = 1; k < basic.length && options.length < 4; k++) {
          const other = basic[(at + k * stride) % basic.length].back;
          if (options.indexOf(other) === -1) options.push(other);
        }
        return Object.assign(base, { type: "multiple-choice", kind: "form", prompt: c.front, options: options, correct: 0 });
      }
      if (c.type === "cloze") {
        const m = /^([\s\S]*?)\{\{([^{}]*)\}\}([\s\S]*)$/.exec(c.text) || ["", c.text + " ", "", ""];
        return Object.assign(base, { type: "short-answer", context: c.hint || "", prompt: m[1] + "___" + m[3], accepted: m[2].split("|").map(function (x) { return x.trim(); }) });
      }
      return Object.assign(base, { type: "short-answer", context: c.hint || "", prompt: c.front + ": ___", accepted: c.accepted });
    });
  }

  /** Zestaw Use of English w formacie Certyfikatu C1 jako zadania silnika: { items, passage }. */
  function uoeItems(ex, level) {
    const id = function (n) { return ex.id + "-" + String(n).padStart(2, "0"); };
    const base = function (n, x) { return { id: id(n), topic: null, level: level || null, tags: [], explanation: x.explanation || "" }; };
    if (ex.type === "transformation") {
      return {
        passage: null, items: ex.items.map(function (it) {
          return Object.assign(base(it.n, it), { type: "transformation", source: it.first, keyword: it.keyword, before: it.before || "", after: it.after || "", answers: [it.model], parts: it.parts, wordLimit: ex.wordLimit || [3, 6] });
        })
      };
    }
    const sentences = String(ex.text).match(/[^.!?]+[.!?]+['’”]?|[^.!?]+$/g) || [String(ex.text)];
    return {
      passage: String(ex.text).replace(/\{\{(\d+)\}\}/g, "**($1)** ……"),
      items: ex.gaps.map(function (g) {
        const mark = "{{" + g.n + "}}";
        const hit = (sentences.find(function (s) { return s.indexOf(mark) !== -1; }) || String(ex.text)).trim();
        const prompt = "(" + g.n + ") " + hit.replace(mark, "___").replace(/\{\{\d+\}\}/g, "…") + (g.stem ? " (" + g.stem + ")" : "");
        if (!g.options) return Object.assign(base(g.n, g), { type: "short-answer", prompt: prompt, accepted: g.accept.map(function (a) { return a.toLowerCase(); }) });
        const letters = Object.keys(g.options);
        return Object.assign(base(g.n, g), { type: "multiple-choice", kind: "form", prompt: prompt, options: letters.map(function (l) { return g.options[l]; }), correct: letters.indexOf(g.answer) });
      })
    };
  }

  /** Talia na jedną próbę: najwyżej max kart, najpierw te jeszcze nieprzećwiczone w tej sesji przeglądarki (seen: Set nr kart). */
  function pickCards(count, max, seen, rng) {
    const all = Array.from({ length: count }, function (_, i) { return { i: i, w: (seen.has(i) ? 1 : 0) + rng() * 0.9 }; });
    return all.sort(function (a, b) { return a.w - b.w; }).slice(0, max).map(function (x) { return x.i; });
  }

  // =====================================================================
  // SLAJDY (tryb lekcji)
  // =====================================================================

  /** Strona niezbędnika (bloki z ELM.markdown.parse) → slajdy po sekcjach ##; „Odpowiedzi” to ukryta część poprzedniego slajdu. */
  function pageSlides(blocks) {
    const slides = [];
    let cur = { title: "", blocks: [], answer: null }, target = cur.blocks;
    blocks.forEach(function (b) {
      if (b.type === "heading" && b.level === 1) return;
      if (b.type === "heading" && b.level === 2) {
        if (/^(przykładowe )?odpowiedzi$/i.test(b.text.trim()) && (cur.blocks.length || cur.title)) { target = cur.answer = []; return; }
        if (cur.blocks.length || cur.title) slides.push(cur);
        cur = { title: b.text, blocks: [], answer: null };
        target = cur.blocks;
        return;
      }
      target.push(b);
    });
    if (cur.blocks.length || cur.title) slides.push(cur);
    return slides;
  }

  /** Tasuje, ale nigdy nie zostawia kolejności wyjściowej, bo na slajdzie zdradzałaby odpowiedź. */
  function mixed(list, shuffle) {
    const same = function (l) { return l.every(function (x, i) { return x === list[i]; }); };
    let out = shuffle(list);
    for (let tries = 0; tries < 20 && same(out); tries++) out = shuffle(list);
    return same(out) ? list.slice(1).concat(list.slice(0, 1)) : out;
  }

  /** Zadanie silnika → { ask, note?, lines?, options?, correct?, keyword?, script?, answer }. answer: pełna odpowiedź z ELM.exercises.modelAnswer. shuffle(lista) → kopia w losowej kolejności. */
  function questionSlide(item, answer, shuffle) {
    const s = { ask: "", answer: answer, explanation: item.explanation || "", script: item.kind === "listening" && item.script || "" };
    if (item.type === "multiple-choice") {
      s.ask = item.prompt || "";
      const order = item.fixedOrder ? item.options.map(function (_, i) { return i; }) : shuffle(item.options.map(function (_, i) { return i; }));
      s.options = order.map(function (i) { return item.options[i]; });
      s.correct = order.indexOf(item.correct);
    } else if (item.type === "reorder") {
      s.note = "Ułóż zdanie";
      s.ask = item.context || "";
      s.lines = [mixed(String(item.answers[0]).replace(/[.?!]+$/, "").split(/\s+/).concat(item.extraTokens || []), shuffle).join("  /  ")];
    } else if (item.type === "find-error") {
      s.note = "Znajdź błąd";
      s.ask = item.tokens.join(" ");
    } else if (item.type === "gap-fill") {
      s.note = item.context || "Uzupełnij luki";
      s.ask = String(item.text).replace(/\{\{\d+\}\}/g, "_____");
      s.lines = item.gaps.map(function (g, i) { return g.hint ? "Luka " + (i + 1) + ": " + g.hint : ""; }).filter(Boolean);
    } else if (item.type === "match") {
      s.ask = item.prompt || "Dopasuj pary";
      s.columns = [item.pairs.map(function (p) { return p[0]; }), mixed(item.pairs.map(function (p) { return p[1]; }).concat(item.extraRight || []), shuffle)];
    } else if (item.type === "transformation") {
      if (Array.isArray(item.wordLimit)) s.note = "Od " + item.wordLimit[0] + " do " + item.wordLimit[1] + " wyrazów, razem z podanym";
      s.ask = item.source;
      s.keyword = String(item.keyword).toUpperCase();
      s.lines = [[item.before, "_____", item.after].filter(Boolean).join(" ")];
    } else if (item.type === "translate") {
      s.note = "Przetłumacz na angielski";
      s.ask = item.source;
    } else if (item.type === "dictation") {
      s.note = "Dyktando";
      s.ask = "Posłuchaj i zapisz zdanie.";
      s.script = item.text;
    } else {
      s.note = item.context || "";
      s.ask = String(item.prompt || "").replace("___", "_____");
    }
    return s;
  }

  ELM.zadaniaLogic = {
    VERSION: VERSION, LIMITS: LIMITS, KINDS: KINDS,
    cleanText: cleanText, stepKey: stepKey,
    encodeAssignment: encodeAssignment, decodeAssignment: decodeAssignment, findAssignmentCode: findAssignmentCode,
    encodeResult: encodeResult, decodeResult: decodeResult, parsePaste: parsePaste, groupResults: groupResults,
    addAttempt: addAttempt, cleanStep: cleanStep, stepStatus: stepStatus, hardest: hardest, summary: summary, isLate: isLate,
    topicErrors: topicErrors, classHardest: classHardest, csvCell: csvCell, resultsCsv: resultsCsv,
    buildCatalog: buildCatalog, deckItems: deckItems, uoeItems: uoeItems, pickCards: pickCards, pageSlides: pageSlides, questionSlide: questionSlide
  };
})(window.ELM);
