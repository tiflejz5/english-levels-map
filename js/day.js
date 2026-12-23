/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * day.js — cel dzienny: plan na dziś, odhaczanie i następny krok (logika: js/day-logic.js, zapis: ELM.profileData.daily).
 *
 *   ELM.day.card()         karta „Plan na dziś” na stronie Dziś (bez wybranych minut: propozycja celu)
 *   ELM.day.check()        po sesji: odhacza zadania i pokazuje komunikat (js/app.js, js/fiszki.js)
 *   ELM.day.nextStep()     następny krok do „Wróć do nauki” na stronie głównej
 *   ELM.day.startLesson()  od razu lekcja bieżącego przystanku (po pierwszym uruchomieniu i po teście poziomu)
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const el = ELM.utils.el;

  function DL() { return ELM.dayLogic; }
  function pd() { return ELM.profileData; }
  function today() { return ELM.learn.today(); }

  /** Dzień kalendarzowy (czas lokalny) z zapisu ISO. */
  function localDay(iso) {
    const d = new Date(iso);
    const two = function (n) { return (n < 10 ? "0" : "") + n; };
    return isNaN(d) ? "" : d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
  }

  // =====================================================================
  // STAN
  // =====================================================================

  function stops() {
    const tr = ELM.szlak.trailNow();
    const lessons = tr ? tr.nodes.filter(function (n) { return n.type === "lesson"; }) : [];
    const saved = ELM.szlakStore.data().stops;
    return {
      done: lessons.filter(function (n) { return n.status === "done"; }).length,
      today: lessons.filter(function (n) { return n.status === "done" && saved[n.id] && localDay(saved[n.id].at) === today(); }).length,
      left: lessons.filter(function (n) { return n.status === "open" && n.levelIndex >= tr.startIndex; }).length
    };
  }

  /** Oceny z bieżącego dnia nauki, które nie należą do dzisiejszego planu (po północy, a przed 4:00, dzień nauki to jeszcze wczoraj). */
  function answersBefore() {
    const key = ELM.fiszkiLogic.studyDay(Date.now());
    const d = ELM.fiszkiStore.data().daily[key];
    return { key: key, answers: key < today() && d ? d.answers || 0 : 0 };
  }

  /** Plan na dziś (zakładany przy pierwszej okazji, potem stały) albo null, gdy uczeń nie wybrał minut. */
  function status() {
    if (!ELM.app.getActiveProfile() || !ELM.szlak.ready()) return null;
    const rec = pd().daily();
    if (!rec.minutes) return null;
    const s = stops();
    const reviewsLeft = ELM.reviews.breakdown().total;
    const daily = ELM.fiszkiStore.data().daily;
    let plan = rec.plan;
    if (!plan || plan.day !== today() || plan.minutes !== rec.minutes) {
      const same = plan && plan.day === today(); // zmiana minut w ciągu dnia: to, co już zrobione, dalej się liczy
      const before = answersBefore();
      const base = same ? plan.base : { key: before.key, answers: before.answers, stops: s.done - s.today };
      const avail = { reviews: reviewsLeft + DL().reviewsSince(daily, base), stops: s.left + Math.max(0, s.done - base.stops) };
      plan = DL().createPlan({ day: today(), minutes: rec.minutes, avail: avail, base: base });
    }
    const r = DL().settle(plan, {
      reviews: DL().reviewsSince(daily, plan.base), stops: s.done, answers: DL().quizAnswers(pd().attempts().items, today()),
      reviewsLeft: reviewsLeft, stopsLeft: s.left
    });
    if (r.fresh.length || JSON.stringify(rec.plan) !== JSON.stringify(r.plan)) pd().saveDaily({ plan: r.plan });
    if (r.finished) ELM.markActivity(); // cały plan = dzień nauki, także przy najkrótszym celu
    return r;
  }

  const TICKED = { reviews: "Powtórki odhaczone.", stop: "Przystanek odhaczony.", quiz: "Quiz odhaczony." };

  /** Po sesji: komunikat o tym, co właśnie odhaczyło się w planie. */
  function check() {
    if (ELM.lekcja && ELM.lekcja.running()) return; // w trakcie lekcji bez komunikatów: odhaczenie pokaże ekran wyniku
    const r = status();
    if (!r || !r.fresh.length) return;
    // Na ekranie nagrody zamiast dymka (zasłaniałby znak albo stempel) jest wiersz pod przyciskami
    const reward = document.querySelector("#view .ng");
    const say = function (o) {
      if (!reward) { ELM.ui.toast(o); return; }
      reward.after(el("p", { class: "ng-plan", role: "status" }, [o.text + " ", el("a", { href: "#/dzis" }, "Zobacz plan")]));
    };
    const link = location.hash === "#/dzis" ? null : { label: "Zobacz plan", onClick: function () { location.hash = "#/dzis"; } };
    if (r.finished) { say({ icon: "check", text: "Na dziś wystarczy. Cały plan zrobiony.", action: link, duration: 8000 }); return; }
    const left = {};
    r.state.tasks.forEach(function (t) { left[t.kind] = t.left; });
    say({ icon: "check", text: r.fresh.map(function (k) { return TICKED[k]; }).join(" ") + " Zostało: " + DL().describe(left) + ".", action: link });
  }

  // =====================================================================
  // NASTĘPNY KROK
  // =====================================================================

  /** { title, note, href | onclick, action } dla zadania planu (left = ile zostało). */
  function step(kind, left) {
    if (kind === "reviews") return {
      title: DL().label("reviews", left), note: "Najpierw to, co najłatwiej zapomnieć.",
      href: "#/powtorki/sesja?max=" + left, action: "Zacznij powtórki"
    };
    const cur = ELM.szlak.current();
    if (kind === "stop" && cur) return {
      title: "Przystanek: " + cur.node.stop.title, note: ELM.szlak.positionText(cur.node) + (cur.node.stop.quiz ? ". Zasada i 4 pytania." : ". Zasada i ćwiczenie."),
      href: ELM.szlak.HASH + "/" + cur.node.id, action: "Otwórz lekcję"
    };
    return { title: "Quiz: " + DL().QUIZ_ITEMS + " zadań", note: "Krótka mieszanka z Twojego poziomu.", onclick: startQuiz, action: "Zacznij quiz" };
  }

  /** Następny krok: z planu dnia, a bez planu zaległe powtórki, potem przystanek. finished = plan na dziś zrobiony. */
  function nextStep() {
    const r = status();
    if (r && r.state.next) return step(r.state.next.kind, r.state.next.left);
    const due = r ? 0 : ELM.reviews.dueCount();
    const s = due ? step("reviews", Math.min(due, 10)) : step(ELM.szlak.current() ? "stop" : "quiz", 1);
    s.finished = !!r;
    return s;
  }

  /** Link albo przycisk kroku. */
  function stepButton(s, cls) {
    const inner = s.action;
    return s.href ? el("a", { class: "btn " + cls, href: s.href }, inner) : el("button", { type: "button", class: "btn " + cls, onclick: s.onclick }, inner);
  }

  function offline() { ELM.ui.toast({ text: "Nie udało się wczytać zadań. Sprawdź połączenie z internetem.", icon: "info" }); }

  /** Quiz dnia: 5 zadań z jednego tematu, codziennie innego. */
  function startQuiz() {
    ELM.exercises.loadIndex().then(function () {
      const cur = ELM.szlak.current();
      const topic = DL().pickTopic(ELM.CWICZENIA, cur ? cur.level : ELM.szlak.startLevel(), today());
      return ELM.exercises.loadTopicItems([topic]);
    }).then(function (items) {
      const pool = items.filter(function (it) { return it.type !== "dictation"; }); // dyktando wymaga głosu, a quiz ma działać wszędzie
      const picked = [];
      while (pool.length && picked.length < DL().QUIZ_ITEMS) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      if (!picked.length) { location.hash = "#/cwiczenia"; return; }
      ELM.exercises.startCustom({ title: "Quiz dnia", intro: "", items: picked, mode: "learn", autostart: true, back: { href: "#/dzis", label: "Wróć do planu" } });
    }).catch(function (e) { console.warn(e.message); offline(); });
  }

  /** Czy uczeń nie zrobił jeszcze nic poza testem poziomu. */
  function isFresh() {
    return ELM.szlak.ready() && !Object.keys(ELM.szlakStore.data().stops).length && !pd().attempts().items.length;
  }

  /** Od razu lekcja bieżącego przystanku (js/lekcja.js). */
  function startLesson() {
    const cur = ELM.szlak.current();
    location.hash = cur ? ELM.szlak.HASH + "/" + cur.node.id : "#/dzis";
  }

  // =====================================================================
  // KARTA NA „DZIŚ”
  // =====================================================================

  function redraw(focus) {
    const old = document.querySelector(".day-card");
    if (!old) return;
    const node = card();
    old.replaceWith(node);
    const target = node.querySelector(focus);
    if (target) target.focus();
  }

  /** Wybór minut: przyciski z tym, co się na nie składa. onPick(minuty) */
  function minutesPicker(current, onPick) {
    return el("ul", { class: "day-minutes" }, DL().MINUTES.map(function (m) {
      return el("li", null, el("button", { type: "button", class: "option-btn", "aria-pressed": m === current ? "true" : "false", onclick: function () { onPick(m); } }, [
        el("strong", { class: "num", text: m + " min" }),
        el("span", { class: "option-note", text: DL().describe(DL().compose(m)) })
      ]));
    }));
  }

  function pick(minutes) {
    pd().saveDaily({ minutes: minutes });
    ELM.app.renderAll();
    const h = document.getElementById("day-title");
    if (h) h.focus();
  }

  function goalCard(current) {
    return el("section", { class: "card bento-tile day-card is-goal", "aria-labelledby": "day-title" }, [
      el("h2", { class: "tile-title", id: "day-title", tabindex: "-1", text: "Ile minut dziennie?" }),
      el("p", { class: "tool-note", text: "Zamienimy je na krótki plan na dziś. Zmienisz go, kiedy zechcesz." }),
      minutesPicker(current, pick),
      current ? el("button", { type: "button", class: "btn btn-link", onclick: function () { redraw(".day-change"); } }, "Zostaw bez zmian") : null
    ]);
  }

  function taskRow(t, isNext) {
    const s = t.complete ? null : step(t.kind, t.left);
    const sub = t.complete ? "zrobione" : (t.done ? t.done + " z " + t.target + " · " : "") + (t.kind === "reviews" ? "fiszki, błędy i słabe punkty" : t.kind === "stop" ? ELM.szlak.current().node.stop.title : DL().QUIZ_ITEMS + " zadań z Twojego poziomu");
    return el("li", { class: "day-task" + (t.complete ? " is-done" : "") + (isNext ? " is-next" : "") }, [
      el("span", { class: "day-check", "aria-hidden": "true" }, t.complete ? ELM.icon("check", { size: 16 }) : null),
      el("span", { class: "day-task-text" }, [el("strong", { text: t.label }), el("span", { class: "day-task-sub num", text: sub })]),
      s ? stepButton(s, isNext ? "btn-secondary" : "btn-link") : null
    ]);
  }

  function card() {
    const r = status();
    if (!r) return goalCard(null);
    const st = r.state;
    const change = el("button", { type: "button", class: "btn btn-link day-change", onclick: function () {
      const old = document.querySelector(".day-card");
      const node = goalCard(r.plan.minutes);
      old.replaceWith(node);
      node.querySelector("[aria-pressed='true']").focus();
    } }, "Zmień");
    if (st.complete) {
      const more = nextStep();
      return el("section", { class: "card bento-tile day-card is-complete", "aria-labelledby": "day-title" }, [
        el("span", { class: "day-seal", "aria-hidden": "true" }, ELM.icon("check", { size: 28 })),
        el("div", { class: "day-complete-text" }, [
          el("h2", { class: "day-complete-title", id: "day-title", tabindex: "-1", text: "Na dziś wystarczy" }),
          el("p", { text: "Plan zrobiony: " + DL().describe(r.plan.goals) + ". Możesz spokojnie skończyć, jutro czeka nowy." })
        ]),
        el("div", { class: "day-complete-actions" }, [stepButton(Object.assign(more, { action: "Chcę jeszcze trochę" }), "btn-secondary"), change])
      ]);
    }
    return el("section", { class: "card bento-tile day-card", "aria-labelledby": "day-title" }, [
      el("div", { class: "day-head" }, [
        el("h2", { class: "tile-title", id: "day-title", tabindex: "-1", text: "Plan na dziś" }),
        el("span", { class: "tool-note num", text: st.minutesLeft < st.minutes ? "zostało ok. " + st.minutesLeft + " min" : "ok. " + r.plan.minutes + " min" }),
        change
      ]),
      el("ol", { class: "day-tasks" }, st.tasks.map(function (t) { return taskRow(t, t === st.next); }).concat(ELM.motywacja.wierszPlanu() || []))
    ]);
  }

  ELM.day = { status: status, check: check, card: card, nextStep: nextStep, stepButton: stepButton, minutesPicker: minutesPicker, isFresh: isFresh, startLesson: startLesson };
})(window.ELM);
