/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * szlak.js — widok Szlaku (spec v7 13, sekcja 4): ścieżka nauki A1 → C2 z krainami, odcinkami, przystankami, powtórkami
 * i odnogami egzaminów; arkusz przystanku (Przeczytaj → Sprawdź się → Zaliczone / Pomiń); quizy i powtórki w silniku zadań.
 *
 *   #/szlak              widok szlaku (bieżący przystanek przewinięty do widoku)
 *   #/szlak/<idPrzystanku>   lekcja w krokach (js/lekcja.js)
 *   #/szlak/<idPowtórki>     Szlak z otwartym arkuszem powtórki (adres wraca do #/szlak)
 *
 * Czysta logika: js/szlak-logic.js. Stan: js/szlak-store.js (elm.<profil>.szlak). Dane: szlak/szlak-dane.js (ELM.SZLAK,
 * ładowane przy starcie) i szlak/quizy-<poziom>.js (ELM.SZLAK_QUIZY, na żądanie).
 * Dostępność: lista przystanków to <ol> z przyciskami, stan zapisany tekstem („zaliczony”, „bieżący”, „pominięty”).
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const U = ELM.utils;
  const el = U.el;
  const HASH = "#/szlak";
  const ROW = 120;                 // odstęp między przystankami (px)
  const FIRST = 62;                // środek pierwszego przystanku odcinka (px)
  const BENDS = [30, 62, 74, 44, 24, 50, 76, 48]; // zakręty drogi: położenie kolejnych przystanków w % szerokości
  const ACC = { A1: "Polanę", A2: "Las", B1: "Wzgórza", B2: "Jezioro", C1: "Góry", C2: "Szczyt" }; // „Zalecamy najpierw skończyć …”
  const LOC = { A1: "na Polanie", A2: "w Lesie", B1: "na Wzgórzach", B2: "nad Jeziorem", C1: "w Górach", C2: "na Szczycie" };
  const STATUS_TEXT = { done: "zaliczony", current: "bieżący", open: "otwarty", skipped: "pominięty" };

  function SL() { return ELM.szlakLogic; }
  function ST() { return ELM.szlakStore; }
  function pd() { return ELM.profileData; }
  function hasProfile() { return !!(ELM.app && ELM.app.getActiveProfile()); }
  function plural(n, one, few, many) {
    if (n === 1) return one;
    const d = n % 10, t = n % 100;
    return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
  }

  // =====================================================================
  // DANE I STAN
  // =====================================================================

  /** Dane szlaku są wczytane (skrypt startowy), a logika i magazyn gotowe. */
  function loaded() { return !!(ELM.SZLAK && ELM.szlakLogic && ELM.szlakStore); }
  /** Szlak da się policzyć dla aktywnego profilu. */
  function ready() { return loaded() && hasProfile() && !!(ELM.state && ELM.state.content); }

  function env() {
    return {
      isUmiem: function (id) { return ELM.state.progress[id] === true; },
      setPercent: function (setId) { const r = pd() ? pd().setScore(setId) : null; return r && r.best.total ? Math.round(100 * r.best.score / r.best.total) : null; }
    };
  }

  function testLevel() { const t = hasProfile() && pd() ? pd().lastTest() : null; return t && t.level ? t.level : null; }

  /** Punkt startu aktywnego profilu: { level, source, at }. */
  function startInfo() { return SL().effectiveStart(ST().data(), testLevel()); }

  /** Cały szlak z bieżącym stanem (142 węzły — liczone na bieżąco, bez pamięci podręcznej, więc nigdy nieaktualne). */
  function trail() { return SL().buildTrail(ELM.SZLAK, ST().data(), env(), startInfo().level); }

  function nodeById(tr, id) { return tr.nodes.find(function (n) { return n.id === id; }) || null; }

  function pageHref(stop) { return "#/" + stop.page; }
  function setHref(stop) { return "#/cwiczenia/zestaw/" + stop.set; }

  /** Tekst do etykiet: „Przystanek 7 z 22 na Polanie”. */
  function positionText(n) { return "Przystanek " + n.number + " z " + n.levelTotal + " " + LOC[n.level]; }

  // =====================================================================
  // API DLA INNYCH WIDOKÓW (Dziś, strona tematu, strona poziomu, statystyki)
  // =====================================================================

  /** Bieżący przystanek aktywnego profilu albo null: { node, unit: { done, total, index, count, title }, level } */
  function current() {
    if (!ready()) return null;
    const tr = trail();
    if (!tr.current) return null;
    return { node: tr.current, unit: SL().unitProgress(tr, tr.current.unitId), level: tr.current.level, trail: tr };
  }

  /** Postęp krainy z uwzględnieniem punktu startu: { done, total, percent, skipped }. */
  function levelInfo(level) {
    if (!ready()) return null;
    const tr = trail();
    const p = SL().levelProgress(tr, level);
    return Object.assign(p, { skipped: SL().LEVELS.indexOf(level) < tr.startIndex && p.percent < 100, isCurrent: !!(tr.current && tr.current.level === level) });
  }

  /** Cały szlak aktywnego profilu albo null (plan dnia: js/day.js). */
  function trailNow() { return ready() ? trail() : null; }

  function startLevelId() { return ready() ? startInfo().level : null; }

  /** Pasek „Przystanek N z M” na dole strony tematu (page: „a1/czasy-present-simple”) albo null. */
  function barFor(page) {
    if (!loaded()) return null;
    let found = null;
    ELM.SZLAK.levels.forEach(function (lv) { lv.units.forEach(function (u) { u.stops.forEach(function (s) { if (s.type === "lesson" && s.page === page && !found) found = s.id; }); }); });
    if (!found) return null;
    const guest = !hasProfile();
    const tr = guest ? SL().buildTrail(ELM.SZLAK, SL().emptyState(), { isUmiem: function () { return false; }, setPercent: function () { return null; } }, "A1") : trail();
    const n = nodeById(tr, found);
    if (!n) return null;
    const lessons = tr.nodes.filter(function (x) { return x.type === "lesson"; });
    const next = lessons.slice(lessons.indexOf(n) + 1).find(function (x) { return x.status !== "done" && x.status !== "skipped"; }) || lessons[lessons.indexOf(n) + 1] || null;
    const actions = [];
    actions.push(el("button", { type: "button", class: "btn btn-primary btn-small", onclick: function () {
      ELM.app.withProfile("Wynik lekcji zapisuje się w profilu.", function () { location.hash = HASH + "/" + n.id; });
    } }, ELM.ui.withIcon("play", "Lekcja w krokach")));
    if (next) actions.push(el("a", { class: "btn btn-secondary btn-small", href: next.stop.page ? pageHref(next.stop) : HASH + "/" + next.id }, ELM.ui.withIcon("arrow-right", "Następny przystanek")));
    if (!guest && n.status !== "done" && n.via !== "skip") actions.push(el("button", { type: "button", class: "btn btn-link btn-small", onclick: function () {
      ST().skipStop(n.id);
      if (next) location.hash = next.stop.page ? pageHref(next.stop) : HASH; else location.hash = HASH;
    } }, "Pomiń ten przystanek"));
    return el("aside", { class: "card sz-bar lvl-" + n.level, "aria-label": "Szlak: " + positionText(n) }, [
      el("p", { class: "sz-bar-text" }, [
        el("span", { class: "sz-bar-land", "aria-hidden": "true" }, ELM.ui.landIcon(n.level, { size: 22 })),
        el("span", null, [el("strong", { text: positionText(n) }), n.status === "done" ? el("span", { class: "sz-bar-done", text: " · zaliczony" }) : null])
      ]),
      el("div", { class: "sz-bar-actions" }, actions)
    ]);
  }

  // =====================================================================
  // ŁADOWANIE QUIZÓW I POWTÓREK
  // =====================================================================

  function loadQuizzes(level) {
    const lvl = String(level).toLowerCase();
    if (ELM.SZLAK_QUIZY && Object.keys(ELM.SZLAK_QUIZY).some(function (k) { return k.indexOf("szlak-" + lvl + "-") === 0; })) return Promise.resolve();
    return ELM.loadModule("szlak/quizy-" + lvl + ".js").catch(function () { /* poziom bez quizów */ });
  }

  /** Zadania quizu w formacie silnika (temat, poziom i zestaw potrzebne do dziennika podejść i statystyk). */
  function quizItems(quiz) {
    return quiz.items.map(function (it) { return Object.assign({ topic: quiz.topic, level: quiz.level, setId: quiz.id, tags: ["szlak"] }, it); });
  }

  /** Quiz przystanku (po załadowaniu poziomu) albo null. */
  function quizById(id) { return (ELM.SZLAK_QUIZY && ELM.SZLAK_QUIZY[id]) || null; }

  function startQuiz(n) {
    ELM.app.withProfile("Wynik quizu zapisuje się w profilu.", function () {
      loadQuizzes(n.level).then(function () {
        const quiz = quizById(n.stop.quiz);
        if (!quiz) { ELM.ui.toast({ text: "Ten przystanek nie ma jeszcze quizu.", icon: "info" }); return; }
        closeSheet();
        runSession({
          title: quiz.title, intro: quiz.intro, items: quizItems(quiz), kind: "quiz", node: n, quiz: quiz
        });
      });
    });
  }

  /** Pytania z przystanków `from`: najpierw z quizów, potem z zestawów, na końcu z testu krainy. → Promise<zadania> (może być puste). */
  function reviewItems(o) {
    const stops = {};
    ELM.SZLAK.levels.forEach(function (lv) { lv.units.forEach(function (u) { u.stops.forEach(function (s) { stops[s.id] = s; }); }); });
    const levels = o.from.map(function (id) { return id.slice(0, 2); }).filter(function (l, i, all) { return all.indexOf(l) === i; });
    const setIds = o.from.map(function (id) { return stops[id] && stops[id].set; }).filter(Boolean);
    return Promise.all([Promise.all(levels.map(loadQuizzes)), setIds.length ? ELM.exercises.loadSets(setIds) : Promise.resolve([]), ELM.levelFinal ? ELM.levelFinal.load(o.level) : Promise.resolve(null)]).then(function (res) {
      const sets = {};
      res[1].forEach(function (s) { sets[s.id] = s.items || []; });
      return SL().pickReview(o, {
        stops: stops,
        quizItems: function (id) { const s = stops[id]; const q = s && s.quiz ? quizById(s.quiz) : null; return q ? quizItems(q) : []; },
        setItems: function (setId) { return sets[setId] || []; },
        finalItems: function () { return res[2] && res[2].items ? res[2].items : []; }
      }, Math.random).items;
    });
  }

  function startReview(n) {
    ELM.app.withProfile("Wynik powtórki zapisuje się w profilu.", function () {
      reviewItems({ level: n.level, from: n.stop.from || [], size: n.stop.size }).then(function (items) {
        if (!items.length) { ELM.ui.toast({ text: "Powtórka dostępna po dodaniu quizów.", icon: "info" }); return; }
        closeSheet();
        runSession({ title: n.stop.title, intro: "Powtórka: " + items.length + " pytań z tego odcinka.", items: items, kind: "review", node: n });
      });
    });
  }

  /** Sesja w silniku zadań (js/exercise-engine.js, startCustom) z własnym zapisem wyniku i ekranem wyniku. */
  function runSession(cfg) {
    const n = cfg.node;
    ELM.exercises.startCustom({
      title: cfg.title, intro: cfg.intro, items: cfg.items, mode: "learn", autostart: true, // klucz „custom:” — sesja pod #/cwiczenia/sesja
      back: { href: HASH, label: "Wróć na szlak" },
      hooks: {
        finish: function (run, s) {
          ELM.motywacja.sync(); // stemple sprzed tego wyniku
          if (cfg.kind === "quiz") {
            const before = trail();
            const rec = ST().recordQuiz(n.id, s.score);
            ELM.motywacja.sync(); // stempel zapisany, zanim ruszy animacja
            const passed = s.score >= SL().PASS_QUIZ;
            return { kind: "quiz", passed: passed, best: rec ? rec.best : s.score, reward: passed ? ELM.nagrodyLogic.rozpoznaj(before, trail(), n.id) : null };
          }
          ST().recordReview(n.id, s.score, s.total);
          ELM.motywacja.powtorzono(n.unitId, s.score, s.total);
          ELM.motywacja.policzSesje();
          return { kind: "review", passed: true, best: s.score };
        },
        afterFinish: function () { if (ELM.app.refreshLearning) ELM.app.refreshLearning(); },
        renderDone: function (view, run, api) { renderResult(view, run, api, cfg); }
      }
    });
  }

  /**
   * Ekran nagrody (js/nagrody.js) po quizie i na końcu lekcji w krokach (js/lekcja.js).
   * o: { reward, trail, node, next, score, total, items, scoreText?, fresh }; trail to Szlak już z zapisanym wynikiem.
   */
  function rewardScreen(o) {
    const tr = o.trail, node = o.node, next = o.next;
    const unit = SL().unitProgress(tr, node.unitId);
    const review = tr.nodes.find(function (x) { return x.type === "review" && x.unitId === node.unitId && x.status === "open"; });
    return ELM.nagrody.ekran({
      reward: o.reward, stop: node.stop, page: node.stop.page, score: o.score, total: o.total, scoreText: o.scoreText, items: o.items,
      unit: { done: unit.done, total: unit.total, answers: ELM.nagrodyLogic.dobreOdpowiedzi(tr, ST().data(), node.unitId, SL().QUIZ_SIZE),
        review: review ? { href: HASH + "/" + review.id, size: review.stop.size || 6 } : null },
      land: { total: node.levelTotal, next: SL().LEVELS[node.levelIndex + 1] || null, testHref: pd().passedLevels()[node.level] ? null : "#/" + node.level.toLowerCase() + "/test" },
      next: next ? { href: HASH + "/" + next.id, title: next.stop.title, minutes: ELM.dayLogic.COST.stop } : null,
      fresh: o.fresh
    });
  }

  /** Ekran wyniku quizu / powtórki: wynik, zaliczenie, propozycja „Umiem” (nigdy automatyczna), dalsze kroki. */
  function renderResult(view, run, api, cfg) {
    const n = cfg.node, fin = run.final || { passed: false };
    const tr = trail();
    const node = nodeById(tr, n.id) || n;
    const next = nextLesson(tr, node);
    const isQuiz = cfg.kind === "quiz";
    view.className = "view tool-view ex-view sz-result-view lvl-" + n.level;
    document.title = (isQuiz ? "Wynik quizu" : "Wynik powtórki") + " · Szlak · English Levels Map";
    if (fin.reward) {
      view.appendChild(rewardScreen({ reward: fin.reward, trail: tr, node: node, next: next, score: run.score, total: run.total, items: run.items.map(function (p) { return p.item; }), fresh: !fin.rewardShown }));
      fin.rewardShown = true; // ponowne rysowanie wyniku (np. „Cofnij wszystkie”) nie powtarza animacji
    } else view.appendChild(el("header", { class: "tool-head" }, [
      ELM.ui.breadcrumbs([{ label: "Szlak", href: HASH }, { label: cfg.title }]),
      el("h1", { class: "tool-title", text: isQuiz ? "Wynik: " + n.stop.title : cfg.title })
    ]));
    const needed = SL().PASS_QUIZ;
    const wrong = run.items.filter(api.isWrong);
    const missing = isQuiz ? (n.stop.items || []).filter(function (id) { return ELM.state.progress[id] !== true; }) : [];
    const umiemBox = isQuiz && fin.passed && missing.length ? el("div", { class: "ex-umiem", role: "status" }, [
      el("span", { class: "ex-umiem-icon", "aria-hidden": "true" }, ELM.icon("sparkles", { size: 20 })),
      el("div", { class: "ex-umiem-body" }, [
        el("p", null, [el("strong", { text: "Zaznaczyć „Umiem”? " }), "Quiz zaliczony, ale „Umiem” zaznaczysz tylko Ty. Zaznaczyć dla: " + node.stop.title + "?"]),
        el("p", { class: "ex-journal-actions" }, el("button", { type: "button", class: "btn btn-primary btn-small", onclick: function (e) {
          missing.forEach(function (id) { ELM.app.setProgress(id, true); });
          e.currentTarget.closest(".ex-umiem").replaceWith(el("div", { class: "ex-umiem is-done", role: "status" }, [ELM.icon("check", { size: 18 }), el("p", { text: "Zaznaczono „Umiem”. Brawo!" })]));
        } }, ELM.ui.withIcon("check", "Zaznacz „Umiem”")))
      ])
    ]) : null;
    const wrongBox = wrong.length ? el("div", { class: "sz-wrong" }, [
      el("h2", { class: "lf-h", text: "Do powtórzenia (" + wrong.length + ")" }),
      el("ul", { class: "lf-topic-list" }, wrong.map(function (p) { return el("li", null, [api.itemSummary(p.item), el("span", { class: "tool-note", text: " → " + api.modelAnswer(p.item) })]); }))
    ]) : null;
    if (fin.reward) {
      const details = [umiemBox, wrongBox, api.journalSummary()].filter(Boolean);
      if (details.length) view.appendChild(el("section", { class: "card ng-details", "aria-label": "Szczegóły quizu" }, details));
      return;
    }
    view.appendChild(el("section", { class: "card ex-result sz-result " + (fin.passed ? "is-passed" : "is-failed"), "aria-live": "polite" }, [
      el("p", { class: "ex-result-score" }, [el("strong", { class: "num", text: run.score + "/" + run.total }), el("span", { class: "ex-result-pct num", text: Math.round(100 * run.score / Math.max(1, run.total)) + "%" })]),
      isQuiz
        ? el("p", { class: "lf-verdict" }, [
          el("span", { class: "c1-mark " + (fin.passed ? "is-ok" : "is-bad"), "aria-hidden": "true" }, ELM.icon(fin.passed ? "check" : "x", { size: 16 })),
          el("strong", { text: fin.passed ? "Przystanek zaliczony" : "Jeszcze nie" }),
          el("span", { class: "lf-need", text: " – próg " + needed + " z " + run.total + " dobrych odpowiedzi" })
        ])
        : el("p", { class: "tool-note", text: "Powtórka zapisana. Wynik nie blokuje dalszej drogi, błędne odpowiedzi trafiły do dziennika." }),
      umiemBox,
      wrongBox || el("p", { class: "tool-note", text: "Bez błędów. Brawo!" }),
      api.journalSummary(),
      el("div", { class: "tool-actions" }, [
        next && (fin.passed || !isQuiz) ? el("a", { class: "btn btn-primary", href: HASH + "/" + next.id }, ELM.ui.withIcon("arrow-right", "Następny przystanek")) : null,
        isQuiz && !fin.passed ? el("button", { type: "button", class: "btn btn-primary", onclick: function () { startQuiz(node); } }, ELM.ui.withIcon("rotate-ccw", "Spróbuj jeszcze raz")) : null,
        isQuiz && !fin.passed ? el("a", { class: "btn btn-secondary", href: pageHref(node.stop) }, "Przeczytaj jeszcze raz") : null,
        el("a", { class: "btn btn-secondary", href: HASH }, "Wróć na szlak")
      ])
    ]));
  }

  function nextLesson(tr, node) {
    const lessons = tr.nodes.filter(function (x) { return x.type === "lesson" && x.levelIndex >= tr.startIndex; });
    const i = lessons.findIndex(function (x) { return x.id === node.id; });
    const after = i === -1 ? lessons : lessons.slice(i + 1);
    return after.find(function (x) { return x.status === "open"; }) || null;
  }

  // =====================================================================
  // ARKUSZ PRZYSTANKU
  // =====================================================================

  let sheet = null;

  function closeSheet() { if (sheet) { sheet.close(); sheet = null; } }

  /** Przystanek: lekcja w krokach. Powtórka: arkusz z przyciskiem startu. */
  function goStop(id) {
    if (!loaded()) return;
    const n = nodeById(ready() ? trail() : SL().buildTrail(ELM.SZLAK, SL().emptyState(), { isUmiem: function () { return false; }, setPercent: function () { return null; } }, "A1"), id);
    if (n && n.type === "lesson") { closeSheet(); location.hash = HASH + "/" + n.id; return; }
    openSheet(id);
  }

  function openSheet(id, opts) {
    if (!ready()) { ELM.app.withProfile("Szlak zapisuje postęp w profilu.", function () { openSheet(id, opts); }); return; }
    opts = opts || {};
    closeSheet();
    const body = el("div", { class: "sz-sheet-body" });
    sheet = ELM.dialogs.open({
      title: "", className: "dialog-sz sz-sheet", body: body, cancelValue: false,
      actions: [{ label: "Zamknij", value: false, autofocus: true }]
    });
    const sh = sheet;
    sh.result.then(function () { if (sheet === sh) sheet = null; });
    paintSheet(body, id, opts);
  }

  /** Czy przystanek leży w dalszej krainie niż bieżąca, a poprzednia nie ma zaliczonego testu końcowego (spec 3.3). */
  function recommendFirst(tr, n) {
    const cur = tr.current;
    if (!cur || n.levelIndex <= cur.levelIndex) return null;
    const prev = SL().LEVELS[n.levelIndex - 1];
    const passed = pd() ? pd().passedLevels() : {};
    return passed[prev] ? null : cur.level;
  }

  function paintSheet(body, id, opts) {
    const tr = trail();
    const n = nodeById(tr, id);
    const dlg = body.closest("dialog");
    if (!n) { body.replaceChildren(el("p", { text: "Nie ma takiego przystanku." })); return; }
    const title = dlg && dlg.querySelector(".dialog-title");
    if (title) title.textContent = n.stop.title;
    const parts = [];
    const st = n.current ? "current" : n.status;
    parts.push(el("p", { class: "sz-sheet-meta" }, [
      n.type === "lesson" ? positionText(n) : "Powtórka · " + n.unitTitle,
      " · ", el("strong", { class: "sz-state is-" + st, text: STATUS_TEXT[st] }),
      n.via === "start" ? " (pominięty testem poziomu)" : n.via === "skip" ? " (pominięty przez Ciebie)" : n.via === "quiz" ? " (quizem)" : n.via === "umiem" ? " (całe „Umiem”)" : n.via === "set" ? " (zestawem)" : n.via === "self" ? " (samooceną)" : ""
    ]));

    const rec = opts.force ? null : recommendFirst(tr, n);
    if (rec) {
      parts.push(el("div", { class: "sz-recommend", role: "note" }, [
        el("p", { text: "Zalecamy najpierw skończyć " + ACC[rec] + ". Dalsze krainy są otwarte, ale szlak podpowiada kolejność." }),
        el("button", { type: "button", class: "btn btn-secondary btn-small", onclick: function () { paintSheet(body, id, { force: true }); } }, "Mimo to otwórz")
      ]));
      body.replaceChildren.apply(body, parts);
      return;
    }

    if (n.type === "review") {
      parts.push(el("p", { text: "Sześć pytań z przystanków tego odcinka. Wynik nie blokuje dalszej drogi, błędne odpowiedzi trafiają do dziennika błędów." }));
      const r = ST().data().reviews[n.id];
      if (r) parts.push(el("p", { class: "tool-note", text: "Najlepszy wynik: " + r.best + "/" + r.of + "." }));
      parts.push(el("div", { class: "sz-sheet-actions" }, [
        el("button", { type: "button", class: "btn btn-primary", onclick: function () { startReview(n); } }, ELM.ui.withIcon("play", r ? "Powtórz jeszcze raz" : "Zacznij powtórkę"))
      ]));
      body.replaceChildren.apply(body, parts);
      return;
    }

    // punkty checklisty z „Umiem”
    const content = ELM.state.content;
    const textOf = {};
    content.levels.forEach(function (lv) { Object.keys(lv.content).forEach(function (cat) { lv.content[cat].essentials.forEach(function (e) { textOf[e.id] = e.text; }); }); });
    parts.push(el("h3", { class: "sz-sheet-h", text: "Czego się tu uczysz" }));
    parts.push(el("ul", { class: "sz-items" }, (n.stop.items || []).map(function (itemId) {
      const done = ELM.state.progress[itemId] === true;
      const cid = "sz-i-" + itemId;
      return el("li", null, el("label", { class: "sz-item", for: cid }, [
        el("input", { type: "checkbox", id: cid, checked: done, onchange: function (e) {
          ELM.app.setProgress(itemId, e.target.checked);
          paintSheet(body, id, Object.assign({}, opts, { force: true }));
          refreshView();
        } }),
        el("span", { text: String(textOf[itemId] || itemId).replace(/\s*\(.*\)\s*$/, "") })
      ]));
    })));

    // krok 1 i 2
    parts.push(el("ol", { class: "sz-steps" }, [
      el("li", null, [el("strong", { text: "Przeczytaj" }), el("a", { class: "btn btn-secondary btn-small", href: pageHref(n.stop), onclick: closeSheet }, ELM.ui.withIcon("file-text", "Otwórz stronę tematu"))]),
      el("li", null, [el("strong", { text: "Sprawdź się" }), el("span", { class: "sz-step-actions" }, [
        n.stop.quiz ? el("button", { type: "button", class: "btn btn-primary btn-small", onclick: function () { startQuiz(n); } }, ELM.ui.withIcon("play", "Quiz (4 pytania)")) : null,
        n.stop.set ? el("a", { class: "btn btn-secondary btn-small", href: setHref(n.stop), onclick: closeSheet }, "Zestaw ćwiczeń") : null,
        !n.stop.quiz && !n.stop.set ? el("a", { class: "btn btn-secondary btn-small", href: pageHref(n.stop), onclick: closeSheet }, "Ćwiczenie na stronie tematu") : null
      ])])
    ]));
    const qrec = ST().data().stops[n.id];
    if (qrec && qrec.via === "quiz" && typeof qrec.best === "number") parts.push(el("p", { class: "tool-note", text: "Najlepszy wynik quizu: " + qrec.best + "/4." }));

    // propozycja „Umiem” po quizie (nigdy automatycznie)
    const missing = (n.stop.items || []).filter(function (itemId) { return ELM.state.progress[itemId] !== true; });
    if (n.via === "quiz" && missing.length) {
      parts.push(el("div", { class: "ex-umiem", role: "status" }, [
        el("span", { class: "ex-umiem-icon", "aria-hidden": "true" }, ELM.icon("sparkles", { size: 20 })),
        el("div", { class: "ex-umiem-body" }, [
          el("p", null, [el("strong", { text: "Zaznaczyć „Umiem”? " }), "Quiz zaliczony. Zaznaczyć dla: " + n.stop.title + "?"]),
          el("p", { class: "ex-journal-actions" }, el("button", { type: "button", class: "btn btn-primary btn-small", onclick: function () {
            missing.forEach(function (itemId) { ELM.app.setProgress(itemId, true); });
            paintSheet(body, id, Object.assign({}, opts, { force: true }));
            refreshView();
          } }, ELM.ui.withIcon("check", "Zaznacz „Umiem”")))
        ])
      ]));
    }

    // zaliczone / pomiń
    const foot = [];
    const next = nextLesson(tr, n);
    if (n.status === "done") {
      foot.push(el("button", { type: "button", class: "btn btn-primary", onclick: function () { closeSheet(); if (next) openSheet(next.id); else refreshView(); } }, ELM.ui.withIcon("arrow-right", next ? "Zaliczone, dalej" : "Zaliczone")));
    }
    if (n.via === "skip") foot.push(el("button", { type: "button", class: "btn btn-secondary", onclick: function () { ST().unskipStop(n.id); paintSheet(body, id, Object.assign({}, opts, { force: true })); refreshView(); } }, "Cofnij pominięcie"));
    else if (n.status !== "done") foot.push(el("button", { type: "button", class: "btn btn-link", onclick: function () {
      ST().skipStop(n.id);
      closeSheet();
      refreshView();
    } }, "Pomiń ten przystanek"));
    if (foot.length) parts.push(el("div", { class: "sz-sheet-actions" }, foot));
    body.replaceChildren.apply(body, parts);
  }

  // =====================================================================
  // PUNKT STARTU
  // =====================================================================

  function startDialog() {
    ELM.app.withProfile("Punkt startu zapisuje się w profilu.", function () {
      const cur = startInfo();
      const form = el("form", { class: "sz-start-form" }, SL().LEVELS.map(function (lvl) {
        const id = "sz-start-" + lvl;
        return el("label", { class: "sz-start-opt lvl-" + lvl, for: id }, [
          el("input", { type: "radio", name: "sz-start", id: id, value: lvl, checked: cur.level === lvl }),
          el("span", { class: "sz-start-land", "aria-hidden": "true" }, ELM.ui.landIcon(lvl, { size: 22 })),
          el("span", { text: ELM.ui.landLabel(lvl) })
        ]);
      }));
      ELM.dialogs.open({
        title: "Zmień punkt startu",
        body: [el("p", { text: "Krainy przed punktem startu dostają status „pominięte”. Nie blokują niczego i można do nich wrócić." }), form],
        cancelValue: false,
        actions: [
          { label: "Anuluj", value: false },
          { label: "Zapisz", variant: "btn-primary", value: true, onClick: function () {
            const v = form.querySelector("input:checked");
            if (v) ST().setStart(v.value, "manual");
          } }
        ]
      }).result.then(function (ok) { if (ok) { refreshView(); if (ELM.app.refreshLearning) ELM.app.refreshLearning(); } });
    });
  }

  // =====================================================================
  // WIDOK
  // =====================================================================

  const parseRoute = ELM.trasy.szlak; // js/trasy.js

  function refreshView() { if (ELM.state.view === "szlak" && ELM.state.toolRoute.kind === "trail") render({ kind: "trail", open: null }, { keepScroll: true }); }

  /** Znak szlaku: biały, środkowy pas w kolorze krainy (zaliczony) albo szary, biały. Powtórka: namiot. */
  function mark(st, isReview) {
    if (isReview) return el("span", { class: "sz-circle", "aria-hidden": "true" }, [ELM.icon("tent", { size: 34 }), st === "done" ? el("span", { class: "sz-tick" }, ELM.icon("check", { size: 16 })) : null]);
    return el("span", { class: "sz-circle", "aria-hidden": "true" }, [
      st === "done" ? el("span", { class: "sz-paint" }) : null,
      st === "done" ? ELM.icon("check", { size: 32 }) : st === "skipped" ? ELM.icon("chevron-right", { size: 26 }) : null
    ]);
  }

  function nodeButton(n, geo) {
    const st = n.current ? "current" : n.status;
    const isReview = n.type === "review";
    const label = (isReview ? "Powtórka: " : "") + n.stop.title + ". " + (isReview ? "" : positionText(n) + ". ") + STATUS_TEXT[st] + (n.via === "start" ? " testem poziomu" : "") + ".";
    return el("li", { class: "sz-node is-" + st + (isReview ? " is-review" : "") + (n.id === drawFrom ? " is-fresh" : ""), style: "left:" + geo.x + "%;top:" + geo.y + "px", "data-stop": n.id, "data-page": n.stop.page ? pageHref(n.stop) : null }, [
      el("button", { type: "button", class: "sz-btn", "aria-label": label, "aria-haspopup": isReview ? "dialog" : null, onclick: function () { goStop(n.id); } }, [
        mark(st, isReview),
        el("span", { class: "sz-title", "aria-hidden": "true", text: isReview ? "Powtórka" : n.stop.title }),
        n.current ? el("span", { class: "sz-sign" + (geo.x < 48 ? " is-right" : ""), "aria-hidden": "true", text: "Idziemy dalej" }) : null
      ])
    ]);
  }

  /** Droga przez punkty [x %, y px], z pionowymi stycznymi: płynnie przechodzi z odcinka w odcinek. */
  function curve(pts) {
    return pts.map(function (q, i) {
      if (!i) return "M" + q[0] + " " + q[1];
      const p = pts[i - 1], my = (p[1] + q[1]) / 2;
      return "C" + p[0] + " " + my + " " + q[0] + " " + my + " " + q[0] + " " + q[1];
    }).join(" ");
  }

  let drawFrom = null; // przystanek zaliczony od poprzedniego rysowania Szlaku: jego środkowy pas właśnie się zamalowuje (CSS)

  /** Odcinek: tabliczka z nazwą (przykleja się u góry) i kawałek drogi. from, to: x drogi na wejściu i wyjściu. */
  function unitBlock(tr, unit, nodes, offset, landName, from, to) {
    const prog = SL().unitProgress(tr, unit.id);
    const geo = nodes.map(function (node, i) { return { x: BENDS[(offset + i) % BENDS.length], y: FIRST + i * ROW }; });
    const H = FIRST + nodes.length * ROW;
    const pt = function (g) { return [g.x, g.y]; };
    // Przebyty kawałek (oba końce zaliczone albo bieżący przystanek) ma kropki. Powtórka nie przerywa drogi.
    const past = nodes.map(function (x) { return x.current || x.status === "done"; });
    const walked = past.map(function (p, i) { return p || (nodes[i].type === "review" && !!past[i - 1] && !!past[i + 1]); });
    const start = from === null ? [54, 14] : [from, -23];
    let walk = walked[0] ? curve([start, pt(geo[0])]) : "";
    for (let i = 1; i < geo.length; i++) if (walked[i - 1] && walked[i]) walk += curve([pt(geo[i - 1]), pt(geo[i])]);
    if (prog.done === prog.total) walk += curve([pt(geo[geo.length - 1]), [to, H + 20]]);
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "sz-wire"); svg.setAttribute("viewBox", "0 0 100 " + H); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
    const all = curve([start].concat(geo.map(pt), [[to, H + 20]]));
    [[all, "sz-road-edge"], [all, "sz-road"], [walk, "sz-walk"]].forEach(function (x) {
      if (!x[0]) return;
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", x[0]); path.setAttribute("class", x[1]);
      svg.appendChild(path);
    });
    return el("section", { class: "sz-unit", "aria-labelledby": "sz-u-" + unit.id }, [
      el("div", { class: "sz-unit-head" }, [
        el("h3", { class: "sz-unit-title", id: "sz-u-" + unit.id }, [el("span", { class: "sz-unit-land", text: landName }), unit.title]),
        el("span", { class: "sz-unit-prog num" }, [prog.done + " z " + prog.total, el("span", { class: "visually-hidden", text: " przystanków zaliczonych" })])
      ]),
      el("div", { class: "sz-lane", style: "height:" + H + "px" }, [svg, el("ol", { class: "sz-stops" }, nodes.map(function (node, i) { return nodeButton(node, geo[i]); }))])
    ]);
  }

  /** Egzaminy po krainie: drogowskazy w bok od drogi. */
  function branchList(level, lv) {
    if (!lv.branches || !lv.branches.length) return null;
    const mine = ELM.examMy ? ELM.examMy.isMine : function () { return false; };
    return el("section", { class: "sz-branches", "aria-label": "Odnogi egzaminacyjne po " + level }, [
      el("ul", { class: "sz-branch-list" }, lv.branches.map(function (b) {
        return el("li", null, el("a", { class: "sz-branch", href: b.route }, [
          el("strong", { text: b.label }),
          el("span", { class: "sz-branch-note", text: (mine(b.exam) ? "Przypięty do Dziś. " : "") + b.note })
        ]));
      }))
    ]);
  }

  let toFill = []; // zwinięte krainy bez przystanków, uzupełniane w wolnych chwilach
  function once(fn) { let done = false; return function () { if (!done) { done = true; fn(); } }; }
  function fillLater() {
    const list = toFill, idle = window.requestIdleCallback || function (f) { return setTimeout(f, 200); };
    const next = function () { if (list !== toFill || !list.length) return; list.shift()(); idle(next); };
    if (list.length) idle(next);
  }
  function levelSection(tr, lv, curLevel) {
    const level = lv.level;
    const p = SL().levelProgress(tr, level);
    const skipped = SL().LEVELS.indexOf(level) < tr.startIndex && p.percent < 100;
    const passed = ELM.levelFinal ? ELM.levelFinal.passedText(level) : null;
    const isCur = curLevel === level;
    const name = ELM.ui.LANDS[level].name;
    const known = lands()[level];
    const open = typeof known === "boolean" ? known : isCur || (!curLevel && level === startInfo().level);
    // Krainy pominięte testem nie pokazują „0 z 22”: to nie jest brak postępu
    const count = skipped ? (startInfo().source === "test" ? "Znasz to z testu" : "Przed punktem startu") : p.done + " z " + p.total;
    const unitNow = isCur ? SL().unitProgress(tr, tr.current.unitId) : null;
    const head = el("summary", { class: "sz-level-head", onclick: function () { rememberLand(level, !box.open); } }, [
      ELM.sceny.scena(level, { lazy: !open }),
      el("div", { class: "sz-level-text" }, [
        el("p", { class: "sz-level-sub", text: level + (unitNow ? " · odcinek " + unitNow.index + " z " + lv.units.length : "") + (passed ? " · " + passed.replace(level + " ", "") : "") }),
        el("h2", { class: "sz-level-title", id: "sz-l-" + level, text: name })
      ]),
      el("span", { class: "sz-level-count num" }, [count, skipped ? null : el("span", { class: "visually-hidden", text: " przystanków zaliczonych" })]),
      el("span", { class: "sz-level-chevron", "aria-hidden": "true" }, ELM.icon("chevron-down", { size: 22 }))
    ]);

    // Wszystkie przystanki krainy leżą na jednej drodze: x na styku odcinków liczymy z sąsiednich zakrętów
    let offset = 0;
    const parts = lv.units.map(function (u) {
      const nodes = tr.nodes.filter(function (x) { return x.unitId === u.id; });
      const from = offset, to = offset + nodes.length;
      offset = to;
      return { unit: u, nodes: nodes, offset: from, from: from ? joint(from) : null, to: joint(to) };
    });
    parts[parts.length - 1].to = 50;
    const ground = el("div", { class: "sz-ground kraina-grunt" });
    // Zwinięta kraina dostaje przystanki dopiero w wolnej chwili albo przy otwarciu: start Szlaku rysuje tylko to, co widać
    const fill = once(function () {
      groundParts().forEach(function (n) { ground.appendChild(n); });
      ELM.sceny.podloze(ground, level);
    });
    const groundParts = function () { return parts.map(function (x) { return unitBlock(tr, x.unit, x.nodes, x.offset, name, x.from, x.to); }).concat([
      el("a", { class: "sz-end", href: lv.finalTest }, [
        el("span", { class: "sz-end-mark", "aria-hidden": "true" }),
        el("span", { class: "sz-title", text: "Koniec krainy: test " + level })
      ]),
      branchList(level, lv),
      el("p", { class: "sz-ground-links" }, el("a", { href: ELM.app.levelHash(level) }, "Lista umiejętności " + level))
    ]).filter(Boolean); };
    const cls = "sz-level lvl-" + level + (skipped ? " is-skipped" : "") + (isCur ? " is-current" : "");
    const box = el("details", { class: cls, "aria-labelledby": "sz-l-" + level, "data-level": level }, [head, ground]);
    if (open || isCur) fill(); else { toFill.push(fill); box.addEventListener("toggle", fill); }
    box.open = open;
    return box;
  }

  function joint(i) { return (BENDS[(i - 1) % BENDS.length] + BENDS[i % BENDS.length]) / 2; }

  // Otwarte i zwinięte krainy: domyślnie tylko bieżąca; wybór ucznia pamiętany do końca wizyty (sessionStorage, osobno dla profili)
  let landsMemory = {};
  function landsKey() { const p = ELM.app.getActiveProfile(); return "elm_szlak_krainy." + (p && p.id || ""); }
  function lands() {
    try { return JSON.parse(sessionStorage.getItem(landsKey())) || landsMemory[landsKey()] || {}; } catch (e) { return landsMemory[landsKey()] || {}; }
  }
  function rememberLand(level, open) {
    const all = Object.assign({}, lands());
    all[level] = open;
    landsMemory[landsKey()] = all;
    try { sessionStorage.setItem(landsKey(), JSON.stringify(all)); } catch (e) { /* bez zapisu: wystarczy pamięć karty */ }
  }

  // =====================================================================
  // POŁOŻENIE NA STRONIE: start i „Wróć do mojego przystanku”
  // =====================================================================

  function topEdge() { const t = document.getElementById("topbar"); return Math.max(0, t ? t.getBoundingClientRect().bottom : 0); }
  function bottomEdge() { const t = document.getElementById("tabbar"); return window.innerHeight - (t ? t.offsetHeight : 0); }

  /** Start: bieżący przystanek w połowie ekranu, a nad nim cała nazwa krainy (albo przyklejona tabliczka odcinka z nazwą krainy). */
  function placeStart(here) {
    U.setScroll(0);
    if (!here || !here.offsetWidth) return;
    const top = topEdge(), floor = bottomEdge();
    const land = here.closest("details").getBoundingClientRect().top - top;
    const node = here.getBoundingClientRect();
    const center = node.top + node.height / 2 - (top + floor) / 2;
    // Nazwa krainy zmieści się razem z przystankiem? Wtedy ekran zaczyna się od sceny, a nie od jej uciętego kawałka
    U.setScroll(center > land && node.bottom - land <= floor - 8 ? land : center);
  }

  let headWatcher = null;
  /** Gdy scena z nazwą krainy wyjedzie nad ekran, nazwę pokazuje przyklejona tabliczka odcinka (.is-past-head). */
  function watchHeads(view) {
    if (headWatcher) headWatcher.disconnect();
    if (!window.IntersectionObserver) return;
    headWatcher = new IntersectionObserver(function (list) {
      list.forEach(function (e) { e.target.closest(".sz-level").classList.toggle("is-past-head", !e.isIntersecting && e.boundingClientRect.top < 200); });
    }, { rootMargin: "-" + Math.round(topEdge()) + "px 0px 0px 0px" });
    view.querySelectorAll(".sz-level-title").forEach(function (h) { headWatcher.observe(h); });
  }

  let watcher = null;

  /** Przycisk na dole ekranu, gdy bieżącego przystanku nie widać (także w zwiniętej krainie). */
  function returnButton(here, level) {
    if (watcher) { watcher.disconnect(); watcher = null; }
    if (!here || !window.IntersectionObserver) return null;
    const btn = el("button", { type: "button", class: "btn btn-primary btn-small sz-return", hidden: true, onclick: function () {
      const land = here.closest("details");
      if (land && !land.open) { land.open = true; rememberLand(level, true); }
      here.scrollIntoView({ block: "center", behavior: ELM.reducedMotion && ELM.reducedMotion() ? "auto" : "smooth" });
      here.querySelector("button").focus({ preventScroll: true });
    } }, ELM.ui.withIcon("map-pin", "Wróć do mojego przystanku"));
    watcher = new IntersectionObserver(function (list) { btn.hidden = list[list.length - 1].isIntersecting; }, { rootMargin: "-64px 0px -64px 0px" });
    watcher.observe(here);
    return el("div", { class: "sz-return-row" }, btn);
  }

  /** Ostatni stempel odcinka z paszportu albo null. */
  function lastStamp(tr) {
    const stamps = ELM.paszportStore.paszport.data().stamps;
    return ELM.paszportLogic.units(tr).filter(function (u) { return stamps[u.id]; }).reduce(function (best, u) {
      return !best || stamps[u.id].at >= best.at ? { level: u.level, title: u.title, at: stamps[u.id].at } : best;
    }, null);
  }

  /** Siedem dni od poniedziałku: ślad buta w dniu nauki, namiot w dniu odpoczynku (kolumna obok drogi, Dziś). */
  function weekRow() {
    const week = ELM.learn.week(pd().activityDays(), ELM.learn.today());
    const NAMES = ["poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota", "niedziela"];
    const TEXT = { active: ": dzień nauki", rest: ": odpoczynek", today: ": dziś", ahead: ": jeszcze przed Tobą", before: "" };
    return el("ol", { class: "week-row", "aria-label": "Ten tydzień" }, week.map(function (d, i) {
      const icon = { active: "footprints", rest: "tent" }[d.state];
      return el("li", { class: "week-cell is-" + d.state + (d.day === ELM.learn.today() ? " is-today" : "") }, [
        el("span", { class: "week-mark", "aria-hidden": "true" }, icon ? ELM.icon(icon, { size: 18 }) : null),
        el("span", { "aria-hidden": "true", text: ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"][i] }),
        d.state === "rest" ? el("span", { class: "week-rest", "aria-hidden": "true", text: "odpo\u00ADczynek" }) : null,
        el("span", { class: "visually-hidden", text: NAMES[i] + TEXT[d.state] })
      ]);
    }));
  }

  function weekBlock() {
    const n = ELM.learn.week(pd().activityDays(), ELM.learn.today()).filter(function (d) { return d.state === "active"; }).length;
    return [el("h2", { class: "sz-side-title", text: n ? n + " " + plural(n, "dzień", "dni", "dni") + " nauki w tym tygodniu" : "Ten tydzień dopiero się zaczyna" }), weekRow()];
  }

  /** Kolumna obok drogi (od 1000 px): odcinek, tydzień, ostatni stempel. Na telefonie zostaje sam punkt startu. */
  function sideColumn(tr, cur, start) {
    const unit = cur ? SL().unitProgress(tr, cur.unitId) : null;
    const left = unit ? unit.total - unit.done : 0;
    const stamp = lastStamp(tr);
    const startText = start.source === "test" ? "z testu poziomu" : start.source === "manual" ? "wybrany przez Ciebie" : "domyślny";
    return el("aside", { class: "sz-side", "aria-label": "Twój odcinek i tydzień" }, [
      el("section", { class: "sz-side-card" }, cur ? [
        el("h2", { class: "sz-side-title", text: cur.unitTitle }),
        el("p", { text: left === 1 ? "Został 1 przystanek do stempla." : (left > 1 && left < 5 ? "Zostały " : "Zostało ") + left + " " + plural(left, "przystanek", "przystanki", "przystanków") + " do stempla." }),
        el("button", { type: "button", class: "btn btn-primary lvl-" + cur.level, onclick: function () { goStop(cur.id); } }, cur.stop.title)
      ] : [el("h2", { class: "sz-side-title", text: "Cały szlak za Tobą" }), el("p", { text: "Od punktu startu nie został żaden przystanek." })]),
      el("section", { class: "sz-side-card" }, weekBlock()),
      ELM.motywacja.kafelWyprawy("sz-side-card"),
      el("section", { class: "sz-side-card sz-side-stamp lvl-" + (stamp || cur || { level: "A1" }).level + (stamp ? "" : " is-empty") }, [
        ELM.sceny.stempel((stamp || cur || { level: "A1" }).level),
        el("div", null, stamp
          ? [el("h2", { class: "sz-side-title", text: "Ostatni stempel" }), el("p", { text: stamp.title }), el("a", { href: ELM.motywacja.HASH }, "Zobacz paszport")]
          : [el("h2", { class: "sz-side-title", text: "Pierwszy stempel" }), el("p", { text: "Dostaniesz go na końcu odcinka." })])
      ]),
      el("p", { class: "sz-start-note" }, ["Punkt startu: " + ELM.ui.landLabel(start.level) + " (" + startText + "). ", el("button", { type: "button", class: "btn btn-link", onclick: startDialog }, "Zmień punkt startu")])
    ]);
  }

  const seen = {}; // bieżący przystanek przy poprzednim rysowaniu Szlaku (profil → id, w tej wizycie)

  /** Pierwsze uruchomienie (nowy profil bez wybranego punktu startu i bez testu). */
  function firstRun() {
    return el("section", { class: "card sz-first", "aria-labelledby": "sz-first-title" }, [
      el("h2", { class: "sz-first-title", id: "sz-first-title", text: "Od czego zaczynamy?" }),
      el("p", { text: "Szlak to jedna droga przez sześć krain, od Polany po Szczyt. Możesz zacząć od początku albo zrobić krótki test poziomu, a szlak ustawi się tam, gdzie warto zacząć." }),
      el("div", { class: "tool-actions" }, [
        el("a", { class: "btn btn-primary", href: ELM.levelTest ? ELM.levelTest.HASH : "#/test-poziomu" }, ELM.ui.withIcon("target", "Zrób test poziomu (6 min)")),
        el("button", { type: "button", class: "btn btn-secondary", onclick: function () { ST().setStart("A1", "default"); refreshView(); } }, "Zacznij od A1")
      ])
    ]);
  }

  function needsFirstRun() {
    const st = ST().data();
    return !st.start && !testLevel() && !Object.keys(st.stops).length && !Object.keys(st.reviews).length && !Object.keys(ELM.state.progress).length;
  }

  function render(route, opts) {
    opts = opts || {};
    route = route || parseRoute(location.hash) || { kind: "trail", open: null };
    const view = document.getElementById("view");
    const scroll = opts.keepScroll ? U.getScroll() : 0;
    view.className = "view tool-view sz-view";
    view.dataset.file = HASH;
    view.replaceChildren();
    document.title = "Szlak · English Levels Map";
    if (!ready()) {
      view.appendChild(el("p", { class: "tool-note", role: "status", text: "Wczytuję Szlak…" }));
      return;
    }
    const tr = trail();
    const start = startInfo();
    const cur = tr.current;
    view.style.setProperty("--sz-top", (document.getElementById("topbar") || view).offsetHeight + "px");
    view.appendChild(el("h1", { class: "visually-hidden", text: "Szlak" }));
    if (needsFirstRun()) view.appendChild(firstRun());

    const curLevel = cur ? cur.level : null;
    const profile = ELM.app.getActiveProfile().id, before = seen[profile], moved = before !== (cur && cur.id);
    const beforeNode = moved && before ? nodeById(tr, before) : null;
    toFill = [];
    drawFrom = beforeNode && beforeNode.status === "done" ? before : null;
    view.appendChild(el("div", { class: "sz-layout" }, [
      el("div", { class: "sz-lands" }, ELM.SZLAK.levels.map(function (lv) { return levelSection(tr, lv, curLevel); })),
      sideColumn(tr, cur, start)
    ]));

    const here = cur ? view.querySelector('[data-stop="' + cur.id + '"]') : null;
    const back = returnButton(here, curLevel);
    if (back) view.appendChild(back);

    if (opts.keepScroll) U.setScroll(scroll);
    else if (ELM.motion && ELM.motion.direction() === "back" && !moved) {
      // powrót z tematu: Szlak zostaje tam, gdzie był (js/motion.js, placeView)
    } else {
      view.dataset.ownScroll = "1";
      // Pierwsza wizyta zaczyna się od pytania „Od czego zaczynamy?”, więc ekran zostaje na górze
      if (view.querySelector(".sz-first")) U.setScroll(0); else placeStart(here);
    }
    fillLater();
    watchHeads(view);
    drawFrom = null;
    seen[profile] = cur && cur.id;
    if (route.open) {
      history.replaceState(null, "", HASH); // adres wraca do #/szlak, odświeżenie nie otwiera arkusza ponownie
      goStop(route.open);
    }
  }

  /** Link „Zobacz Polanę na szlaku” na stronie poziomu. */
  function levelLink(level) {
    if (!loaded()) return null;
    return el("a", { class: "btn btn-link btn-small sz-level-link", href: HASH }, ELM.ui.withIcon("route", "Zobacz " + ACC[level] + " na szlaku"));
  }

  /** Przystanek dla lekcji w krokach (js/lekcja.js): { node, next, trail } albo null. next: następny otwarty przystanek. */
  function stopInfo(id) {
    const tr = trail(), n = nodeById(tr, id);
    return n && n.type === "lesson" ? { node: n, next: nextLesson(tr, n), trail: tr } : null;
  }

  /** Zadania quizu przystanku (Promise; [] bez quizu). */
  function stopQuiz(n) {
    if (!n.stop.quiz) return Promise.resolve([]);
    return loadQuizzes(n.level).then(function () { const q = quizById(n.stop.quiz); return q ? quizItems(q) : []; });
  }

  /** Kafel „Szlak” w Statystykach: zaliczone przystanki na poziom i średni wynik quizów. */
  function statsTile() {
    if (!ready()) return null;
    const tr = trail();
    const st = ST().data();
    const avg = SL().quizAverage(st);
    const rows = SL().LEVELS.map(function (lvl) {
      const p = SL().levelProgress(tr, lvl);
      return el("li", { class: "sz-st-row lvl-" + lvl }, [
        el("span", { class: "sz-st-name", text: ELM.ui.landLabel(lvl) }),
        el("span", { class: "sz-st-bar", "aria-hidden": "true" }, el("span", { class: "sz-st-fill", style: "width:" + p.percent + "%" })),
        el("span", { class: "sz-st-n num", text: p.done + "/" + p.total })
      ]);
    });
    const quizzes = Object.keys(st.stops).filter(function (id) { return st.stops[id].via === "quiz"; }).length;
    return el("section", { class: "card st-tile st-wide", "aria-labelledby": "st-szlak" }, [
      el("h2", { class: "tile-title", id: "st-szlak", text: "Szlak" }),
      el("ul", { class: "sz-st-list" }, rows),
      el("p", { class: "tool-note", text: avg === null ? "Quizy przystanków: jeszcze żadnego. Zaliczenie od 3 z 4 pytań." : "Quizy przystanków: " + quizzes + " " + plural(quizzes, "podejście", "podejścia", "podejść") + ", średni wynik " + avg + "%." }),
      el("p", null, el("a", { class: "btn btn-link btn-small", href: HASH }, "Otwórz szlak"))
    ]);
  }

  ELM.szlak = {
    stopInfo: stopInfo, stopQuiz: stopQuiz, reviewItems: reviewItems, rewardScreen: rewardScreen, levelLink: levelLink, weekRow: weekRow, statsTile: statsTile, LOC: LOC, ACC: ACC,
    HASH: HASH, parseRoute: parseRoute, render: render, loaded: loaded, ready: ready,
    current: current, trailNow: trailNow, levelInfo: levelInfo, startLevel: startLevelId, barFor: barFor, openSheet: openSheet, goStop: goStop, startQuiz: startQuiz, positionText: positionText
  };
})(window.ELM);
