/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * day-logic.js — cel dzienny: czyste funkcje bez DOM i bez zapisu (testy: tools/testy.js).
 *
 *   compose(minutes, avail)        minuty → { reviews, stop, quiz } dopasowane do tego, co jest do zrobienia
 *   createPlan(o)                  plan dnia do zapamiętania (stały do końca dnia)
 *   progress(plan, now)            stan planu: zadania z licznikami, ukończenie, następne zadanie
 *   settle(plan, now)              progress + trwałe odhaczenia; mówi, co odhaczyło się właśnie teraz
 *   reviewsSince(daily, base)      oceny powtórek od początku planu
 *   quizAnswers(items, day)        odpowiedzi w zadaniach danego dnia (bez quizów przystanków i powtórek)
 *   pickTopic(index, level, day)   temat quizu dnia dla poziomu
 *
 * Plan nie liczy zaległości: po przerwie jest taki sam jak zwykle.
 * Płatne plany (js/plan-*.js) to inna sprawa i nie mają z tym nic wspólnego.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const KINDS = ["reviews", "stop", "quiz"];
  const DEFAULT_MINUTES = 10;
  const COST = { reviews: 0.3, stop: 4, quiz: 3 }; // minuty: powtórka jak w js/reviews.js, przystanek = lekcja i 4 pytania
  const QUIZ_ITEMS = 5;                            // tyle zadań to jeden quiz
  const RECIPES = {
    5: { reviews: 4, stop: 1, quiz: 0 },
    10: { reviews: 8, stop: 1, quiz: 1 },
    15: { reviews: 16, stop: 1, quiz: 2 },
    20: { reviews: 20, stop: 2, quiz: 2 },
    30: { reviews: 30, stop: 3, quiz: 3 }
  };
  const MINUTES = Object.keys(RECIPES).map(Number);

  function count(n) { return Math.max(0, Math.floor(Number(n) || 0)); }

  function plural(n, one, few, many) {
    if (n === 1) return one;
    const d = n % 10, t = n % 100;
    return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
  }

  const NAMES = { reviews: ["powtórka", "powtórki", "powtórek"], stop: ["przystanek", "przystanki", "przystanków"], quiz: ["quiz", "quizy", "quizów"] };

  /** „8 powtórek”, „1 przystanek”. */
  function label(kind, n) { return n + " " + plural(n, NAMES[kind][0], NAMES[kind][1], NAMES[kind][2]); }

  /** „8 powtórek, 1 przystanek, 1 quiz” (zera pominięte). */
  function describe(goals) {
    return KINDS.filter(function (k) { return goals[k] > 0; }).map(function (k) { return label(k, goals[k]); }).join(", ");
  }

  function minutesOf(goals) {
    return Math.max(1, Math.round(KINDS.reduce(function (sum, k) { return sum + (goals[k] || 0) * COST[k]; }, 0)));
  }

  /** avail: { reviews, stops } = ile w ogóle da się dziś zrobić; brak = bez ograniczeń. Czas po brakujących dostają quizy. */
  function compose(minutes, avail) {
    const r = RECIPES[minutes] || RECIPES[DEFAULT_MINUTES];
    const reviews = avail ? Math.min(r.reviews, count(avail.reviews)) : r.reviews;
    const stop = avail ? Math.min(r.stop, count(avail.stops)) : r.stop;
    const spare = (r.reviews - reviews) * COST.reviews + (r.stop - stop) * COST.stop;
    const quiz = r.quiz + Math.round(spare / COST.quiz);
    return { reviews: reviews, stop: stop, quiz: reviews + stop + quiz ? quiz : 1 };
  }

  /**
   * o: { day, minutes, avail, base }. base: { key, answers, stops } = stan, od którego liczymy:
   * dzień nauki fiszek i oceny z niego, które nie należą do tego planu, oraz zaliczone przystanki sprzed dzisiaj.
   */
  function createPlan(o) {
    const minutes = RECIPES[o.minutes] ? o.minutes : DEFAULT_MINUTES;
    return {
      day: o.day, minutes: minutes, goals: compose(minutes, o.avail),
      base: { key: o.base.key, answers: count(o.base.answers), stops: count(o.base.stops) },
      done: {}
    };
  }

  /** daily: { „RRRR-MM-DD”: { answers } } z fiszek. */
  function reviewsSince(daily, base) {
    const sum = Object.keys(daily || {}).filter(function (k) { return k >= base.key; })
      .reduce(function (n, k) { return n + count(daily[k] && daily[k].answers); }, 0);
    return Math.max(0, sum - base.answers);
  }

  function quizAnswers(items, day) {
    return (items || []).filter(function (a) { return a.day === day && a.mode !== "review" && !/^szlak-/.test(a.setId || ""); }).length;
  }

  /**
   * now: { reviews, stops, answers, reviewsLeft, stopsLeft }: oceny od początku planu, zaliczone przystanki razem,
   * odpowiedzi w zadaniach dziś, ile zostało. Zadanie, którego nie ma już z czego zrobić, uznajemy za zrobione.
   */
  function progress(plan, now) {
    const have = { reviews: count(now.reviews), stop: Math.max(0, count(now.stops) - plan.base.stops), quiz: Math.floor(count(now.answers) / QUIZ_ITEMS) };
    const empty = { reviews: now.reviewsLeft === 0, stop: now.stopsLeft === 0, quiz: false };
    const tasks = KINDS.filter(function (k) { return plan.goals[k] > 0; }).map(function (k) {
      const target = plan.goals[k];
      const complete = plan.done[k] === true || have[k] >= target || empty[k];
      const doneCount = complete ? target : Math.min(have[k], target);
      return { kind: k, target: target, done: doneCount, left: target - doneCount, complete: complete, label: label(k, target) };
    });
    const next = tasks.find(function (t) { return !t.complete; }) || null;
    const left = {};
    tasks.forEach(function (t) { left[t.kind] = t.left; });
    return { tasks: tasks, next: next, complete: !next, minutes: minutesOf(plan.goals), minutesLeft: next ? minutesOf(left) : 0 };
  }

  /** Odhaczenie jest trwałe (cofnięcie oceny albo „Umiem” go nie zabiera). Zwraca { plan, state, fresh: [rodzaje], finished }. */
  function settle(plan, now) {
    const state = progress(plan, now);
    const done = Object.assign({}, plan.done);
    const fresh = [];
    state.tasks.forEach(function (t) { if (t.complete && !done[t.kind]) { done[t.kind] = true; fresh.push(t.kind); } });
    return { plan: Object.assign({}, plan, { done: done }), state: state, fresh: fresh, finished: state.complete && fresh.length > 0 };
  }

  /** Temat z banku zadań: z poziomu ucznia albo z najbliższego niższego, codziennie następny. index: ELM.CWICZENIA. */
  function pickTopic(index, level, day) {
    const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
    const topics = Object.keys((index && index.topics) || {}).sort();
    const nr = Math.floor(Date.parse(day + "T00:00:00Z") / 86400000) || 0;
    const start = Math.max(0, levels.indexOf(level));
    for (let i = start; i >= 0; i--) {
      const own = topics.filter(function (t) { return t.indexOf(levels[i].toLowerCase() + "-") === 0; });
      if (own.length) return own[nr % own.length];
    }
    return topics[0] || null;
  }

  ELM.dayLogic = {
    KINDS: KINDS, MINUTES: MINUTES, DEFAULT_MINUTES: DEFAULT_MINUTES, QUIZ_ITEMS: QUIZ_ITEMS, COST: COST,
    plural: plural, label: label, describe: describe, minutesOf: minutesOf, compose: compose, createPlan: createPlan,
    reviewsSince: reviewsSince, quizAnswers: quizAnswers, progress: progress, settle: settle, pickTopic: pickTopic
  };
})(window.ELM);
