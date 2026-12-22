/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * plan-logic.js — czysta logika planów (bez DOM, localStorage i zegara; testy w tools/testy.js).
 *
 * DZIŚ NIC NIE SPRZEDAJEMY: PLANS_ENABLED = false, więc can() zawsze pozwala.
 * To nie jest zabezpieczenie treści (są publiczne), tylko sterowanie tym, co pokazuje interfejs.
 * Co jest potrzebne do prawdziwej sprzedaży: docs/subskrypcja/PLAN.md.
 *
 *   ELM.plan.can(funkcja, kontekst) → { allowed, reason, limit, used }
 *     kontekst: record    zapis planu (patrz niżej); brak albo uszkodzony = plan free
 *               now       czas w ms (zawsze argument, nigdy Date.now() w tym pliku)
 *               used      ile INNYCH rzeczy z limitu uczeń już zaczął (np. zestawów tego egzaminu)
 *               mine      ta rzecz jest już zaczęta przez ucznia (wynik, szkic) → zawsze dostępna
 *               inSession sesja już trwa → nie przerywamy jej
 *               enabled   nadpisuje PLANS_ENABLED (tryb demo, testy)
 *     reason:   "off" | "own-data" | "session" | "mine" | "plan" | "free-limit" (wolno)
 *               "unknown" (nieznana funkcja: wolno, bo literówka w kodzie nie może blokować ucznia; serwer ma odmawiać)
 *               "limit" | "upgrade" (nie wolno)
 *
 *   Zapis planu: { version: 1, plan, status, periodEnd, pastDueSince, trial, trialUsed, lastEventAt, seen }
 *     periodEnd    koniec opłaconego okresu albo okresu próbnego (ms); dokładnie w tej chwili okres już nie trwa
 *     pastDueSince od kiedy płatność jest zaległa (ms)
 *     lastEventAt, seen — odporność na powtórzone i spóźnione zdarzenia
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  // Główny przełącznik. Nie włączaj, dopóki nie są gotowe wszystkie kroki z docs/subskrypcja/PLAN.md.
  const PLANS_ENABLED = false;

  const DAY = 86400000;
  const GRACE_DAYS = 7;
  const SEEN_MAX = 100;
  const STATUSES = ["none", "trial", "active", "past_due", "canceled", "expired"];

  // =====================================================================
  // KONFIGURACJA (propozycja podziału; zmieniaj tylko tutaj)
  // =====================================================================

  // price: null = „do ustalenia”. Kwot nie wpisujemy, dopóki nie ma decyzji.
  const PLANS = {
    free: { name: "Free", lead: "Cała nauka od A1 do C2, bez opłat.", price: null, free: true },
    plus: { name: "Plus", lead: "Pełne przygotowanie do egzaminów i dokładne statystyki.", price: null },
    teacher: { name: "Teacher", lead: "Wszystko z Plus i narzędzia dla nauczyciela.", price: null }
  };
  const PLAN_IDS = ["free", "plus", "teacher"];

  const ALL = ["free", "plus", "teacher"];
  const PAID = ["plus", "teacher"];

  /*
   * Słownik funkcji: klucz → { name, plans, limit }.
   *   plans  plany, w których funkcja jest dostępna
   *   limit  { <plan>: liczba } na jeden egzamin; brak planu w limit = bez limitu
   *   own    dane ucznia: dostępne zawsze, w każdym planie i stanie
   *   ready  false = funkcji jeszcze nie ma w aplikacji
   */
  const FEATURES = {
    lessons: { name: "Wszystkie lekcje A1–C2", plans: ALL },
    trail: { name: "Szlak nauki", plans: ALL },
    levelTest: { name: "Test poziomu", plans: ALL },
    flashcards: { name: "Fiszki", plans: ALL },
    examSets: { name: "Zestawy egzaminacyjne", plans: ALL, limit: { free: 1 } },
    examTrainers: { name: "Trenerzy pisania i mówienia", plans: ALL, limit: { free: 1 } },
    finalTests: { name: "Testy końcowe poziomów", plans: PAID },
    fullStats: { name: "Pełne statystyki", plans: PAID },
    sync: { name: "Synchronizacja urządzeń", plans: PAID, ready: false },
    classes: { name: "Klasy", plans: ["teacher"], ready: false },
    assignments: { name: "Przypisywanie zadań", plans: ["teacher"], ready: false },
    studentProgress: { name: "Podgląd postępów uczniów", plans: ["teacher"], ready: false },
    notes: { name: "Moje notatki", plans: ALL, own: true },
    words: { name: "Moje słowa", plans: ALL, own: true },
    journal: { name: "Dziennik błędów", plans: ALL, own: true },
    reviews: { name: "Powtórki kart, które już masz", plans: ALL, own: true },
    dataExport: { name: "Eksport danych", plans: ALL, own: true }
  };

  // =====================================================================
  // ZAPIS PLANU
  // =====================================================================

  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
  function isTime(v) { return typeof v === "number" && isFinite(v) && v > 0; }

  function emptyRecord() {
    return { version: 1, plan: "free", status: "none", periodEnd: null, pastDueSince: null, trial: false, trialUsed: false, lastEventAt: null, seen: [] };
  }

  /** Poprawny zapis albo null, gdy jest uszkodzony (wtedy obowiązuje free). */
  function sanitize(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.version !== 1) return null;
    if (STATUSES.indexOf(raw.status) === -1 || PLAN_IDS.indexOf(raw.plan) === -1) return null;
    const out = emptyRecord();
    out.plan = raw.plan;
    out.status = raw.status;
    out.periodEnd = isTime(raw.periodEnd) ? raw.periodEnd : null;
    out.pastDueSince = isTime(raw.pastDueSince) ? raw.pastDueSince : null;
    out.trial = raw.trial === true;
    out.trialUsed = raw.trialUsed === true || out.trial;
    out.lastEventAt = isTime(raw.lastEventAt) ? raw.lastEventAt : null;
    out.seen = Array.isArray(raw.seen) ? raw.seen.filter(function (x) { return typeof x === "string"; }).slice(-SEEN_MAX) : [];
    if (out.status === "none") { out.plan = "free"; return out; }
    if (out.plan === "free") return null; // „active” bez płatnego planu nie ma sensu
    if (["trial", "active", "canceled"].indexOf(out.status) !== -1 && !out.periodEnd) return null;
    if (out.status === "past_due" && !out.pastDueSince && !out.periodEnd) return null;
    return out;
  }

  /**
   * Co naprawdę obowiązuje w chwili now: { plan, status, until, paidPlan }.
   *   plan      plan do sprawdzania dostępu ("free", gdy płatny już nie działa)
   *   status    stan po uwzględnieniu czasu (np. zapisany „canceled” po końcu okresu to „expired”)
   *   until     do kiedy działa płatny plan (ms) albo null
   *   paidPlan  plan z zapisu (także wygasły) albo null
   */
  function resolve(record, now) {
    const r = sanitize(record);
    const free = function (status) { return { plan: "free", status: status, until: null, paidPlan: r && r.plan !== "free" ? r.plan : null }; };
    if (!r || r.status === "none") return free("none");
    if (r.status === "expired" || !isTime(now)) return free("expired");
    const paid = function (status, until) { return now < until ? { plan: r.plan, status: status, until: until, paidPlan: r.plan } : free("expired"); };
    if (r.status === "trial" || r.status === "canceled") return paid(r.status, r.periodEnd);
    if (r.status === "active" && now < r.periodEnd) return paid("active", r.periodEnd);
    // past_due albo „active” po terminie (wiadomość o odnowieniu jeszcze nie dotarła): 7 dni karencji.
    // Karencja nigdy nie skraca opłaconego okresu.
    const since = r.status === "past_due" && r.pastDueSince ? r.pastDueSince : r.periodEnd;
    return paid("past_due", Math.max(r.periodEnd || 0, since + GRACE_DAYS * DAY));
  }

  // =====================================================================
  // DOSTĘP DO FUNKCJI
  // =====================================================================

  function can(feature, context) {
    const ctx = context || {};
    const used = typeof ctx.used === "number" && ctx.used > 0 ? Math.floor(ctx.used) : 0;
    const answer = function (allowed, reason, limit) { return { allowed: allowed, reason: reason, limit: typeof limit === "number" ? limit : null, used: used }; };
    const enabled = typeof ctx.enabled === "boolean" ? ctx.enabled : PLANS_ENABLED;
    if (!enabled) return answer(true, "off");
    const f = has(FEATURES, feature) ? FEATURES[feature] : null;
    if (!f) return answer(true, "unknown");
    if (f.own) return answer(true, "own-data");
    const plan = resolve(ctx.record, ctx.now).plan;
    const included = f.plans.indexOf(plan) !== -1;
    const limit = included && f.limit && has(f.limit, plan) ? f.limit[plan] : null;
    if (included && limit === null) return answer(true, "plan");
    if (ctx.inSession === true) return answer(true, "session", limit);
    if (ctx.mine === true) return answer(true, "mine", limit);
    if (!included) return answer(false, "upgrade");
    return used < limit ? answer(true, "free-limit", limit) : answer(false, "limit", limit);
  }

  /** Najniższy plan, w którym funkcja jest bez limitu ("plus"), albo null. */
  function planFor(feature) {
    const f = has(FEATURES, feature) ? FEATURES[feature] : null;
    if (!f) return null;
    return PLAN_IDS.find(function (p) { return f.plans.indexOf(p) !== -1 && !(f.limit && has(f.limit, p)); }) || null;
  }

  // =====================================================================
  // PRZEJŚCIA MIĘDZY STANAMI
  // =====================================================================

  /**
   * Nowy zapis po zdarzeniu (wejście nie jest zmieniane). Te same reguły ma stosować serwer po webhooku.
   *   event: { id, type, at, plan?, periodEnd? }
   *   type:  trial_started | payment_succeeded | payment_failed | cancel_requested | resumed | period_expired
   * Powtórzone id, zdarzenie starsze od ostatniego i zdarzenie bez sensu w danym stanie niczego nie zmieniają.
   * Wyjątek: spóźniona wpłata za ten sam plan przedłuża opłacony okres, ale nie cofa np. rezygnacji.
   */
  function next(record, event) {
    const r = sanitize(record) || emptyRecord();
    const e = event || {};
    if (typeof e.id !== "string" || !e.id || !isTime(e.at) || r.seen.indexOf(e.id) !== -1) return r;
    const validPeriod = isTime(e.periodEnd) && e.periodEnd > e.at;
    const validPlan = PAID.indexOf(e.plan) !== -1;
    const done = function (changes) {
      return Object.assign({}, r, changes, { lastEventAt: Math.max(r.lastEventAt || 0, e.at), seen: r.seen.concat(e.id).slice(-SEEN_MAX) });
    };
    if (r.lastEventAt && e.at < r.lastEventAt) {
      const extends_ = e.type === "payment_succeeded" && validPeriod && e.plan === r.plan && r.status !== "none" && e.periodEnd > (r.periodEnd || 0);
      return extends_ ? done({ periodEnd: e.periodEnd }) : r;
    }
    switch (e.type) {
      case "trial_started":
        if (r.status !== "none" || r.trialUsed || !validPeriod || !validPlan) return r;
        return done({ plan: e.plan, status: "trial", periodEnd: e.periodEnd, pastDueSince: null, trial: true, trialUsed: true });
      case "payment_succeeded":
        if (!validPeriod || !validPlan) return r;
        return done({ plan: e.plan, status: "active", periodEnd: e.periodEnd, pastDueSince: null, trial: false });
      case "payment_failed":
        // Kolejna nieudana próba nie zaczyna karencji od nowa
        if (r.status !== "active" && r.status !== "trial") return r;
        return done({ status: "past_due", pastDueSince: e.at, trial: false });
      case "cancel_requested":
        if (["trial", "active", "past_due"].indexOf(r.status) === -1) return r;
        // Rezygnacja w karencji: opłacony okres już minął, więc plan kończy się od razu
        return done(r.periodEnd ? { status: "canceled", pastDueSince: null } : { status: "expired", pastDueSince: null });
      case "resumed":
        if (r.status !== "canceled" || e.at >= r.periodEnd) return r;
        return done({ status: r.trial ? "trial" : "active" });
      case "period_expired":
        if (r.status === "none" || r.status === "expired") return r;
        return done({ status: "expired", pastDueSince: null, trial: false });
      default:
        return r;
    }
  }

  // =====================================================================
  // POMOCNICZE
  // =====================================================================

  /** Tryb demo: ?plany=demo, wyłącznie na komputerze autora. loc = { hostname, search }. */
  function isDemo(loc) {
    if (!loc || ["localhost", "127.0.0.1", "[::1]"].indexOf(loc.hostname) === -1) return false;
    return /[?&]plany=demo(?:&|$)/.test(loc.search || "");
  }

  /**
   * Płatna funkcja pod danym adresem albo null: { feature, exam, item }.
   * state = { view, toolRoute, c1Route } (js/app.js), registry = ELM.EXAM_REGISTRY. Strony, listy i wzorce są darmowe.
   */
  function featureOf(state, registry) {
    const exams = (registry && registry.exams) || [];
    const isExam = state.view === "exam", isC1 = state.view === "c1";
    if (isExam || isC1) {
      const route = (isC1 ? state.c1Route : state.toolRoute) || {};
      const c1 = exams.find(function (e) { return e.existing; });
      const exam = isC1 ? (c1 ? c1.id : "certyfikat-c1") : route.examId;
      if (route.kind === "set" || route.kind === "exercise") return { feature: "examSets", exam: exam, item: route.id };
      if (route.kind === "writing" && route.task) return { feature: "examTrainers", exam: exam, item: route.task };
      if (route.kind === "speaking") return { feature: "examTrainers", exam: exam, item: "speaking" };
      return null;
    }
    if (state.view === "exercises" && state.toolRoute) {
      const r = state.toolRoute;
      if (r.kind === "final") return { feature: "finalTests", exam: null, item: r.id };
      if (r.kind === "set") {
        const owner = exams.find(function (e) { return (e.setIds || []).indexOf(r.id) !== -1; });
        if (owner) return { feature: "examSets", exam: owner.id, item: r.id };
      }
    }
    return null;
  }

  ELM.plan = {
    PLANS_ENABLED: PLANS_ENABLED, GRACE_DAYS: GRACE_DAYS, DAY: DAY, STATUSES: STATUSES,
    PLANS: PLANS, PLAN_IDS: PLAN_IDS, FEATURES: FEATURES,
    can: can, planFor: planFor, resolve: resolve, next: next, sanitize: sanitize, emptyRecord: emptyRecord,
    isDemo: isDemo, featureOf: featureOf
  };
})(window.ELM);
