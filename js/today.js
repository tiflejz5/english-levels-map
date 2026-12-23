/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * today.js — strona „Dziś” (#/dzis, DESIGN.md sekcja 3.2): scena bieżącej krainy z powitaniem i jednym przyciskiem,
 * plan na dziś (js/day.js), powtórki, seria z bieżącym tygodniem i mój egzamin.
 * Mapa sześciu krain (landMap) jest na stronie głównej (js/home.js).
 *
 * Seria liczona jest z listy dni aktywności profilu (ELM.learn.streak).
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const U = ELM.utils;
  const el = U.el;

  const HASH = "#/dzis";
  const DAY_NAMES = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
  const MONTHS = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];


  function pd() { return ELM.profileData; }
  function learn() { return ELM.learn; }
  function plural(n, one, few, many) { return ELM.c1 ? ELM.c1.plural(n, one, few, many) : many; }

  function parseRoute(hash) {
    return /^#\/dzis\/?$/.test(hash || "") ? { kind: "today" } : null;
  }

  function dateOf(day) {
    return new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), 12);
  }

  /** Liczba, która przy wejściu odlicza się od zera (data-count czyta js/motion.js). */
  function bigNumber(value, cls) {
    return el("span", { class: "num today-number" + (cls ? " " + cls : ""), "data-count": String(value), text: String(value) });
  }

  function tile(cls, label, children) {
    return el("section", { class: "card bento-tile " + cls, "aria-label": label }, children);
  }

  // =====================================================================
  // STAN: postęp, stacja „tu jesteś”, propozycja
  // =====================================================================

  /**
   * Stan krain na mapie. Postęp krainy = zaliczone przystanki Szlaku / wszystkie (spec v7 13, 3.3: na mapie szlak,
   * na stronie poziomu checklista „Umiem”). Bez danych Szlaku: jak dotąd punkty „Umiem”. skipped: kraina przed punktem startu.
   */
  function levelStats() {
    return ELM.LEVEL_IDS.map(function (id) {
      const s = Object.assign({ id: id }, ELM.app.getLevelStats(id));
      const li = ELM.szlak && ELM.szlak.ready() ? ELM.szlak.levelInfo(id) : null;
      return li ? Object.assign(s, { done: li.done, total: li.total, percent: li.percent, skipped: li.skipped, szlak: true }) : s;
    });
  }

  /** Pierwsza stacja z postępem poniżej 100% (gdy wszystko zrobione — ostatnia). */
  function currentIndex(stats) {
    const sz = ELM.szlak && ELM.szlak.ready() ? ELM.szlak.current() : null; // Szlak: kraina bieżącego przystanku (po teście C1 = C1)
    if (sz) { const k = stats.findIndex(function (s) { return s.id === sz.level; }); if (k !== -1) return k; }
    const i = stats.findIndex(function (s) { return s.total && s.percent < 100; });
    return i === -1 ? stats.length - 1 : i;
  }

  function levelName(id) {
    const level = ELM.state.content.levels.find(function (l) { return l.id === id; });
    const m = level && /^\*\*(.+?)\*\*\s*$/.exec(String(level.description || "").split("\n")[0]);
    return m ? m[1] : "";
  }

  /** Następny nieodhaczony punkt na poziomie (z podstroną, jeśli istnieje). */
  function nextItem(levelId) {
    const level = ELM.state.content.levels.find(function (l) { return l.id === levelId; });
    if (!level) return null;
    ELM.niezbednik.computeLinks();
    for (const cat of ELM.state.content.categories) {
      const bucket = level.content[cat.id];
      if (!bucket) continue;
      for (const e of bucket.essentials) {
        if (U.isBlank(e.text) || ELM.state.progress[e.id] === true) continue;
        const info = ELM.niezbednik.linkForEssential(e.id);
        return { text: e.text.replace(/\s*\(.*\)\s*$/, ""), href: info ? ELM.niezbednik.routeOf(info.item) : ELM.app.levelHash(levelId) };
      }
    }
    return null;
  }

  function greetingWord() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return "Dzień dobry";
    if (h >= 12 && h < 18) return "Miłego popołudnia";
    return "Dobry wieczór";
  }

  /** Dokąd prowadzi jedyny przycisk na scenie: przystanek, test końcowy albo następna kraina. { lead, label, href, note } */
  function nextStop(stats) {
    const idx = currentIndex(stats), cur = stats[idx];
    const sz = ELM.szlak && ELM.szlak.ready() ? ELM.szlak.current() : null;
    if (sz) return { lead: "Następny przystanek " + ELM.szlak.LOC[cur.id], label: sz.node.stop.title + " · " + ELM.dayLogic.COST.stop + " min", href: ELM.szlak.HASH + "/" + sz.node.id };
    const item = cur.percent < 100 ? nextItem(cur.id) : null;
    if (item) return { lead: "Następny temat " + ELM.szlak.LOC[cur.id], label: item.text, href: item.href };
    const following = ELM.LEVEL_IDS[idx + 1];
    if (!pd().passedLevels()[cur.id] && ELM.levelFinal) return { lead: "Cała kraina ma „Umiem”. Czas na test końcowy", label: "Test końcowy " + cur.id, href: ELM.levelFinal.testHash(cur.id) };
    if (following) return { lead: "Kraina przebyta", label: "Zacznij krainę " + ELM.ui.LANDS[following].name, href: ELM.app.levelHash(following) };
    return { lead: "Cała mapa przebyta. Powtórki pomogą utrzymać formę", label: "Powtórki", href: "#/powtorki" };
  }

  /** Scena bieżącej krainy: powitanie i jeden przycisk. */
  function hero(stats) {
    const p = ELM.app.getActiveProfile();
    const d = dateOf(learn().today());
    const cur = stats[currentIndex(stats)];
    const go = nextStop(stats);
    const ready = ELM.levelFinal ? ELM.levelFinal.readyLevel(stats) : null;
    return el("header", { class: "land-hero today-hero lvl-" + cur.id }, [
      ELM.sceny.scena(cur.id),
      el("div", { class: "land-hero-text" }, [
        el("p", { class: "land-hero-sub", text: DAY_NAMES[d.getDay()] + ", " + d.getDate() + " " + MONTHS[d.getMonth()] + " · kraina " + cur.id }),
        el("h1", { class: "land-hero-title", id: "today-title", text: greetingWord() + (p ? ", " + p.name : "") })
      ]),
      el("div", { class: "today-go" }, [
        el("p", { class: "today-go-lead", text: go.lead }),
        el("a", { class: "btn btn-primary", href: go.href }, go.label),
        ready && go.href !== ELM.levelFinal.testHash(ready.id) ? el("a", { class: "today-ready", href: ELM.levelFinal.testHash(ready.id) }, "Gotowy na test końcowy " + ready.id + "? Zrób test") : null
      ])
    ]);
  }

  // =====================================================================
  // MAPA SZEŚCIU KRAIN (strona główna)
  // =====================================================================

  /** Sześć scen-linków do krain ze stanem w tekście („Tu jesteś”, „3 z 22”, „Znasz to z testu”). */
  function landMap() {
    const stats = levelStats();
    const cur = ELM.app.getActiveProfile() ? currentIndex(stats) : -1;
    return el("ol", { class: "land-map" }, stats.map(function (s, i) {
      const passed = ELM.levelFinal ? ELM.levelFinal.passedText(s.id) : null;
      const state = i === cur ? "Tu jesteś · " + s.done + " z " + s.total : s.skipped ? "Znasz to z testu" : passed ? passed.replace(s.id + " z", "Z") : s.done ? s.done + " z " + s.total : null;
      return el("li", { class: "land-card lvl-" + s.id + (i === cur ? " is-current" : "") + (s.skipped ? " is-skipped" : "") }, el("a", { href: ELM.app.levelHash(s.id) }, [
        ELM.sceny.scena(s.id, { lazy: true }),
        el("span", { class: "land-card-text" }, [
          el("span", { class: "land-hero-sub" }, [s.id, levelName(s.id) ? el("span", { class: "visually-hidden", text: ", " + levelName(s.id).toLowerCase() }) : null]),
          el("strong", { class: "land-card-name", text: ELM.ui.LANDS[s.id].name })
        ]),
        state ? el("span", { class: "land-card-state num", text: state }) : null
      ]));
    }));
  }

  // =====================================================================
  // KAFELKI
  // =====================================================================

  function streakMessage(s) {
    if (s.activeToday) return s.current > 1 ? "Dzisiejszy dzień zaliczony. Seria rośnie." : "Dzisiejszy dzień zaliczony.";
    if (s.current > 0) return "Seria trwa. Jedna krótka aktywność dziś ją przedłuży.";
    if (s.longest) return "Postęp i powtórki czekają, a plan na dziś jest tak samo krótki.";
    return "Liczy się każdy dzień z jedną aktywnością: „Umiem”, ćwiczenie albo powtórka.";
  }

  /** Seria i tydzień: „Seria · 6 dni” (po przerwie „Razem 23 dni na szlaku”) i siedem dni od poniedziałku. */
  function streakTile() {
    const today = learn().today();
    const days = pd().activityDays();
    const s = learn().streak(days, today);
    const broken = !s.current && days.length > 0; // po przerwie zamiast zera: to, co już zrobione
    return el("section", { class: "card bento-tile streak-card", "aria-labelledby": "streak-title" }, [
      el("h2", { class: "tile-title", id: "streak-title", text: broken ? "Razem " + days.length + " " + plural(days.length, "dzień", "dni", "dni") + " na szlaku" : "Seria · " + s.current + " " + plural(s.current, "dzień", "dni", "dni") }),
      el("p", { class: "tool-note", text: streakMessage(s) }),
      ELM.szlak.weekRow()
    ]);
  }

  /** Wiersz listy „Na skróty”: ikona, tytuł, opis, chevron. Element to <a> albo <button>. */
  function shortcutRow(tag, attrs, icon, title, desc) {
    return el("li", null, el(tag, Object.assign({ class: "row" }, attrs), [
      el("span", { class: "row-icon", "aria-hidden": "true" }, ELM.icon(icon, { size: 20 })),
      el("span", { class: "row-body" }, [
        el("span", { class: "row-title", text: title }),
        desc ? el("span", { class: "row-desc", text: desc }) : null
      ]),
      el("span", { class: "row-chev", "aria-hidden": "true" }, ELM.icon("chevron-right", { size: 20 }))
    ]));
  }

  /** „Na skróty” (gdy nie ma moich egzaminów): Test poziomu i Statystyki. */
  function shortcutsTile() {
    const rows = [];
    if (ELM.levelTest) rows.push(shortcutRow("a", { href: ELM.levelTest.HASH }, "target", "Test poziomu", "12 pytań, ok. 6 minut. Sprawdź, od czego zacząć."));
    rows.push(shortcutRow("a", { href: "#/statystyki" }, "chart-column", "Statystyki", "Trafność, najsłabsze tematy i aktywność."));
    return tile("bento-shortcuts", "Na skróty", [
      el("h2", { class: "tile-title" }, ["Na skróty"]),
      el("ul", { class: "row-list" }, rows)
    ]);
  }

  // =====================================================================
  // WIDOK
  // =====================================================================

  function render() {
    const view = document.getElementById("view");
    const keepScroll = view.dataset.file === HASH ? U.getScroll() : 0;
    const exam = ELM.examCover ? ELM.examCover.todayTiles()[0] : null; // mój egzamin z najbliższą datą (mini okładka)

    view.className = "view tool-view today-view";
    view.dataset.file = HASH;
    document.title = "Dziś · English Levels Map";
    const back = ELM.motywacja.powrot(); // po przerwie: jeden kafel zamiast całej strony
    if (back) { view.replaceChildren(el("div", { class: "today-stack" }, back)); U.setScroll(keepScroll); return; }
    const trip = ELM.motywacja.kafelWyprawy("card bento-tile"), other = exam || shortcutsTile();
    const reviews = ELM.powtorki.todayCard(); // „Fiszki i błędy”: stan z liczbą albo niska karta zerowa
    const start = reviews && reviews.querySelector(".pw-start");
    if (start) start.className = "btn btn-secondary pw-start"; // jedyny główny przycisk na tej stronie jest na scenie
    view.replaceChildren(el("div", { class: "today-stack" }, [
      hero(levelStats()),
      ELM.day.card(),
      Object.keys(pd().assignments()).length ? ELM.pliki.slot("zadania", function () { return ELM.zadania.todayCard(); }) : null, // zadania od nauczyciela
      el("div", { class: "today-row" }, [streakTile(), trip || other]),
      ELM.motywacja.kafelKapsuly(),
      reviews,
      trip ? el("div", { class: "today-row" }, other) : null
    ]));
    U.setScroll(keepScroll);
  }

  ELM.today = { currentLevelId: function () { const st = levelStats(); return st[currentIndex(st)].id; }, HASH: HASH, parseRoute: parseRoute, render: render, landMap: landMap };
})(window.ELM);
