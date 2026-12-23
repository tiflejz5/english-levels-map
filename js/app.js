/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * app.js — start aplikacji, stan, zdarzenia i automatyczny zapis.
 *
 * ELM.state przechowuje wszystko, co aplikacja wie w danej chwili:
 *   content  — treści (zapisywane w elm_content_v1)
 *   profiles — profile z osobnym postępem (zapisywane w elm_profiles_v1)
 *   progress — postęp AKTYWNEGO profilu (odnośnik do profiles…progress)
 *   ui       — wybrany poziom / kategoria (elm_ui_v1)
 *   view     — co jest wyświetlane: "home" (strona główna, adres #/),
 *              "level" (lista poziomu, #/a1) albo "page" (podstrona, #/a1/…)
 *   route    — otwarta podstrona niezbędnika ({ file }) albo null
 *   c1Route  — widok zakładki „Certyfikat C1” (view "c1"), patrz js/c1-core.js
 *   toolRoute — widoki nauki: "today" (#/dzis, js/today.js),
 *              "leveltest" (#/test-poziomu, js/level-test.js),
 *              "powtorki" (#/powtorki, js/powtorki.js: Fiszki i błędy, zakładka „Na dziś”)
 *              "journal" (#/powtorki/moje-bledy, js/journal.js)
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const U = ELM.utils;
  const el = U.el;

  const state = ELM.state = {
    content: null,
    profiles: null,
    progress: {},
    ui: { levelId: "A1", categoryId: null },
    storageOk: true,
    view: "home",
    route: null,
    c1Route: null,
    toolRoute: null,
    listScroll: 0 // pozycja przewinięcia listy, przywracana po powrocie z podstrony
  };

  let saveTimer = null;

  // =====================================================================
  // START
  // =====================================================================

  function init() {
    try {
      ELM.pliki.shellReady();
      bindStaticEvents();
      state.storageOk = ELM.store.isStorageAvailable();

      if (!state.storageOk) {
        // Bez localStorage aplikacja działa, ale tylko do zamknięcia karty
        state.content = ELM.createDefaultData();
        state.profiles = ELM.createEmptyProfiles();
        syncProgress();
        addBanner("error", "Pamięć przeglądarki (localStorage) jest niedostępna, więc zmiany NIE będą zapisywane. " +
          "Sprawdź ustawienia przeglądarki (np. tryb prywatny, blokada plików cookie). Możesz zaimportować kopię i korzystać ze strony do zamknięcia karty.",
          { label: "Importuj kopię…", onClick: function () { ELM.dataMenu.importAll(); } });
        fixUi();
        applyRoute();
        renderAll();
        return;
      }

      const prof = ELM.store.loadProfiles();
      state.profiles = prof.data;
      syncProgress();
      if (prof.status === "new") ELM.store.saveProfiles(state.profiles);
      if (prof.migrated && getActiveProfile()) {
        addBanner("info", "Wprowadzono profile. Dotychczasowe zaznaczenia „Umiem” (" + prof.migrated + ") przypisano do profilu „" + getActiveProfile().name + "”.");
      }
      if (prof.status === "corrupt") {
        addBanner("warning", "Zapisane profile były uszkodzone. Uszkodzony zapis odłożono w kopii awaryjnej; jeśli masz kopię, zaimportuj ją w menu „Dane”.");
      }

      state.ui = ELM.store.loadUI();

      const loaded = ELM.store.loadContent();
      if (loaded.status === "corrupt") {
        showCorruptScreen(loaded);
        return;
      }
      state.content = loaded.data;
      // Zapisany pusty szkielet (np. z wcześniejszej wizyty) zastępujemy bazową listą.
      // Nie ma w nim żadnej treści, więc nic nie ginie.
      if (loaded.status === "ok" && ELM.BASE_CONTENT && ELM.store.isContentEmpty(state.content)) {
        state.content = ELM.createDefaultData();
        ELM.store.saveContent(state.content);
      }
      if (loaded.status === "new") ELM.store.saveContent(state.content);

      fixUi();
      applyRoute();
      syncSection();
      renderAll();
      if (document.readyState === "complete") loadRest();
      else window.addEventListener("load", function () { whenShown(loadRest); });
    } catch (err) {
      showFatal(err);
    }
  }

  function bindStaticEvents() {
    ELM.profiles.bindEvents();
    bindSearchStub();
    bindLinkAhead();
    // Zapisz zaległe zmiany przy zamykaniu / chowaniu karty
    window.addEventListener("beforeunload", flushSave);
    // Podstrony niezbędnika: adresy #/a1/… (zmiana adresu = zmiana widoku)
    window.addEventListener("hashchange", onRoute);
    // Menu boczne jako szuflada na telefonie
    document.getElementById("menu-btn").addEventListener("click", function () { setNavOpen(!document.body.classList.contains("nav-open")); });
    document.getElementById("nav-overlay").addEventListener("click", function () { setNavOpen(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && document.body.classList.contains("nav-open") && !document.querySelector("dialog[open]")) {
        setNavOpen(false);
        document.getElementById("menu-btn").focus();
      }
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flushSave();
    });
  }

  /** Wartość ui.categoryId dla filtra „Wszystkie” (lista poziomu bez wyboru jednej kategorii). */
  const ALL_CATEGORIES = "all";

  /** Pilnuje, żeby wybrany poziom i kategoria istniały. */
  function fixUi() {
    const ui = state.ui;
    if (ELM.LEVEL_IDS.indexOf(ui.levelId) === -1) ui.levelId = ELM.LEVEL_IDS[0];
    const cats = state.content.categories;
    if (ui.categoryId !== ALL_CATEGORIES && !cats.some(function (c) { return c.id === ui.categoryId; })) {
      ui.categoryId = cats.length ? cats[0].id : null;
    }
  }

  // =====================================================================
  // DOSTĘP DO DANYCH
  // =====================================================================

  function getLevel(levelId) {
    return state.content.levels.find(function (l) { return l.id === levelId; });
  }

  function getActiveLevel() {
    return getLevel(state.ui.levelId) || state.content.levels[0];
  }

  function getActiveCategory() {
    return state.content.categories.find(function (c) { return c.id === state.ui.categoryId; }) || null;
  }

  /** Zestaw treści dla pary poziom + kategoria (tworzony, jeśli go brakuje). */
  function getBucket(levelId, catId) {
    const level = getLevel(levelId);
    if (!level.content[catId]) level.content[catId] = { essentials: [], topics: [] };
    return level.content[catId];
  }

  /** Statystyki „umiem” — liczone tylko z niepustych punktów essentials. */
  function getStats(levelId, catId) {
    if (!catId) return { done: 0, total: 0, percent: 0 };
    const items = getBucket(levelId, catId).essentials.filter(function (e) { return !U.isBlank(e.text); });
    const done = items.filter(function (e) { return state.progress[e.id] === true; }).length;
    const total = items.length;
    return { done: done, total: total, percent: total ? Math.round((done / total) * 100) : 0 };
  }

  /** Postęp całego poziomu: suma wszystkich kategorii (lewy panel, strona „Dziś”). */
  function getLevelStats(levelId) {
    let done = 0, total = 0;
    state.content.categories.forEach(function (cat) {
      const s = getStats(levelId, cat.id);
      done += s.done;
      total += s.total;
    });
    return { done: done, total: total, percent: total ? Math.round((done / total) * 100) : 0 };
  }

  // =====================================================================
  // NAWIGACJA
  // =====================================================================

  /** Adres listy poziomu, np. "#/a1". */
  function levelHash(levelId) {
    return "#/" + String(levelId).toLowerCase();
  }

  /** Przejście do listy poziomu (sidebar). Zmienia adres na #/a1 itd. */
  function selectLevel(levelId) {
    flushSave();
    state.ui.levelId = levelId;
    saveUI();
    state.listScroll = 0;
    if (location.hash === levelHash(levelId)) renderAll({ resetScroll: true });
    else location.hash = levelHash(levelId);
  }

  // =====================================================================
  // ADRESY (routing przez #)
  //   ""  lub "#/"        → strona główna
  //   "#/a1" … "#/c2"     → lista poziomu
  //   "#/a1/<podstrona>"  → podstrona punktu (niezbędnik)
  //   "#/dzis"            → strona „Dziś”
  //   "#/start"           → pierwsze uruchomienie (js/start.js), tylko bez profilu
  //   "#/test-poziomu"    → szybki test poziomu
  //   "#/powtorki[/na-dzis]" → Fiszki i błędy, zakładka „Na dziś” (js/powtorki.js)
  //   "#/powtorki/talie[/…]" → zakładka „Talie” (js/fiszki.js); "#/powtorki/moje-slowa" → „Moje słowa”
  //   "#/powtorki/moje-bledy" → zakładka „Moje błędy” (js/journal.js)
  //   "#/powtorki/sesja[?tylko=bledy|slabe|talie|talia:<id>]" → sesja powtórek (js/fiszki.js)
  //   stare adresy #/fiszki…, #/bledy[/powtorki] przekierowuje ELM.trasy.przekieruj
  //   "#/cwiczenia/zestaw|mix/<id>", "#/cwiczenia/sesja" → sesja zadań (js/exercise-engine.js)
  //   "#/laboratorium-czasow[/…]" → Laboratorium czasów (js/tense-lab.js)
  //   "#/paszport[/pocztowki | /kapsula/<a1…c2>]" → Paszport wędrowca (js/paszport.js)
  //   "#/statystyki"      → Statystyki (js/stats-page.js)
  //   "#/notatki"         → Moje notatki (js/notes.js)
  //   "#/pisanie[/…]"     → Pisanie: wzorce z komentarzami (js/pisanie.js)
  //   "#/zadanie[/<kod>]" → zadania od nauczyciela (js/zadania.js); "#/nauczyciel[/wyniki]" → js/nauczyciel.js;
  //   "#/lekcja/<kod>"    → zadanie na rzutniku (js/tryb-lekcji.js)
  //   "#/prywatnosc", "#/prawa-autorskie" → strony informacyjne (js/legal.js)
  //   "#/<egzamin>[/…]"   → egzamin z rejestru dane/egzaminy-manifest.json (js/exam-core.js)
  // =====================================================================

  /** Odczytuje adres (js/trasy.js) i ustawia state.view, state.route i wybrany poziom. */
  function applyRoute() {
    let hash = location.hash || "";
    // Stare adresy (#/fiszki…, #/bledy…) przekierowują do widoku „Fiszki i błędy” (location.replace: bez wpisu w historii)
    const legacy = ELM.trasy.przekieruj(hash);
    if (legacy) { location.replace(legacy); hash = legacy; }
    const where = ELM.trasy.rozpoznaj(hash);
    state.view = where.view;
    state.route = where.view === "page" ? where.route : null;
    state.c1Route = where.view === "c1" ? where.route : null;
    state.toolRoute = state.route || state.c1Route ? null : where.route;
    if (where.levelId) state.ui.levelId = where.levelId;
    if (state.route) {
      const found = ELM.niezbednik.findItem(state.route.file);
      if (found && ELM.LEVEL_IDS.indexOf(found.level) !== -1) state.ui.levelId = found.level;
    }
  }

  /** Zakres wizualny sekcji: html[data-section="certyfikat"] w zakładce C1 (tokeny w css/style.css). */
  function syncSection() {
    document.documentElement.setAttribute("data-section", state.view === "c1" ? "certyfikat" : state.view === "exam" ? state.toolRoute.examId : "app");
  }

  let routeNo = 0;       // numer ostatniej zmiany adresu: spóźnione wczytanie poprzedniej nic nie rysuje
  let routing = false;   // nowy adres czeka na pliki widoku albo na przejście
  let viewShown = false; // na ekranie jest prawdziwy widok (nie szkielet ani błąd wczytania)

  /**
   * Reakcja na zmianę adresu (linki, „Wróć”, logo, przycisk Wstecz).
   * Przejście (js/motion.js) rusza dopiero, gdy pliki nowego widoku są wczytane; do tego czasu zostaje poprzednia
   * strona, a po 150 ms szkielet. Dzięki temu przejście nigdy nie kończy się pustym ekranem.
   */
  function onRoute() {
    if (!state.content) return;
    flushSave();
    const mine = ++routeNo;
    const previous = state.view;
    routing = true;
    if (viewShown) { // od razu: rysowanie może poczekać na pliki albo na klatkę przejścia
      if (previous === "level") state.listScroll = U.getScroll();
      ELM.motion.leave();
    }
    setNavOpen(false);
    if (ELM.sidebar) ELM.sidebar.afterNavigate();

    const groups = ELM.pliki.plan(location.hash, hasProfiles());
    if (ELM.pliki.has(groups)) { go(); return; }
    const timer = setTimeout(function () { if (mine === routeNo) { commitRoute(); showSkeleton(); } }, SKELETON_DELAY);
    ELM.pliki.need(groups).then(function () {
      clearTimeout(timer);
      if (mine !== routeNo || !routing) return;
      try { go(); } catch (err) { showFatal(err); }
    }, function (err) {
      clearTimeout(timer);
      console.warn(err.message);
      if (mine === routeNo) { commitRoute(); showLoadError(onRoute); }
    });

    function go() { ELM.motion.navigate(enter, playViewEnter); }

    /** Odczytuje najnowszy adres i rysuje widok (wywołuje js/motion.js, zwykle wewnątrz przejścia). */
    function enter() {
      commitRoute();
      if (state.view === "level" && previous === "page") {
        renderAll({ scrollTop: state.listScroll }); // powrót z podstrony: to samo miejsce listy
      } else {
        renderAll({ resetScroll: true });
      }
    }
  }

  /** Stan aplikacji przechodzi na bieżący adres (panel i tytuł karty; treść rysuje renderAll). */
  function commitRoute() {
    ELM.motion.cleanup(); // animacje poprzedniej strony (GSAP) sprzątamy
    applyRoute();
    syncSection();
    document.documentElement.classList.remove("focus-mode", "lesson-mode"); // tryb skupienia trenera i lekcja na rzutniku kończą się przy zmianie strony
    if (state.lastHash !== location.hash) entering = true;
    state.lastHash = location.hash;
    saveUI();
    if (state.view !== "page") document.title = "English Levels Map (A1–C2)";
    ELM.render.renderSidebar();
  }

  /** Krótka animacja wejścia treści, gdy przeglądarka nie zna View Transitions (CSS: .view-enter). */
  function playViewEnter() {
    const view = document.getElementById("view");
    if (!view) return;
    view.classList.remove("view-enter");
    void view.offsetWidth; // wymusza ponowne uruchomienie animacji
    view.classList.add("view-enter");
  }

  /** Otwiera/zamyka menu boczne jako szufladę (tylko wąski ekran). */
  function setNavOpen(open) {
    document.body.classList.toggle("nav-open", open);
    document.getElementById("nav-overlay").hidden = !open;
    document.getElementById("menu-btn").setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      const first = document.querySelector("#sidebar a, #sidebar button");
      if (first) first.focus();
    }
  }

  /** Powrót z podstrony do listy (poziom + kategoria punktu). */
  function goToList(target) {
    if (target.levelId) state.ui.levelId = target.levelId;
    if (target.categoryId && state.ui.categoryId !== ALL_CATEGORIES && state.content.categories.some(function (c) { return c.id === target.categoryId; })) {
      state.ui.categoryId = target.categoryId;
    }
    saveUI();
    const hash = levelHash(state.ui.levelId);
    if (location.hash === hash) onRoute();
    else location.hash = hash;
  }

  function selectCategory(catId) {
    flushSave();
    state.ui.categoryId = catId;
    saveUI();
    renderAll();
  }

  // =====================================================================
  // RYSOWANIE
  // =====================================================================

  function renderAll(opts) {
    ELM.profiles.render();
    ELM.render.renderSidebar();
    drawView(opts);
  }

  // ---------- Pliki widoku na żądanie (js/trasy.js) ----------

  const SKELETON_DELAY = 150; // szybsze wczytanie nie miga szkieletem
  let drawing = 0;            // numer ostatniego rysowania: spóźnione wczytanie poprzedniego adresu nic nie rysuje
  let entering = false;       // nowy adres: widok dostaje onEnter() przed narysowaniem
  let waiting = [];           // whenShown(): czekają na narysowanie bieżącego widoku

  function currentPlan() {
    return ELM.pliki.planOf({ view: state.view, route: state.route || state.c1Route || state.toolRoute }, hasProfiles());
  }

  /** Rysuje widok, gdy jego pliki są na miejscu: od razu albo po wczytaniu (szkielet po 150 ms, błąd z „Spróbuj ponownie”). */
  function drawView(opts) {
    const mine = ++drawing;
    const groups = currentPlan();
    function show() {
      if (entering) {
        entering = false;
        const m = { journal: ELM.journal, leveltest: ELM.levelTest, exercises: ELM.exercises, start: ELM.start }[state.view];
        if (m && m.onEnter) m.onEnter(state.toolRoute);
      }
      document.getElementById("view").removeAttribute("aria-busy");
      ELM.render.renderMain(opts);
      viewShown = true;
      if (state.lastHash === location.hash) routing = false;
      waiting.splice(0).forEach(function (fn) { fn(); });
      loadFonts();
    }
    if (ELM.pliki.has(groups)) { show(); return; }
    const timer = setTimeout(function () { if (mine === drawing) showSkeleton(); }, SKELETON_DELAY);
    ELM.pliki.need(groups).then(function () {
      clearTimeout(timer);
      if (mine !== drawing) return;
      try {
        ELM.render.renderSidebar(); // plakietki i pieczątki z właśnie wczytanych modułów
        show();
      } catch (err) { showFatal(err); }
    }, function (err) {
      clearTimeout(timer);
      console.warn(err.message);
      if (mine === drawing) showLoadError(function () { drawView(opts); });
    });
  }

  /**
   * Pierwszy widok jest już na ekranie: teraz właściwe fonty (patrz index.html, klasa fonty-po-starcie).
   * Klasę zdejmujemy dopiero po ich wczytaniu, więc tekst nie przeskakuje przez font systemowy o innych wymiarach.
   */
  function loadFonts() {
    const root = document.documentElement;
    if (!root.classList.contains("fonty-po-starcie")) return;
    const show = function () { root.classList.remove("fonty-po-starcie"); };
    if (!document.fonts || !document.fonts.load) { show(); return; }
    setTimeout(function () {
      Promise.all(["400 17px 'Atkinson Variable'", "700 24px 'National Park Variable'"].map(function (f) { return document.fonts.load(f, "aą"); })).then(show, show);
    }, 100);
  }

  /** fn() po narysowaniu bieżącego widoku (np. przewinięcie do nagłówka na stronie, która się jeszcze wczytuje). */
  function whenShown(fn) {
    if (!routing && ELM.pliki.has(currentPlan())) fn(); else waiting.push(fn);
  }

  function showSkeleton() {
    viewShown = false;
    const view = document.getElementById("view");
    if (view.querySelector("[data-home-intro]")) return; // wstęp strony głównej z index.html jest lepszy niż szkielet
    view.className = "view";
    view.setAttribute("aria-busy", "true");
    view.replaceChildren(el("div", { class: "view-loading", style: "min-height:100vh" }, [ // stopka zostaje pod ekranem: nic nie skacze
      el("p", { class: "visually-hidden", role: "status", text: "Wczytuję stronę…" }),
      el("div", { "aria-hidden": "true", style: "display:grid;gap:16px" }, [0, 1, 2].map(function () { return el("span", { class: "lab-tile is-skeleton" }); }))
    ]));
    U.setScroll(0);
  }

  function showLoadError(retry) {
    viewShown = false;
    const view = document.getElementById("view");
    view.className = "view";
    view.removeAttribute("aria-busy");
    view.replaceChildren(el("div", { class: "empty-state view-error", role: "alert" }, [
      el("p", { class: "empty-state-text", text: "Nie udało się wczytać tej strony." }),
      el("p", { class: "empty-state-hint", text: navigator.onLine === false ? "Nie masz teraz połączenia z internetem. Strony, które już były otwarte, działają bez niego." : "Sprawdź połączenie z internetem i spróbuj jeszcze raz." }),
      el("button", { type: "button", class: "btn btn-primary", onclick: function () { retry(); } }, "Spróbuj ponownie")
    ]));
    U.setScroll(0);
  }

  // ---------- Po pierwszym widoku ----------

  /** Moduły, które nie rysują pierwszego widoku: plakietki panelu, wyszukiwarka, skróty, oprawa sesji, celebracje. */
  function loadRest() {
    const quiet = function (e) { console.warn(e.message); };
    loadPanel();
    ELM.pliki.need("swieto").then(function () { ELM.celebrate.baseline(); }, quiet);
    ELM.pliki.need(["szukaj", "skroty", "sesja"]).catch(quiet).then(loadAhead);
  }

  // ---------- Wyprzedzanie ----------

  /** W wolnej chwili: bieżąca kraina i silnik ćwiczeń, czyli najczęstszy następny krok. */
  function loadAhead() {
    const idle = window.requestIdleCallback ? function (fn) { window.requestIdleCallback(fn, { timeout: 4000 }); } : function (fn) { setTimeout(fn, 1500); };
    idle(function () {
      ELM.pliki.ahead(["dzis", "profil"]).then(function () {
        const level = (ELM.today && ELM.today.currentLevelId()) || state.ui.levelId;
        return ELM.pliki.ahead("tresc-" + level.toLowerCase());
      }).then(function () { return ELM.pliki.ahead(["silnik", "podstrona"]); }).then(function () {
        // Na końcu, bo zapis plików na później nie może spowalniać pierwszej wizyty
        if (/^https?:$/.test(location.protocol)) ELM.pliki.need("pwa").then(function () { ELM.pwa.start(); }, function (e) { console.warn(e.message); });
      });
    });
  }

  const HOVER_MS = 65; // mysz tylko przejeżdżająca nad linkami niczego nie wczytuje

  /** Najechanie, dotknięcie albo fokus na linku: pliki jego adresu zaczynają się wczytywać przed kliknięciem. */
  function bindLinkAhead() {
    let timer = null;
    function link(e) { return e.target.closest ? e.target.closest('a[href^="#/"]') : null; }
    function go(a) { ELM.pliki.ahead(ELM.pliki.plan(a.getAttribute("href"), hasProfiles())); }
    document.addEventListener("pointerover", function (e) {
      clearTimeout(timer);
      const a = e.pointerType === "mouse" ? link(e) : null;
      if (a) timer = setTimeout(function () { go(a); }, HOVER_MS);
    });
    document.addEventListener("pointerdown", function (e) { const a = link(e); if (a) go(a); });
    document.addEventListener("focusin", function (e) { const a = link(e); if (a) go(a); });
  }

  /** Bieżąca kraina (js/today.js), plakietka powtórek i pieczątki testów w lewym panelu. */
  function loadPanel() {
    const groups = hasProfiles() ? ["dzis", "profil"] : ["dzis"];
    ELM.pliki.need(groups).then(function () { ELM.render.renderSidebar(); if (hasProfiles()) ELM.motywacja.check(); }, function (e) { console.warn(e.message); });
  }

  /** Lupa, „/” i Ctrl + K, zanim wczyta się js/search.js (potem obsługuje je sam). */
  function openSearch() {
    ELM.pliki.need("szukaj").then(function () { ELM.search.open("button"); }, function () {
      ELM.ui.toast({ text: "Nie udało się wczytać wyszukiwarki. Sprawdź połączenie z internetem." });
    });
  }

  function bindSearchStub() {
    document.getElementById("search-btn").addEventListener("click", function () { if (!ELM.search) openSearch(); });
    document.addEventListener("keydown", function (e) {
      if (ELM.search || e.altKey) return;
      const t = e.target;
      const typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;
      if ((mod && /^k$/i.test(e.key)) || (e.key === "/" && !mod && !typing && !document.querySelector("dialog[open]"))) { e.preventDefault(); openSearch(); }
    });
  }

  /** Odświeża plakietki nauki w lewym panelu (np. liczbę powtórek na dziś) i odhacza plan dnia. */
  function refreshLearning() {
    ELM.render.renderToolsNav();
    if (ELM.day) ELM.day.check();
    if (ELM.pliki.has("profil")) ELM.motywacja.check(); // stemple i wyprawa
  }

  /** Odświeża liczniki i paski postępu bez przerysowania treści (fokus zostaje). */
  function refreshProgress() {
    ELM.render.renderSidebar();
    ELM.render.updateEssentialsProgress();
  }

  // =====================================================================
  // ZAPIS
  // =====================================================================

  /** Natychmiastowy zapis treści. */
  function saveContentNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!state.content) return;
    if (!state.storageOk) return; // komunikat o braku pamięci jest już na banerze
    const res = ELM.store.saveContent(state.content);
    if (!res.ok) reportSaveError("Nie zapisano treści! " + res.error);
  }

  /** Zapisuje zaległe zmiany, jeśli czekają w kolejce. */
  function flushSave() {
    if (saveTimer) saveContentNow();
  }

  /** Zapisuje profile (razem z postępem każdego z nich). */
  function saveProgressNow() {
    if (!state.storageOk) return;
    const res = ELM.store.saveProfiles(state.profiles);
    if (!res.ok) reportSaveError("Nie zapisano postępu! " + res.error);
  }

  function saveUI() {
    if (state.storageOk) ELM.store.saveUI(state.ui);
  }

  /** Błąd zapisu: pokazujemy baner (tylko raz dla tego samego komunikatu). */
  let lastSaveError = "";
  function reportSaveError(text) {
    if (text === lastSaveError) return;
    lastSaveError = text;
    addBanner("error", text + " Zrób eksport danych, żeby nie stracić zmian.");
  }

  // =====================================================================
  // POSTĘP UCZNIA
  // =====================================================================

  function setProgress(essentialId, checked) {
    if (!getActiveProfile()) return; // bez profilu nie ma gdzie zapisać postępu
    if (checked) state.progress[essentialId] = true;
    else delete state.progress[essentialId];
    saveProgressNow();
    ELM.markActivity(); // zmiana „Umiem” = dzień nauki
    if (ELM.celebrate) ELM.celebrate.check(); // kamienie milowe „Umiem” i poziomów
    refreshProgress();
    if (ELM.day) ELM.day.check(); // „Umiem” może zaliczyć przystanek z planu dnia
    if (ELM.pliki.has("profil")) ELM.motywacja.check();
  }

  // =====================================================================
  // PODMIANA DANYCH (import / reset)
  // =====================================================================

  function replaceContent(data) {
    clearTimeout(saveTimer);
    saveTimer = null;
    state.content = data;
    fixUi();
    saveContentNow();
    saveUI();
    renderAll({ resetScroll: true });
  }

  /** Zastępuje postęp AKTYWNEGO profilu. */
  function replaceProgress(progress) {
    const active = getActiveProfile();
    if (!active) return;
    active.progress = progress;
    profilesChanged();
  }

  /**
   * Zastępuje wszystkie profile (import / reset). learning — zaimportowane
   * dane nauki (dziennik, aktywność, test) albo null (stary plik bez nich); fiszki — zaimportowane
   * fiszki ({ <profileId>: stan }) albo null. Dane nauki i fiszki profili, których już nie ma, są usuwane.
   * Wymaga wczytanej grupy „profil” (js/trasy.js) — dba o to js/data-menu.js.
   */
  function replaceProfiles(profilesData, learning, fiszki, szlak, paszport) {
    state.profiles = profilesData;
    const ids = profilesData.profiles.map(function (p) { return p.id; });
    if (ELM.profileData) ELM.profileData.applyImport(learning || null, ids);
    ELM.fiszkiStore.applyImport(fiszki || null, ids);
    ELM.szlakStore.applyImport(szlak || null, ids);
    ELM.paszportStore.applyImport(paszport || null, ids);
    if (!fiszki) ELM.fiszkiStore.clearMigrationFlags(); // stary plik: Dziennik z pliku dostaje karty „Moje błędy”
    ELM.reviews.resetMigrationMemo();
    profilesChanged();
  }

  // =====================================================================
  // PROFILE
  // =====================================================================

  /** Aktywny profil albo null, gdy nie ma żadnego profilu. */
  function getActiveProfile() {
    const p = state.profiles;
    if (!p || !p.profiles.length) return null;
    return p.profiles.find(function (x) { return x.id === p.activeId; }) || p.profiles[0];
  }

  function hasProfiles() {
    return !!getActiveProfile();
  }

  /**
   * Tryb gościa (spec v7 14, P1): wykonuje akcję zapisującą. Z profilem od razu; bez profilu pokazuje okno
   * „Utwórz profil…” i wykonuje akcję po jego utworzeniu (strona zostaje ta sama). reason — dopisek w oknie.
   */
  function withProfile(reason, fn) {
    if (getActiveProfile()) { fn(); return; }
    ELM.profiles.requireProfile({ reason: reason }).then(function (ok) { if (ok) fn(); });
  }

  /** Ustawia state.progress na postęp aktywnego profilu (bez profilu: pusty). */
  function syncProgress() {
    const active = getActiveProfile();
    state.profiles.activeId = active ? active.id : null;
    state.progress = active ? active.progress : {};
  }

  /** Dodaje profil o podanej nazwie i ustawia go jako aktywny. */
  function addProfile(name) {
    const profile = { id: U.uid("p"), name: String(name).trim(), progress: {} };
    state.profiles.profiles.push(profile);
    state.profiles.activeId = profile.id;
    profilesChanged();
    return profile;
  }

  function selectProfile(profileId) {
    state.profiles.activeId = profileId;
    profilesChanged();
  }

  /** Po każdej zmianie profili: przelicz, zapisz, przerysuj. */
  function profilesChanged() {
    syncProgress();
    saveProgressNow();
    if (ELM.celebrate) ELM.celebrate.baseline();
    if (!state.content) return;
    renderAll();
    if (hasProfiles()) loadPanel(); // panel i jednorazowe stemple za dotychczasową naukę
  }

  /** Liczba zaznaczonych „Umiem” w profilu (tylko istniejące, niepuste punkty). */
  function countDone(progress) {
    if (!state.content) return 0;
    let n = 0;
    state.content.levels.forEach(function (level) {
      Object.keys(level.content).forEach(function (catId) {
        level.content[catId].essentials.forEach(function (e) {
          if (progress[e.id] === true && !U.isBlank(e.text)) n++;
        });
      });
    });
    return n;
  }

  // =====================================================================
  // KOMUNIKATY I EKRANY BŁĘDÓW
  // =====================================================================

  /** Baner nad treścią. type: "info" | "warning" | "error". */
  function addBanner(type, text, action) {
    const banner = el("div", { class: "banner is-" + type, role: type === "error" ? "alert" : "status" }, [
      el("span", { class: "banner-text", text: text }),
      action ? el("button", { type: "button", class: "btn btn-small btn-secondary", onclick: action.onClick }, action.label) : null,
      el("button", {
        type: "button",
        class: "icon-btn",
        "aria-label": "Zamknij komunikat",
        "data-tooltip": "Zamknij komunikat",
        "data-tooltip-align": "end",
        onclick: function () { banner.remove(); }
      }, ELM.icon("x", { size: 18 }))
    ]);
    document.getElementById("banners").appendChild(banner);
  }

  /** Ekran, gdy zapisane treści są uszkodzone — zamiast białej strony. */
  function showCorruptScreen(loaded) {
    document.getElementById("level-list").replaceChildren();
    document.getElementById("sidebar-category-name").textContent = "";

    const view = document.getElementById("view");
    view.replaceChildren(el("div", { class: "error-screen" }, [
      el("h1", { text: "Nie udało się wczytać zapisanych treści" }),
      el("p", { text: "Dane zapisane w tej przeglądarce są uszkodzone lub mają nieznany format. Nic nie zostało jeszcze usunięte." }),
      el("p", { text: "Najlepiej zaimportuj ostatnią kopię zapasową (plik english-levels-content-….json). Możesz też pobrać uszkodzone dane do pliku albo zacząć od nowa od listy bazowej." }),
      el("div", { class: "error-details", text: "Szczegóły: " + loaded.error }),
      el("div", { class: "error-actions" }, [
        el("button", {
          type: "button",
          class: "btn btn-primary",
          onclick: function () {
            ELM.store.backupCorrupt(loaded.raw);
            ELM.dataMenu.importAll();
          }
        }, "Importuj kopię treści…"),
        el("button", {
          type: "button",
          class: "btn btn-secondary",
          onclick: function () {
            const blob = new Blob([loaded.raw], { type: "text/plain" });
            const url = URL.createObjectURL(blob);
            const a = el("a", { href: url, download: "english-levels-uszkodzone-" + U.dateStamp() + ".txt" });
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
          }
        }, "Pobierz uszkodzone dane"),
        el("button", {
          type: "button",
          class: "btn btn-danger",
          onclick: function () {
            ELM.dialogs.confirm({
              title: "Zacząć od listy bazowej?",
              message: "Uszkodzone dane zostaną odłożone w kopii awaryjnej (klucz elm_content_corrupt_backup), a aplikacja wystartuje od listy bazowej. Postęp ucznia zostaje.",
              confirmLabel: "Zacznij od nowa"
            }).then(function (ok) {
              if (!ok) return;
              ELM.store.backupCorrupt(loaded.raw);
              replaceContent(ELM.createDefaultData());
            });
          }
        }, "Zacznij od listy bazowej")
      ])
    ]));
  }

  /** Ostatnia deska ratunku przy nieoczekiwanym błędzie. */
  function showFatal(err) {
    console.error(err);
    const view = document.getElementById("view");
    if (!view) return;
    view.replaceChildren(el("div", { class: "error-screen" }, [
      el("h1", { text: "Coś poszło nie tak" }),
      el("p", { text: "Aplikacja napotkała nieoczekiwany błąd. Spróbuj odświeżyć stronę. Jeśli problem wraca, zaimportuj kopię zapasową w menu „Dane”." }),
      el("div", { class: "error-details", text: String(err && err.stack || err) }),
      el("div", { class: "error-actions" }, [
        el("button", { type: "button", class: "btn btn-primary", onclick: function () { location.reload(); } }, "Odśwież stronę"),
        el("button", { type: "button", class: "btn btn-secondary", onclick: function () { ELM.dataMenu.importAll(); } }, "Importuj dane…")
      ])
    ]));
  }

  ELM.app = {
    init: init,
    getActiveLevel: getActiveLevel,
    getActiveCategory: getActiveCategory,
    getBucket: getBucket,
    getStats: getStats,
    getLevelStats: getLevelStats,
    selectLevel: selectLevel,
    levelHash: levelHash,
    goToList: goToList,
    selectCategory: selectCategory,
    ALL_CATEGORIES: ALL_CATEGORIES,
    refreshProgress: refreshProgress,
    refreshLearning: refreshLearning,
    reportSaveError: reportSaveError,
    saveContentNow: saveContentNow,
    saveProgressNow: saveProgressNow,
    saveUI: saveUI,
    setProgress: setProgress,
    replaceContent: replaceContent,
    replaceProgress: replaceProgress,
    replaceProfiles: replaceProfiles,
    getActiveProfile: getActiveProfile,
    hasProfiles: hasProfiles,
    withProfile: withProfile,
    renderAll: renderAll,
    whenShown: whenShown,
    addProfile: addProfile,
    selectProfile: selectProfile,
    profilesChanged: profilesChanged,
    countDone: countDone
  };

  // Start po wczytaniu strony
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(window.ELM);
