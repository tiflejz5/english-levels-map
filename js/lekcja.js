/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * lekcja.js — lekcja w krokach (paczka v11, spec 16): #/szlak/<idPrzystanku>, pełny ekran, pasek kroków, jeden przycisk na dole.
 *
 *   zgadnij → zasada (1–3 karty) → pułapka → sprawdzam się → z wcześniejszej drogi → poprawka → wynik
 *
 * Kolejka kroków, karty i wynik: js/lekcja-logic.js. Pytania rysuje i ocenia silnik zadań (ELM.exercises.startSingle), pełny
 * ekran i pasek daje js/sesja.js (.lk-card, [data-ses-total]). Odpowiedź zapisuje się przy „Sprawdź”, a wynik przystanku po
 * ostatnim liczonym pytaniu, więc zamknięcie karty niczego nie gubi. Przerwana lekcja czeka do końca dnia (sessionStorage).
 *
 * KONIEC ZALICZONEJ LEKCJI to ekran nagrody (spec 17, js/nagrody.js) z nagłówkiem, wynikiem i przyciskami, a pod nim błędy
 * i „Umiem”. Wielkość nagrody (przystanek, odcinek, kraina) ustala się przy zapisie wyniku i trafia do stanu lekcji,
 * więc odświeżenie strony w trakcie animacji pokazuje ją jeszcze raz.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const U = ELM.utils;
  const el = U.el;

  function L() { return ELM.lekcjaLogic; }
  function pd() { return ELM.profileData; }

  let cur = null; // { hash, key, info, page, cards, exercise, bank: { id: zadanie }, state, make }

  // =====================================================================
  // STAN W KARCIE PRZEGLĄDARKI
  // =====================================================================

  function save() {
    try { sessionStorage.setItem(cur.key, JSON.stringify(cur.state)); } catch (e) { /* bez zapisu: lekcja działa dalej, tylko nie przetrwa odświeżenia */ }
  }

  function saved(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch (e) { return null; }
  }

  /** Wyjście z lekcji: skończona znika, przerwana czeka w sessionStorage. */
  function leave() {
    if (!cur || location.hash === cur.hash) return;
    if (L().isDone(cur.state)) try { sessionStorage.removeItem(cur.key); } catch (e) { /* brak dostępu */ }
    cur = null;
  }
  window.addEventListener("hashchange", leave);

  /** Lekcja trwa do ekranu wyniku: po ostatnim „Sprawdź” stan jest już skończony, ale pytanie z wyjaśnieniem nadal widać. */
  function running() { return !!cur && location.hash === cur.hash && !(L().isDone(cur.state) && document.querySelector("#view .lk-card.is-result")); }

  // =====================================================================
  // PRZYGOTOWANIE
  // =====================================================================

  /** Zaliczone przystanki tej samej krainy z zadaniami i dniem, w którym uczeń ostatnio je widział. */
  function earlierSources(info) {
    const done = info.trail.nodes.filter(function (n) { return n.type === "lesson" && n.level === info.node.level && n.status === "done" && n.id !== info.node.id; });
    const seen = {};
    pd().attempts().items.forEach(function (a) { if (a.setId && a.day > (seen[a.setId] || "")) seen[a.setId] = a.day; });
    const stops = ELM.szlakStore.data().stops;
    return Promise.all(done.map(function (n) {
      const load = n.stop.quiz ? ELM.szlak.stopQuiz(n) : n.stop.set ? setItems(n.stop.set) : Promise.resolve([]);
      return load.then(function (items) {
        const at = stops[n.id] ? String(stops[n.id].at || "").slice(0, 10) : "";
        return { stop: n.id, title: n.stop.title, seen: seen[n.stop.quiz || n.stop.set] || at, items: items.filter(function (it) { return it.type !== "dictation" && it.kind !== "listening"; }) };
      });
    }));
  }

  function setItems(id) {
    return ELM.exercises.loadSets([id]).then(function (sets) { return sets.length ? ELM.exercises.playablePool(sets[0].items) : []; });
  }

  function load(info) {
    const n = info.node, stop = n.stop;
    const text = ELM.NIEZBEDNIK.pages[stop.page + ".md"];
    const ast = ELM.markdown.parse(text || "");
    return Promise.all([ELM.szlak.stopQuiz(n), earlierSources(info)]).then(function (r) {
      if (stop.quiz && !r[0].length) throw new Error("Nie wczytano quizu " + stop.quiz); // samoocena jest tylko dla przystanków bez pytań
      if (r[0].length || !stop.set) return [r[0], r[1], r[0].length ? "quiz" : "self"];
      return setItems(stop.set).then(function (items) { return [items, r[1], items.length ? "set" : "self"]; });
    }).then(function (r) {
      const items = r[0], sources = r[1], mode = r[2];
      const cards = L().lessonCards(ast);
      const bank = {}, from = {};
      sources.forEach(function (s) { from[s.stop] = s.title; s.items.forEach(function (it) { bank[it.id] = it; }); });
      items.forEach(function (it) { bank[it.id] = it; });
      // Zgadywanka to szybki wybór: w zestawie z różnymi typami pierwsze pytanie z odpowiedziami do wyboru
      const guess = mode === "quiz" ? items[0] : items.find(function (it) { return it.type === "multiple-choice"; });
      const base = { stop: n.id, day: ELM.learn.today(), mode: mode, ids: items.map(function (it) { return it.id; }), guess: guess ? guess.id : null, rules: cards.rules.length, trap: !!cards.trap };
      return {
        info: info, page: "#/" + stop.page, cards: cards, exercise: L().exercise(ast), bank: bank, from: from, base: base,
        make: function () { return L().create(Object.assign({}, base, { day: ELM.learn.today(), earlier: L().pickEarlier(sources, Math.random) })); }
      };
    });
  }

  // =====================================================================
  // KROKI
  // =====================================================================

  function restart() { cur.state = cur.make(); save(); show(); }

  function advance() { cur.state = L().next(cur.state); save(); show(); }

  /** Odpowiedź: zapis kroku, a po ostatnim liczonym pytaniu także wyniku przystanku. */
  function record(res) {
    const before = L().checksDone(cur.state);
    cur.state = L().answer(cur.state, res);
    if (!before && L().checksDone(cur.state)) {
      const r = L().result(cur.state), n = cur.info.node, ST = ELM.szlakStore;
      ELM.motywacja.sync(); // stemple sprzed tego wyniku
      const trailBefore = ELM.szlak.trailNow();
      if (r.mode === "quiz") ST.recordQuiz(n.id, r.score);
      else if (r.mode === "set") pd().saveSetScore(n.stop.set, r.score, r.total);
      else if (r.passed) ST.recordSelf(n.id);
      ELM.motywacja.sync(); // stempel zapisany, zanim ruszy animacja
      if (r.passed) cur.state.reward = ELM.nagrodyLogic.rozpoznaj(trailBefore, ELM.szlak.trailNow(), n.id);
    }
    save();
  }

  function show() {
    U.setScroll(0);
    if (L().isDone(cur.state)) return resultScreen();
    const step = L().current(cur.state);
    if (step.k === "rule") return card(cur.cards.rules[step.n]);
    if (step.k === "trap") return card(cur.cards.trap);
    if (step.k === "self") return selfCheck();
    if (!cur.bank[step.id]) return advance(); // zadanie zniknęło z banku
    question(step);
  }

  function progressNode() {
    const p = L().progress(cur.state);
    return el("div", { hidden: true, "data-ses-done": String(p.done), "data-ses-total": String(p.total) });
  }

  function question(step) {
    const item = cur.bank[step.id];
    const checks = cur.state.queue.filter(function (s) { return s.k === "check"; });
    const uncounted = step.k === "guess" || step.k === "fix"; // poza statystykami i dziennikiem: liczy się pierwsza próba
    const text = {
      guess: ["Zgadnij", "Jeszcze tego nie było. Strzelaj."],
      check: ["Sprawdzam się · " + (checks.indexOf(step) + 1) + " z " + checks.length, ""],
      earlier: ["Z wcześniejszej drogi", "Przystanek: " + cur.from[step.from]],
      fix: ["Poprawka", "To pytanie już było. Spróbuj jeszcze raz."]
    }[step.k];
    const task = item.type === "multiple-choice" ? "" : ELM.exercises.TYPE_LABEL[item.type] + ".";
    const mine = cur;
    ELM.exercises.startSingle({
      item: item, lesson: true, title: "Przystanek: " + cur.info.node.stop.title, noJournal: uncounted,
      back: { href: ELM.szlak.HASH, label: "Wróć na szlak" },
      progress: progressNode,
      hooks: {
        label: text[0], lead: [text[1], task].filter(Boolean).join(" "), noLog: uncounted, noActivity: true,
        checked: function (p) { record({ ok: p.res.correct, points: p.res.points, max: p.res.max, skipped: p.res.skipped, journal: !!p.journal }); }
      },
      // Silnik po oddaniu wyniku ustawia jeszcze przewinięcie i fokus, więc następny krok rysujemy zaraz po nim
      onDone: function () { Promise.resolve().then(function () { if (cur === mine) show(); }); }
    });
  }

  // =====================================================================
  // KARTY
  // =====================================================================

  /** Ekran lekcji poza pytaniami. dock: przyciski na dole, pierwszy jest główny (Enter). reward: ekran nagrody z własnym nagłówkiem i przyciskami. */
  function screen(o) {
    const view = document.getElementById("view");
    const n = cur.info.node;
    view.className = "view tool-view lk-view";
    view.dataset.file = cur.hash;
    document.title = n.stop.title + " · Szlak · English Levels Map";
    const title = o.reward ? o.reward.querySelector("h1") : el("h1", { class: "lk-title", text: o.title });
    title.tabIndex = -1;
    view.replaceChildren(el("section", { class: "lk-card " + (o.cls || ""), "data-level": n.level }, [
      progressNode(),
      el("a", { class: "lk-exit", hidden: true, href: ELM.szlak.HASH }, "Wróć na szlak"), // krzyżyk w js/sesja.js
      o.reward ? null : el("div", { class: "lk-head" }, [
        el("p", { class: "lk-kicker", text: o.kicker }),
        el("a", { class: "lk-page", href: cur.page }, "Cała lekcja")
      ]),
      o.reward || title
    ].concat(o.body, o.reward ? null : el("div", { class: "tool-actions lk-dock" }, o.dock))));
    title.focus({ preventScroll: true });
  }

  function button(text, onclick, secondary) { return el("button", { type: "button", class: "btn " + (secondary ? "btn-secondary" : "btn-primary"), onclick: onclick }, text); }

  function md(blocks, cls) {
    const box = el("div", { class: "md lk-md" + (cls ? " " + cls : "") }, ELM.markdown.render(blocks));
    ELM.callouts.apply(box);
    return box;
  }

  function pairsNode(pairs) {
    return el("ul", { class: "lk-pairs" }, pairs.map(function (p) {
      return el("li", null, [
        el("p", { class: "lk-en", lang: "en" }, ELM.markdown.inline(p.en)),
        el("p", { class: "lk-pl" }, [p.label ? p.label + ": " : null, ELM.markdown.inline(p.pl)])
      ]);
    }));
  }

  function card(c) {
    const q = cur.state.queue, name = cur.info.node.stop.title;
    const after = q[cur.state.at + 1];
    const body = [];
    if (c.kind === "trap") body.push(el("div", { class: "lk-trap" }, md(c.blocks)));
    else {
      if (c.blocks) body.push(c.kind === "intro" ? md(c.blocks, "lk-intro") : el("div", { class: "lk-block" + (c.table ? " is-table" : "") }, md(c.blocks)));
      if (c.pairs) body.push(pairsNode(c.pairs));
      if (c.lines) body.push(el("div", { class: "lk-block lk-dialog", lang: "en" }, c.lines.map(function (l) { return el("p", null, ELM.markdown.inline(l)); })));
    }
    screen({
      cls: "is-" + c.kind,
      kicker: c.kind === "intro" ? "Zasada" : name + " · " + { rule: "zasada", examples: "przykłady", trap: "pułapka" }[c.kind],
      title: c.kind === "intro" ? name : c.kind === "trap" ? "Tu łatwo o błąd" : c.title,
      body: body,
      dock: [button(after && (after.k === "check" || after.k === "self") ? "Sprawdzam się" : "Dalej", advance)]
    });
  }

  /** Przystanek bez pytań w banku: ćwiczenie z podstrony, odpowiedzi do porównania i samoocena. */
  function selfCheck() {
    const ex = cur.exercise;
    const finish = function (ok) { return function () { record({ ok: ok }); show(); }; };
    const rate = [button("Wyszło mi", finish(true)), button("Jeszcze nie", finish(false), true)];
    const answers = ex && ex.answers.length ? el("div", { class: "lk-block lk-answers", hidden: true, tabindex: "-1" }, [el("h2", { class: "lk-sub", text: "Odpowiedzi" }), md(ex.answers)]) : null;
    screen({
      cls: "is-self", kicker: "Sprawdzam się", title: "Ćwiczenie",
      body: [
        el("p", { class: "lk-note", text: answers ? "Odpowiedz w myślach albo na kartce, a potem porównaj." : "Odpowiedz w myślach albo na kartce." }),
        el("div", { class: "lk-block" }, md(ex ? ex.blocks : [])),
        answers
      ],
      dock: answers ? [button("Pokaż odpowiedzi", function (e) {
        const dock = e.currentTarget.parentNode;
        answers.hidden = false;
        dock.replaceChildren.apply(dock, rate);
        answers.focus({ preventScroll: true });
        answers.scrollIntoView({ block: "start", behavior: ELM.reducedMotion && ELM.reducedMotion() ? "auto" : "smooth" });
      })] : rate
    });
  }

  // =====================================================================
  // WYNIK
  // =====================================================================

  function scoreLine(r) {
    if (r.mode === "self") return "Przeczytaj całą lekcję i wróć do ćwiczenia, kiedy zechcesz.";
    return r.score + " z " + r.total + (r.mode === "set" ? " punktów" : "") + " za pierwszym razem. Do zaliczenia potrzeba " + r.need + ".";
  }

  /** „Umiem” zaznacza tylko uczeń. */
  function umiem(node) {
    const missing = (node.stop.items || []).filter(function (id) { return ELM.state.progress[id] !== true; });
    if (!missing.length) return null;
    const box = el("p", { class: "lk-umiem", role: "status" }, el("button", { type: "button", class: "btn btn-secondary", onclick: function () {
      missing.forEach(function (id) { ELM.app.setProgress(id, true); });
      box.replaceChildren(ELM.icon("check", { size: 18 }), " Zaznaczono „Umiem”.");
    } }, "Zaznacz „Umiem” przy tym temacie"));
    return box;
  }

  /** Koniec zaliczonej lekcji: przystanek, odcinek ze stemplem albo kraina. */
  function rewardNode(r, info) {
    const reward = cur.state.reward || ELM.nagrodyLogic.rozpoznaj(info.trail, info.trail, info.node.id);
    const fresh = !cur.rewardShown;
    cur.rewardShown = true;
    return ELM.szlak.rewardScreen({
      reward: reward, trail: info.trail, node: info.node, next: info.next, fresh: fresh,
      score: r.score, total: r.mode === "self" ? 0 : r.total,
      scoreText: { quiz: "za pierwszym razem", set: "punktów za pierwszym razem", self: "Zaliczone według Twojej oceny" }[r.mode],
      items: cur.base.ids.map(function (id) { return cur.bank[id]; })
    });
  }

  function resultScreen() {
    const r = L().result(cur.state);
    const info = ELM.szlak.stopInfo(cur.info.node.id); // świeży stan Szlaku, już z tym wynikiem
    const node = info.node;
    const wrong = r.wrong.filter(function (id) { return cur.bank[id]; });
    ELM.markActivity(); // skończona lekcja = dzień nauki
    screen({
      cls: "is-result", reward: r.passed ? rewardNode(r, info) : null, kicker: node.stop.title, title: "Jeszcze nie tym razem",
      body: [
        r.passed ? null : el("p", { class: "lk-score", text: scoreLine(r) }),
        wrong.length ? el("div", { class: "lk-block" }, [
          el("h2", { class: "lk-sub", text: "Do powtórzenia" }),
          el("ul", { class: "lk-wrong" }, wrong.map(function (id) {
            const it = cur.bank[id];
            return el("li", null, [el("span", { text: ELM.exercises.itemSummary(it) }), el("strong", { text: ELM.exercises.modelAnswer(it) })]);
          })),
          r.journal ? el("p", { class: "lk-note" }, ["Wróci w powtórkach. ", el("a", { href: "#/powtorki/moje-bledy" }, "Dziennik błędów")]) : null
        ]) : null,
        r.passed ? umiem(node) : null
      ],
      dock: [button("Spróbuj jeszcze raz", restart), el("a", { class: "btn btn-link", href: "#/dzis" }, "Na dziś wystarczy")]
    });
    if (ELM.app.refreshLearning) ELM.app.refreshLearning();
  }

  // =====================================================================
  // WEJŚCIE
  // =====================================================================

  function message(text) {
    const view = document.getElementById("view");
    view.className = "view tool-view lk-view";
    view.replaceChildren(el("p", { class: "tool-note", role: "status", text: text }));
    return view;
  }

  function render(route) {
    const hash = ELM.szlak.HASH + "/" + route.id;
    const key = "elm_lekcja." + ELM.app.getActiveProfile().id + "." + route.id;
    leave();
    if (cur && cur.key === key) { // przerysowanie całej strony nie może skasować wpisywanej odpowiedzi
      if (!document.querySelector("#view .ex-card, #view .lk-card")) show();
      return;
    }
    cur = null;
    const info = ELM.szlak.stopInfo(route.id);
    if (!info) { location.replace(ELM.szlak.HASH); return; }
    message("Wczytuję lekcję…");
    load(info).then(function (lesson) {
      if (location.hash.replace(/\/$/, "") !== hash || (cur && cur.key === key)) return;
      if (key !== "elm_lekcja." + (ELM.app.getActiveProfile() || {}).id + "." + route.id) return;
      cur = Object.assign(lesson, { hash: location.hash, key: key });
      cur.state = L().restore(saved(key), lesson.base) || cur.make();
      show();
    }).catch(function (e) {
      console.warn(e);
      message("Nie udało się wczytać lekcji. Sprawdź połączenie z internetem.").appendChild(el("p", null, el("a", { class: "btn btn-secondary", href: "#/" + info.node.stop.page }, "Otwórz całą lekcję")));
    });
  }

  // Enter na karcie = główny przycisk (pytania mają własną obsługę w silniku)
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || e.defaultPrevented || !cur) return;
    if (e.target.closest && e.target.closest("a, button, input, textarea, select, summary, dialog")) return;
    const b = document.querySelector("#view .lk-card > .lk-dock > .btn-primary, #view .lk-card > .ng .ng-next");
    if (b) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); } // ten sam Enter nie może sprawdzić pytania, które się właśnie pojawiło
  });

  ELM.lekcja = { render: render, running: running };
})(window.ELM);
