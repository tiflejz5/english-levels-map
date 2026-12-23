/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * paszport-logic.js — stemple, wyprawa tygodnia, powrót po przerwie i kapsuła czasu (spec v11 17, sekcje 3–8).
 * Czyste funkcje bez DOM, localStorage i zegara: dzień („RRRR-MM-DD”) zawsze jest parametrem. Testy: tools/testy.js.
 *
 *   STEMPLE   zdobyte(trail, state, passed, exams, today) → [{ id, at, strength }]   co należy się za obecny postęp
 *             dopisz(rec, zdobyte, today) → { rec, fresh, first }   stempli tylko przybywa; first: jednorazowe nadanie
 *             blaknie(stamp, today), odswiez(stamp, dobre, wszystkie, today)
 *             kandydaci(rec, trail, today), propozycja(rec, trail, today)   najwyżej jedna dziennie
 *   WYPRAWA   tydzien(cur, today, info), wybierz(cur, kind, left), postep(cur, done), domyslna(minuty)
 *   POWRÓT    poPrzerwie(days, today), porcja(days, today)
 *   MAGAZYNY  sanitizePaszport, sanitizeWyprawa, sanitizeKapsula: zły format albo wersja → wyjątek
 *
 * Identyfikatory stempli: „a1-u1” (odcinek), „kraina-a1” (test końcowy), „egzamin-<id>” (wszystkie zestawy modułu).
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const VERSION = 1;
  const FRESH_DAYS = [3, 7, 21, 60, 120]; // tyle dni po odświeżeniu stempel jest wyraźny (strength 0–4)
  const REFRESH_SIZE = 6;
  const REFRESH_PASS = 4;
  const BREAK_DAYS = 4;       // tyle pełnych dni bez nauki to przerwa
  const PORTION = 15;         // po przerwie: najwyżej tyle zaległych powtórek dziennie…
  const PORTION_DAYS = 14;    // …przez tyle dni od powrotu
  const TEXT_MAX = 1500;
  const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const KINDS = {
    spacer: { name: "Spacer", stops: 2, sessions: 2 },
    wycieczka: { name: "Wycieczka", stops: 4, sessions: 3 },
    wyprawa: { name: "Wyprawa", stops: 6, sessions: 5 }
  };
  const TOPICS = {
    A1: { title: "Mój dzień", ask: "Napisz 3 zdania o swoim dniu.", end: "na końcu Polany" },
    A2: { title: "Ostatni weekend", ask: "Napisz 3 zdania o ostatnim weekendzie.", end: "na końcu Lasu" },
    B1: { title: "Moje plany", ask: "Napisz 3 zdania o swoich planach.", end: "na końcu Wzgórz" },
    B2: { title: "Praca zdalna", ask: "Napisz 3 zdania: co myślisz o pracy zdalnej?", end: "na końcu Jeziora" },
    C1: { title: "List do siebie za rok", ask: "Napisz krótki list do siebie za rok.", end: "na końcu Gór" },
    C2: { title: "Ulubiona książka", ask: "Napisz krótką recenzję ulubionej książki.", end: "na Szczycie" }
  };

  function learn() { return ELM.learn; }
  function isDay(d) { return learn().isDay(d); }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function count(n) { return Math.max(0, Math.floor(Number(n) || 0)); }

  /** Dzień kalendarzowy (czas lokalny) z zapisu ISO albo "". */
  function localDay(iso) {
    const d = new Date(iso);
    if (!iso || isNaN(d)) return "";
    const two = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
  }

  // =====================================================================
  // STEMPLE
  // =====================================================================

  function emptyPaszport() { return { version: VERSION, since: null, stamps: {}, offer: null, news: 0, sound: false }; }

  function units(trail) {
    const out = [], byId = {};
    trail.nodes.forEach(function (n) {
      if (!byId[n.unitId]) out.push(byId[n.unitId] = { id: n.unitId, title: n.unitTitle, level: n.level, levelIndex: n.levelIndex, lessons: [], review: null });
      if (n.type === "lesson") byId[n.unitId].lessons.push(n); else byId[n.unitId].review = n.id;
    });
    return out;
  }
  function unitDone(u) { return u.lessons.length > 0 && u.lessons.every(function (n) { return n.status === "done"; }); }

  /** Kraina przed punktem startu, w której nie wszystko jest zaliczone. */
  function pominieta(trail, level) {
    const lessons = trail.nodes.filter(function (n) { return n.type === "lesson" && n.level === level; });
    return LEVELS.indexOf(level) < trail.startIndex && lessons.some(function (n) { return n.status !== "done"; });
  }

  /**
   * passed: { A1: dzień } zaliczone testy końcowe; exams: [{ id, done, at }] moduły egzaminów z wszystkimi zestawami.
   * at to dzień ostatniego przystanku odcinka (gdy zapis go zna), żeby stary postęp nie wyglądał na dzisiejszy.
   */
  function zdobyte(trail, state, passed, exams, today) {
    const out = [];
    units(trail).filter(unitDone).forEach(function (u) {
      const last = u.lessons.reduce(function (m, n) { const d = state.stops[n.id] ? localDay(state.stops[n.id].at) : ""; return d > m ? d : m; }, "");
      out.push({ id: u.id, at: last && last <= today ? last : today });
    });
    LEVELS.forEach(function (l) { if (passed[l]) out.push({ id: "kraina-" + l.toLowerCase(), at: isDay(passed[l]) ? passed[l] : today }); });
    (exams || []).forEach(function (e) { if (e.done) out.push({ id: "egzamin-" + e.id, at: isDay(e.at) ? e.at : today }); });
    return out;
  }

  /**
   * Dopisuje brakujące stemple. Istniejących nie rusza i żadnego nie usuwa, nawet gdy uczeń cofnie „Umiem”.
   * Kolor liczy się od dnia nadania: stary postęp nie zaczyna od wyblakłego paszportu.
   */
  function dopisz(rec, earned, today) {
    const out = copy(rec), fresh = [];
    const first = !out.since;
    if (first) out.since = today;
    earned.forEach(function (e) {
      if (out.stamps[e.id]) return;
      out.stamps[e.id] = { at: e.at, lastAt: today, strength: 0 };
      fresh.push(e.id);
    });
    if (first) out.news = fresh.length;
    return { rec: out, fresh: fresh, first: first };
  }

  function blaknie(stamp, today) { return learn().diffDays(stamp.lastAt, today) > FRESH_DAYS[stamp.strength]; }

  /** Pierwszy dzień, w którym stempel blaknie. */
  function blaknieOd(stamp) { return learn().addDays(stamp.lastAt, FRESH_DAYS[stamp.strength] + 1); }

  /**
   * Po „Odśwież stempel”: kolor wraca zawsze. Od 4 dobrych z 6 rośnie też strength, ale tylko gdy stempel już zblakł:
   * kilka powtórek jednego dnia nie znaczy, że uczeń pamięta dłużej.
   */
  function odswiez(stamp, good, total, today) {
    const ok = total > 0 && good >= Math.ceil(REFRESH_PASS / REFRESH_SIZE * total);
    return { at: stamp.at, lastAt: today, strength: ok && blaknie(stamp, today) ? Math.min(FRESH_DAYS.length - 1, stamp.strength + 1) : stamp.strength };
  }

  /** Blaknące stemple odcinków, najdłużej czekające pierwsze. Krainy pominięte testem nie blakną. */
  function kandydaci(rec, trail, today) {
    return units(trail).filter(function (u) {
      const s = rec.stamps[u.id];
      return s && blaknie(s, today) && !pominieta(trail, u.level);
    }).sort(function (a, b) {
      const x = blaknieOd(rec.stamps[a.id]), y = blaknieOd(rec.stamps[b.id]);
      return x < y ? -1 : x > y ? 1 : 0;
    });
  }

  /** Propozycja na dziś: { offer: { day, id, done } | null, unit }. Raz ustalona nie zmienia się do końca dnia. */
  function propozycja(rec, trail, today) {
    let offer = rec.offer && rec.offer.day === today ? rec.offer : null;
    if (!offer) {
      const next = kandydaci(rec, trail, today)[0];
      offer = next ? { day: today, id: next.id, done: false } : null;
    }
    return { offer: offer, unit: offer ? units(trail).find(function (u) { return u.id === offer.id; }) || null : null };
  }

  // =====================================================================
  // WYPRAWA TYGODNIA
  // =====================================================================

  function emptyWyprawa() { return { version: VERSION, current: null, cards: [] }; }

  function domyslna(minutes) { return minutes >= 20 ? "wyprawa" : minutes >= 10 ? "wycieczka" : "spacer"; }

  /**
   * Wpis bieżącego tygodnia (nowy tydzień = nowy, bez śladu po nieukończonej). stopsBefore: przystanki zaliczone
   * przed tym poniedziałkiem, żeby nauka sprzed wyboru też się liczyła.
   */
  function tydzien(cur, today, stopsBefore) {
    const week = learn().mondayOf(today);
    if (cur && cur.week === week) return cur;
    return { week: week, kind: null, base: count(stopsBefore), stops: 0, sessions: 0, done: null };
  }

  /** left: ile przystanków zostało na Szlaku. Na końcu drogi cel nie może być większy niż to, co jest do zrobienia. */
  function wybierz(cur, kind, left) {
    if (!KINDS[kind]) return cur;
    return Object.assign({}, cur, { kind: kind, stops: Math.min(KINDS[kind].stops, count(left)) });
  }

  /** doneStops: zaliczone przystanki razem. finished: właśnie teraz osiągnięty cel. */
  function postep(cur, doneStops) {
    const k = KINDS[cur.kind];
    if (!k) return null;
    const have = { stops: Math.max(0, count(doneStops) - cur.base), sessions: cur.sessions };
    const complete = !!cur.done || (have.stops >= cur.stops && have.sessions >= k.sessions);
    return {
      name: k.name, complete: complete, finished: complete && !cur.done,
      stops: { done: cur.done ? cur.stops : Math.min(have.stops, cur.stops), total: cur.stops },
      sessions: { done: cur.done ? k.sessions : Math.min(have.sessions, k.sessions), total: k.sessions }
    };
  }

  // =====================================================================
  // POWRÓT PO PRZERWIE
  // =====================================================================

  /** Co najmniej 4 pełne dni bez nauki przed dzisiejszym, a dziś jeszcze nic. */
  function poPrzerwie(days, today) {
    const last = (days || []).filter(function (d) { return isDay(d) && d <= today; }).sort().pop();
    return !!last && learn().diffDays(last, today) - 1 >= BREAK_DAYS;
  }

  /** Dzienny limit zaległych powtórek w dniu powrotu i przez dwa tygodnie po nim albo null (bez limitu). */
  function porcja(days, today) {
    const list = (days || []).filter(function (d) { return isDay(d) && d <= today; }).sort();
    if (poPrzerwie(list, today)) return PORTION;
    for (let i = list.length - 1; i > 0; i--) {
      if (learn().diffDays(list[i], today) >= PORTION_DAYS) break;
      if (learn().diffDays(list[i - 1], list[i]) - 1 >= BREAK_DAYS) return PORTION;
    }
    return null;
  }

  // =====================================================================
  // MAGAZYNY
  // =====================================================================

  function plain(x) { return !!x && typeof x === "object" && !Array.isArray(x); }
  function check(raw, name) {
    if (!plain(raw)) throw new Error("Nieprawidłowy format danych: " + name + ".");
    if (raw.version !== VERSION) throw new Error("Nieobsługiwana wersja danych: " + name + " (" + raw.version + ").");
  }
  const STAMP_ID = /^(?:[abc][12]-u\d{1,2}|kraina-[abc][12]|egzamin-[a-z0-9-]{1,40})$/;
  const STOP_ID = /^[abc][12]-\d{1,3}$/;

  function sanitizePaszport(raw) {
    check(raw, "Paszport");
    const out = emptyPaszport();
    if (isDay(raw.since)) out.since = raw.since;
    if (plain(raw.stamps)) Object.keys(raw.stamps).slice(0, 200).forEach(function (id) {
      const s = raw.stamps[id];
      if (!STAMP_ID.test(id) || !plain(s) || !isDay(s.at)) return;
      out.stamps[id] = { at: s.at, lastAt: isDay(s.lastAt) ? s.lastAt : s.at, strength: Math.min(FRESH_DAYS.length - 1, count(s.strength)) };
    });
    if (plain(raw.offer) && isDay(raw.offer.day) && STAMP_ID.test(raw.offer.id)) out.offer = { day: raw.offer.day, id: raw.offer.id, done: raw.offer.done === true };
    out.news = Math.min(200, count(raw.news));
    out.sound = raw.sound === true;
    return out;
  }

  function monday(d) { return isDay(d) && learn().mondayOf(d) === d; }

  function sanitizeWyprawa(raw) {
    check(raw, "Wyprawa");
    const out = emptyWyprawa(), c = raw.current;
    if (plain(c) && monday(c.week)) out.current = {
      week: c.week, kind: typeof c.kind === "string" && Object.prototype.hasOwnProperty.call(KINDS, c.kind) ? c.kind : null,
      base: Math.min(1000, count(c.base)), stops: Math.min(6, count(c.stops)), sessions: Math.min(100, count(c.sessions)), done: isDay(c.done) ? c.done : null
    };
    (Array.isArray(raw.cards) ? raw.cards : []).slice(-300).forEach(function (x) {
      if (!plain(x) || !monday(x.week) || !isDay(x.at) || LEVELS.indexOf(x.level) === -1 || !Object.prototype.hasOwnProperty.call(KINDS, String(x.kind))) return;
      out.cards.push({ week: x.week, kind: x.kind, at: x.at, level: x.level, stops: (Array.isArray(x.stops) ? x.stops : []).filter(function (s) { return typeof s === "string" && STOP_ID.test(s); }).slice(0, 12) });
    });
    return out;
  }

  function emptyKapsula() { return { version: VERSION, lands: {} }; }

  function sanitizeKapsula(raw) {
    check(raw, "Kapsuła czasu");
    const out = emptyKapsula();
    if (plain(raw.lands)) LEVELS.forEach(function (l) {
      const x = raw.lands[l];
      if (!plain(x)) return;
      const rec = {};
      ["start", "end"].forEach(function (k) {
        if (plain(x[k]) && typeof x[k].text === "string" && x[k].text.trim() && isDay(x[k].at)) rec[k] = { text: x[k].text.slice(0, TEXT_MAX), at: x[k].at };
      });
      if (x.skipped === true) rec.skipped = true;
      if (Object.keys(rec).length) out.lands[l] = rec;
    });
    return out;
  }

  ELM.paszportLogic = {
    FRESH_DAYS: FRESH_DAYS, REFRESH_SIZE: REFRESH_SIZE, REFRESH_PASS: REFRESH_PASS, PORTION: PORTION, TEXT_MAX: TEXT_MAX, KINDS: KINDS, TOPICS: TOPICS, LEVELS: LEVELS,
    localDay: localDay, units: units, unitDone: unitDone, pominieta: pominieta, zdobyte: zdobyte, dopisz: dopisz, blaknie: blaknie, blaknieOd: blaknieOd,
    odswiez: odswiez, kandydaci: kandydaci, propozycja: propozycja,
    domyslna: domyslna, tydzien: tydzien, wybierz: wybierz, postep: postep, poPrzerwie: poPrzerwie, porcja: porcja,
    emptyPaszport: emptyPaszport, sanitizePaszport: sanitizePaszport, emptyWyprawa: emptyWyprawa, sanitizeWyprawa: sanitizeWyprawa,
    emptyKapsula: emptyKapsula, sanitizeKapsula: sanitizeKapsula
  };
})(window.ELM);
