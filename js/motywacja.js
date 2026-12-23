/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * motywacja.js — paszport, wyprawa tygodnia, powrót i kapsuła na żywych danych (spec v11 17, sekcje 3–8).
 * Czysta logika: js/paszport-logic.js. Zapis: js/paszport-store.js. Widok paszportu: js/paszport.js. Style: css/paszport.css.
 *
 *   sync()               dopisuje należne stemple i ukończoną wyprawę. Wołane przy starcie, po każdym wyniku i PRZED ekranem
 *                        nagrody, więc zamknięcie karty w trakcie animacji niczego nie gubi
 *   check()              sync() i komunikaty (poza sesją i lekcją)
 *   policzSesje()        ukończona sesja powtórek (fiszki, powtórka odcinka, stempel, rozgrzewka) w wyprawie
 *   odswiezStempel(id)   6 pytań z odcinka
 *   powtorzono(id, dobre, wszystkie)   powtórka odcinka na Szlaku też przywraca kolor
 *   wierszPlanu()        „Odśwież stempel” w planie na dziś (js/day.js) albo null
 *   powrot()             kafel po przerwie zamiast całej strony Dziś albo null
 *   kafelWyprawy(klasa)  wybór celu, postęp albo pocztówka (Dziś i obok Szlaku), null przed pierwszym przystankiem
 *   kafelKapsuly()       kapsuła na początku krainy i po teście końcowym albo null
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const el = ELM.utils.el;
  const HASH = "#/paszport";
  const WARMUP = 5;
  const DO_KAPSULY = 3; // kapsułę proponujemy do tylu zaliczonych przystanków krainy

  function P() { return ELM.paszportLogic; }
  function S() { return ELM.paszportStore; }
  function pd() { return ELM.profileData; }
  function today() { return ELM.learn.today(); }
  function plural(n, one, few, many) {
    if (n === 1) return one;
    const d = n % 10, t = n % 100;
    return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
  }
  function ready() { return !!ELM.app.getActiveProfile() && ELM.szlak.ready(); }
  function lessons(tr) { return tr.nodes.filter(function (n) { return n.type === "lesson"; }); }
  function doneLessons(tr) { return lessons(tr).filter(function (n) { return n.status === "done"; }); }

  // =====================================================================
  // STEMPLE I WYPRAWA: ZAPIS
  // =====================================================================

  /** Moduły egzaminów: ile zestawów ma wynik. Wyniki C1 są wspólne dla profili (js/c1-core.js). */
  function egzaminy() {
    return ((ELM.EXAM_REGISTRY && ELM.EXAM_REGISTRY.exams) || []).filter(function (e) { return e.setIds && e.setIds.length; }).map(function (e) {
      let done = 0, at = "";
      e.setIds.forEach(function (id) {
        const r = pd().setScore(id), c1 = !r && ELM.c1 ? ELM.c1.store.bestScore(id) : null;
        if (r || c1 !== null) done++;
        if (r && r.best.date > at) at = r.best.date;
      });
      return { id: e.id, code: e.code, label: e.label, route: e.route, sets: done, total: e.setIds.length, done: done === e.setIds.length, at: at };
    });
  }

  /** Przystanki zaliczone w tygodniu, który zaczyna się w poniedziałek `week`. */
  function stopsOfWeek(tr, week) {
    const saved = ELM.szlakStore.data().stops;
    return doneLessons(tr).filter(function (n) { const d = saved[n.id] ? P().localDay(saved[n.id].at) : ""; return d >= week; });
  }

  function saveWyprawa(cur) { S().wyprawa.data().current = cur; S().wyprawa.save(); }

  function thisWeek(tr) {
    const cur = S().wyprawa.data().current;
    return P().tydzien(cur, today(), doneLessons(tr).length - stopsOfWeek(tr, ELM.learn.mondayOf(today())).length);
  }

  /** Pocztówka tygodnia: przystanki z tego tygodnia, a za nimi wcześniejsze, z których w razie czego biorą się zdania. */
  function card(tr, cur) {
    const mine = stopsOfWeek(tr, cur.week), level = mine.length ? mine[mine.length - 1].level : tr.current ? tr.current.level : "A1";
    const before = doneLessons(tr).filter(function (n) { return mine.indexOf(n) === -1; }).reverse();
    return { week: cur.week, kind: cur.kind, at: today(), level: level, stops: mine.concat(before).slice(0, 12).map(function (n) { return n.id; }) };
  }

  /** Zwraca { tr, fresh: nowe stemple, finished: wyprawa właśnie ukończona } albo null bez profilu. */
  function sync() {
    if (!ready()) return null;
    const tr = ELM.szlak.trailNow(), store = S().paszport, rec = store.data();
    const r = P().dopisz(rec, P().zdobyte(tr, ELM.szlakStore.data(), pd().passedLevels(), egzaminy(), today()), today());
    if (r.first || r.fresh.length) store.set(r.rec);
    const cur = thisWeek(tr), p = P().postep(cur, doneLessons(tr).length);
    if (p && p.finished) {
      cur.done = today();
      S().wyprawa.data().cards.push(card(tr, cur));
      saveWyprawa(cur);
    }
    return { tr: tr, fresh: r.first ? [] : r.fresh, finished: !!(p && p.finished) };
  }

  let pending = false; // wyprawa ukończona w trakcie sesji: komunikat po niej

  function busy() { return (ELM.lekcja && ELM.lekcja.running()) || document.documentElement.classList.contains("is-session") || !!document.querySelector("dialog[open]"); }

  function check() {
    const r = sync();
    if (!r) return;
    pending = pending || r.finished;
    if (busy()) return;
    const rec = S().paszport.data(), n = rec.news, here = ELM.state.view === "paszport";
    if (n) { // jednorazowo: stemple za dotychczasową naukę
      rec.news = 0;
      S().paszport.save();
      if (!here) ELM.ui.toast({ icon: "stamp", text: "W paszporcie " + plural(n, "czeka 1 stempel", "czekają " + n + " stemple", "czeka " + n + " stempli") + ".", action: { label: "Zobacz", onClick: function () { location.hash = HASH; } }, duration: 9000 });
    } else if (pending) {
      ELM.ui.toast({ icon: "map", text: "Wyprawa ukończona. Pocztówka czeka w paszporcie.", action: { label: "Zobacz", onClick: function () { location.hash = HASH + "/pocztowki"; } }, duration: 9000 });
    }
    pending = false;
  }

  function policzSesje() {
    if (!ready()) return;
    const cur = thisWeek(ELM.szlak.trailNow());
    cur.sessions = Math.min(100, cur.sessions + 1);
    saveWyprawa(cur);
    pending = pending || sync().finished;
  }

  // =====================================================================
  // ODŚWIEŻANIE STEMPLA
  // =====================================================================

  function blaknace(tr) { return P().kandydaci(S().paszport.data(), tr, today()); }

  function powtorzono(unitId, good, total) {
    const rec = S().paszport.data(), s = rec.stamps[unitId];
    if (!s) return null;
    rec.stamps[unitId] = P().odswiez(s, good, total, today());
    if (rec.offer && rec.offer.day === today() && rec.offer.id === unitId) rec.offer.done = true;
    S().paszport.save();
    return rec.stamps[unitId];
  }

  function offline() { ELM.ui.toast({ text: "Nie udało się wczytać pytań. Sprawdź połączenie z internetem.", icon: "info" }); }

  function result(view, o) {
    view.className = "view tool-view ex-view ps-result-view lvl-" + o.level;
    document.title = o.title + " · English Levels Map";
    view.appendChild(el("section", { class: "ex-result ps-result" }, [
      o.stamp ? el("div", { class: "ps-result-stamp" }, ELM.sceny.stempel(o.level)) : null,
      el("h1", { class: "ps-result-title", text: o.title }),
      el("p", { class: "ps-result-score" }, [el("strong", { class: "num", text: o.run.score + " z " + o.run.total }), " dobrych odpowiedzi"]),
      o.note ? el("p", { text: o.note }) : null,
      el("div", { class: "ps-result-actions" }, o.actions),
      o.wrong
    ]));
  }

  function wrongList(run, api) {
    const wrong = run.items.filter(api.isWrong);
    return wrong.length ? el("div", { class: "card ps-wrong" }, [
      el("h2", { class: "lf-h", text: "Do powtórzenia" }),
      el("ul", { class: "lf-topic-list" }, wrong.map(function (p) { return el("li", null, [api.itemSummary(p.item), el("strong", { text: " → " + api.modelAnswer(p.item) })]); })),
      api.journalSummary()
    ]) : null;
  }

  /** „2 miesiące”, „3 tygodnie”: jak długo stempel zostanie wyraźny. */
  function howLong(strength) { return ["3 dni", "tydzień", "3 tygodnie", "2 miesiące", "4 miesiące"][strength]; }

  function odswiezStempel(unitId) {
    const tr = ELM.szlak.trailNow(), unit = P().units(tr).find(function (u) { return u.id === unitId; });
    if (!unit) return Promise.resolve();
    return ELM.szlak.reviewItems({ level: unit.level, from: unit.lessons.map(function (n) { return n.id; }), size: P().REFRESH_SIZE }).then(function (items) {
      if (!items.length) throw new Error("brak pytań: " + unitId);
      ELM.exercises.startCustom({
        title: "Stempel: " + unit.title, intro: "", items: items, mode: "learn", autostart: true, back: { href: HASH, label: "Wróć do paszportu" },
        hooks: {
          finish: function (run, s) {
            const before = S().paszport.data().stamps[unitId].strength;
            const now = powtorzono(unitId, s.score, s.total);
            policzSesje();
            return { strength: now.strength, stronger: now.strength > before };
          },
          afterFinish: function () { if (ELM.app.refreshLearning) ELM.app.refreshLearning(); },
          renderDone: function (view, run, api) {
            result(view, {
              level: unit.level, stamp: true, run: run, title: "Kolor wrócił: " + unit.title, wrong: wrongList(run, api),
              note: (run.final.stronger ? "Trzyma się coraz dłużej. " : "") + "Ten stempel będzie wyraźny przez " + howLong(run.final.strength) + ".",
              actions: [el("a", { class: "btn btn-primary", href: HASH }, "Zobacz paszport"), el("a", { class: "btn btn-link", href: "#/dzis" }, "Na dziś wystarczy")]
            });
          }
        }
      });
    }).catch(function (e) { console.warn(e.message); offline(); });
  }

  /** Jedna propozycja dziennie: wybrana przy pierwszym rysowaniu planu, po odświeżeniu zostaje odhaczona do końca dnia. */
  function wierszPlanu() {
    const r = sync();
    if (!r) return null;
    const rec = S().paszport.data(), p = P().propozycja(rec, r.tr, today());
    if (!p.unit) return null;
    if (rec.offer !== p.offer) { rec.offer = p.offer; S().paszport.save(); }
    const done = p.offer.done;
    return el("li", { class: "day-task ps-plan" + (done ? " is-done" : "") }, [
      el("span", { class: "day-check", "aria-hidden": "true" }, done ? ELM.icon("check", { size: 16 }) : null),
      el("span", { class: "day-task-text" }, [el("strong", { text: "Stempel: " + p.unit.title }), el("span", { class: "day-task-sub", text: done ? "kolor wrócił" : "blaknie · 6 pytań, ok. 2 min" })]),
      done ? null : el("button", { type: "button", class: "btn btn-link", onclick: function () { odswiezStempel(p.unit.id); } }, "Odśwież stempel")
    ]);
  }

  // =====================================================================
  // POWRÓT PO PRZERWIE
  // =====================================================================

  let fullDay = null; // „Pokaż cały plan”: do końca dnia, w tej karcie

  function rozgrzewka() {
    const done = doneLessons(ELM.szlak.trailNow()).filter(function (n) { return n.stop.quiz || n.stop.set; });
    const from = [];
    while (done.length && from.length < WARMUP) from.push(done.splice(Math.floor(Math.random() * done.length), 1)[0]);
    const level = from[0].level;
    return ELM.szlak.reviewItems({ level: level, from: from.map(function (n) { return n.id; }), size: WARMUP }).then(function (items) {
      if (!items.length) throw new Error("brak pytań do rozgrzewki");
      ELM.exercises.startCustom({
        title: "Rozgrzewka", intro: "", items: items, mode: "learn", autostart: true, back: { href: "#/dzis", label: "Wróć na Dziś" },
        hooks: {
          finish: function () { policzSesje(); return {}; },
          afterFinish: function () { if (ELM.app.refreshLearning) ELM.app.refreshLearning(); },
          renderDone: function (view, run, api) {
            result(view, { level: level, run: run, title: "Rozgrzewka za Tobą", wrong: wrongList(run, api),
              actions: [el("a", { class: "btn btn-primary", href: "#/dzis" }, "Dalej: plan na dziś"), el("a", { class: "btn btn-link", href: HASH }, "Na dziś wystarczy")] });
          }
        }
      });
    }).catch(function (e) { console.warn(e.message); offline(); });
  }

  function powrot() {
    if (!ready() || fullDay === today() || !P().poPrzerwie(pd().activityDays(), today())) return null;
    const tr = ELM.szlak.trailNow();
    if (!doneLessons(tr).some(function (n) { return n.stop.quiz || n.stop.set; })) return null; // nie ma z czego zrobić rozgrzewki
    const level = tr.current ? tr.current.level : "C2";
    return el("section", { class: "land-hero today-hero ps-back lvl-" + level, "aria-labelledby": "today-title" }, [
      ELM.sceny.scena(level),
      el("div", { class: "land-hero-text" }, el("h1", { class: "land-hero-title", id: "today-title", text: "Dobrze Cię widzieć." })),
      el("div", { class: "today-go" }, [
        el("p", { class: "today-go-lead", text: "Rozgrzewka: " + WARMUP + " pytań z tego, co już znasz." }),
        el("button", { type: "button", class: "btn btn-primary", onclick: rozgrzewka }, "Zacznij rozgrzewkę"),
        el("button", { type: "button", class: "today-ready", onclick: function () { fullDay = today(); ELM.app.renderAll(); } }, "Pokaż cały plan")
      ])
    ]);
  }

  // =====================================================================
  // WYPRAWA TYGODNIA
  // =====================================================================

  let choosing = false; // „Zmień” w trakcie tygodnia

  /** Sam kafel, bez przerysowania strony: Szlak nie może przy tym odjechać. */
  function redraw() {
    const old = document.querySelector(".wy-card"), node = kafelWyprawy(old.dataset.cls);
    old.replaceWith(node);
    node.querySelector("#wy-title").focus({ preventScroll: true });
  }

  function goalText(kind, left) {
    const k = P().KINDS[kind], stops = Math.min(k.stops, left);
    return (stops ? stops + " " + plural(stops, "przystanek", "przystanki", "przystanków") + " i " : "") + k.sessions + " " + plural(k.sessions, "sesja powtórek", "sesje powtórek", "sesji powtórek");
  }

  function meter(label, m) {
    return el("li", { class: m.done >= m.total ? "is-done" : "" }, [
      el("span", { class: "wy-label", text: label }),
      el("span", { class: "wy-dots", "aria-hidden": "true" }, Array.from({ length: m.total }, function (x, i) { return el("i", { class: i < m.done ? "is-on" : "" }); })),
      el("strong", { class: "num", text: m.done + " z " + m.total })
    ]);
  }

  function kafelWyprawy(cls) {
    if (!ready()) return null;
    const tr = sync().tr, done = doneLessons(tr).length;
    if (!done) return null;
    const cur = thisWeek(tr), p = P().postep(cur, done);
    const title = function (text) { return el("h2", { class: "tile-title", id: "wy-title", tabindex: "-1", text: text }); };
    const box = function (children) { return el("section", { class: cls + " wy-card", "data-cls": cls, "aria-labelledby": "wy-title" }, children); };
    if (p && p.complete) pending = false; // kafel mówi to samo co komunikat
    if (p && p.complete) return box([
      title(p.name + (cur.kind === "spacer" ? " ukończony" : " ukończona")),
      el("p", { class: "tool-note", text: "Cel tego tygodnia zrobiony. Pocztówka jest w paszporcie." }),
      el("a", { class: "btn btn-secondary", href: HASH + "/pocztowki" }, "Zobacz pocztówkę")
    ]);
    if (p && !choosing) return box([
      el("div", { class: "wy-head" }, [title(p.name), el("button", { type: "button", class: "btn btn-link", onclick: function () { choosing = true; redraw(); } }, "Zmień")]),
      el("ul", { class: "wy-list" }, [p.stops.total ? meter("Przystanki", p.stops) : null, meter("Sesje powtórek", p.sessions)])
    ]);
    const left = lessons(tr).filter(function (n) { return n.status === "open" && n.levelIndex >= tr.startIndex; }).length + Math.max(0, done - cur.base);
    const suggested = cur.kind || P().domyslna(pd().daily().minutes || 10);
    return box([
      title("Wyprawa na ten tydzień"),
      el("ul", { class: "wy-options" }, Object.keys(P().KINDS).map(function (kind) {
        return el("li", null, el("button", { type: "button", class: "option-btn", "aria-pressed": kind === suggested ? "true" : "false", onclick: function () {
          choosing = false;
          saveWyprawa(P().wybierz(cur, kind, left));
          check(); // to, co zrobione od poniedziałku, może już wystarczyć
          redraw();
        } }, [el("strong", { text: P().KINDS[kind].name }), el("span", { class: "option-note", text: goalText(kind, left) })]));
      }))
    ]);
  }

  // =====================================================================
  // KAPSUŁA CZASU
  // =====================================================================

  /** Stan kapsuły krainy: "none" (do napisania), "closed" (czeka na test końcowy), "ready" (można otworzyć), "open", "skipped". */
  function stanKapsuly(level) {
    const x = S().kapsula.data().lands[level] || {}, passed = !!pd().passedLevels()[level];
    if (!x.start) return x.skipped || passed ? "skipped" : "none";
    if (!passed) return "closed";
    return x.end || x.skipped ? "open" : "ready";
  }

  function kafelKapsuly() {
    if (!ready()) return null;
    const waiting = P().LEVELS.find(function (l) { return stanKapsuly(l) === "ready"; });
    const cur = ELM.szlak.current();
    const level = waiting || (cur && stanKapsuly(cur.level) === "none" && ELM.szlak.levelInfo(cur.level).done < DO_KAPSULY ? cur.level : null);
    if (!level) return null;
    const t = P().TOPICS[level], href = HASH + "/kapsula/" + level.toLowerCase();
    return el("section", { class: "card bento-tile ps-capsule lvl-" + level, "aria-labelledby": "kc-title" }, [
      el("div", null, [
        el("h2", { class: "tile-title", id: "kc-title", text: "Kapsuła czasu" }),
        el("p", { text: waiting ? "Kapsuła z krainy " + ELM.ui.LANDS[level].name + " czeka na otwarcie." : t.ask + " Otworzysz kapsułę " + t.end + "." })
      ]),
      el("div", { class: "ps-capsule-actions" }, [
        el("a", { class: "btn btn-secondary", href: href }, waiting ? "Otwórz" : "Napisz"),
        waiting ? null : el("button", { type: "button", class: "btn btn-link", onclick: function () { pominKapsule(level); ELM.app.renderAll(); const h = document.getElementById("day-title"); if (h) h.focus({ preventScroll: true }); } }, "Pomiń")
      ])
    ]);
  }

  function pominKapsule(level) {
    const lands = S().kapsula.data().lands;
    lands[level] = Object.assign({}, lands[level], { skipped: true });
    S().kapsula.save();
  }

  function zapiszKapsule(level, part, text) {
    const clean = String(text || "").trim().slice(0, P().TEXT_MAX);
    if (!clean) return false;
    const lands = S().kapsula.data().lands;
    lands[level] = Object.assign({}, lands[level]);
    lands[level][part] = { text: clean, at: today() };
    return S().kapsula.save();
  }

  ELM.motywacja = {
    HASH: HASH, sync: sync, check: check, policzSesje: policzSesje, powtorzono: powtorzono, blaknace: blaknace, egzaminy: egzaminy,
    odswiezStempel: odswiezStempel, wierszPlanu: wierszPlanu, powrot: powrot, kafelWyprawy: kafelWyprawy,
    stanKapsuly: stanKapsuly, kafelKapsuly: kafelKapsuly, pominKapsule: pominKapsule, zapiszKapsule: zapiszKapsule, plural: plural
  };
})(window.ELM);
