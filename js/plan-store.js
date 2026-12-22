/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * plan-store.js — zapis planu na urządzeniu i dostawca płatności.
 *
 * Gdy plany są wyłączone (dziś zawsze, poza ?plany=demo na localhost), plik niczego nie czyta ani nie zapisuje.
 *
 *   elm_plan_v1       kopia stanu z serwera (dopiero po włączeniu planów)
 *   elm_plan_demo_v1  osobny zapis trybu demo, żeby próby nigdy nie udawały prawdziwego planu
 *
 * Plan nie jest danymi ucznia: nie ma go w eksporcie, a import go nie zmienia. Uszkodzony zapis = plan free;
 * oryginał trafia do <klucz>_corrupt_backup, a innych kluczy ten plik nie dotyka.
 *
 * Dostawca płatności (interfejs; wszystkie metody zwracają Promise):
 *   getStatus()              → zapis planu (kształt z js/plan-logic.js) albo null
 *   startCheckout({ plan })  → { kind: "done" } albo { kind: "redirect", url }
 *   openPortal()             → { kind: "inline" } (obsługa na stronie „Mój plan”) albo { kind: "redirect", url }
 * Teraz istnieje tylko dostawca udawany (demo). Bez pieniędzy, kluczy API i połączeń z siecią.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const KEY = "elm_plan_v1";
  const DEMO_KEY = "elm_plan_demo_v1";
  const P = ELM.plan;

  const demo = P.isDemo(window.location);
  const enabled = P.PLANS_ENABLED || demo;
  const key = demo ? DEMO_KEY : KEY;

  let memory = null;
  let clockShift = 0; // tylko demo: przesunięcie zegara (ms), do odświeżenia strony

  function now() { return Date.now() + clockShift; }

  function record() {
    if (!enabled) return P.emptyRecord();
    if (memory) return memory;
    let raw = null, clean = null;
    try { raw = window.localStorage.getItem(key); } catch (e) { raw = null; }
    if (raw) {
      try { clean = P.sanitize(JSON.parse(raw)); } catch (e) { clean = null; }
      if (!clean) { try { window.localStorage.setItem(key + "_corrupt_backup", raw); } catch (e) { /* brak miejsca: trudno */ } }
    }
    memory = clean || P.emptyRecord();
    return memory;
  }

  function save(rec) {
    if (!enabled) return;
    memory = P.sanitize(rec) || P.emptyRecord();
    try { window.localStorage.setItem(key, JSON.stringify(memory)); } catch (e) { /* zapis planu nie jest niezbędny */ }
  }

  function status() { return P.resolve(record(), now()); }

  /** P.can z bieżącym zapisem i czasem; extra: { used, mine, inSession }. */
  function can(feature, extra) {
    return P.can(feature, Object.assign({}, extra, { enabled: enabled, record: enabled ? record() : null, now: now() }));
  }

  // =====================================================================
  // DOSTAWCA PŁATNOŚCI
  // =====================================================================

  const noProvider = {
    getStatus: function () { return Promise.resolve(null); },
    startCheckout: function () { return Promise.reject(new Error("Płatności nie są włączone.")); },
    openPortal: function () { return Promise.reject(new Error("Płatności nie są włączone.")); }
  };

  /** Dostawca udawany: zamiast operatora i webhooka od razu stosuje zdarzenia z P.next(). */
  function createFakeProvider() {
    const PERIOD = 30 * P.DAY; // długość okresu tylko na potrzeby demo
    let n = 0;
    function emit(type, plan) {
      const at = now();
      const cur = record();
      n++;
      save(P.next(cur, { id: "demo-" + at + "-" + n, type: type, at: at, plan: plan || (cur.plan !== "free" ? cur.plan : "plus"), periodEnd: at + PERIOD }));
      return Promise.resolve(record());
    }
    return {
      fake: true,
      emit: emit,
      getStatus: function () { return Promise.resolve(record()); },
      startCheckout: function (o) { return emit("payment_succeeded", o && o.plan).then(function () { return { kind: "done" }; }); },
      openPortal: function () { return Promise.resolve({ kind: "inline" }); }
    };
  }

  const provider = demo ? createFakeProvider() : noProvider;

  /** Pobiera stan od dostawcy. Błąd sieci albo brak odpowiedzi zostawia ostatni znany stan. */
  function refresh() {
    if (!enabled) return Promise.resolve(false);
    return provider.getStatus().then(function (rec) {
      const clean = P.sanitize(rec);
      if (clean) save(clean);
      return !!clean;
    }, function () { return false; });
  }

  // =====================================================================
  // STEROWANIE DEMO
  // =====================================================================

  function shiftClock(days) { if (demo) clockShift += days * P.DAY; }
  function resetDemo() {
    if (!demo) return;
    clockShift = 0;
    memory = null;
    try { window.localStorage.removeItem(DEMO_KEY); window.localStorage.removeItem(DEMO_KEY + "_corrupt_backup"); } catch (e) { /* brak dostępu */ }
  }

  ELM.planStore = {
    KEY: KEY, DEMO_KEY: DEMO_KEY, demo: demo, enabled: enabled, provider: provider,
    now: now, record: record, status: status, can: can, refresh: refresh,
    shiftClock: shiftClock, resetDemo: resetDemo
  };
})(window.ELM);
