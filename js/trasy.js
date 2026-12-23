/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * trasy.js — jedna mapa: adres → widok → pliki potrzebne do jego narysowania. Wczytywany pierwszy (w <head>).
 *
 * ELM.trasy   — rozpoznawanie adresów bez wczytywania modułów widoków:
 *     rozpoznaj(hash) → { view, route, levelId? }     (view jak w ELM.state.view, js/app.js)
 *     przekieruj(hash) → nowy adres dla starych linków (#/fiszki…, #/bledy…) albo null
 *     fiszki(hash), cwiczenia(hash), lab(hash)…       pojedyncze trasy (używają ich też moduły)
 * ELM.pliki   — wczytywanie na żądanie zwykłym <script> (działa z file://, bez modułów ES i fetch):
 *     need(grupy) → Promise    wczytuje brakujące pliki grup (równolegle, każdy raz); odrzucony, gdy któregoś brak
 *                              (plik .css dołącza jako <link rel="stylesheet">)
 *     has(grupy)               czy wszystko już wczytane (wtedy rysujemy od razu, bez migania)
 *     plan(hash, maProfil)     grupy potrzebne dla adresu
 *     ahead(grupy)             to samo na zapas (pomija przy oszczędzaniu danych)
 *     slot(grupy, fn)          miejsce na element spoza pierwszego ekranu: fn() od razu albo po wczytaniu
 *
 * NOWY MODUŁ WIDOKU: dopisz jego plik do GRUPY, trasę do TRASY i PLAN. Moduły w grupach nie mogą przy wczytaniu
 * sięgać do innych modułów z grup (kolejność wczytania nie jest gwarantowana) — tylko do powłoki z index.html.
 *
 * Grupa „profil” ma też magazyny fiszek, Szlaku i paszportu. Kod, który czyta albo usuwa dane wszystkich profili
 * (eksport, import, reset, usunięcie profilu), musi najpierw wywołać ELM.pliki.need("profil").
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const D = typeof document === "undefined" ? null : document; // testy jednostkowe działają w Node

  // =====================================================================
  // GRUPY PLIKÓW (powłoka — skrypty z index.html — nie jest tu wymieniona)
  // =====================================================================

  const GRUPY = {
    dzis: ["js/today.js"],
    glowna: ["dane/liczby.js", "js/home.js"],
    start: ["js/start.js"], // pierwsze uruchomienie
    sesja: ["js/sesja.js"],
    profil: ["js/fiszki-harmonogram.js", "js/fiszki-logic.js", "js/fiszki-store.js", "dane/fiszki/fiszki-indeks.js", "js/fiszki.js",
      "js/szlak-logic.js", "js/szlak-store.js", "szlak/szlak-dane.js", "js/szlak.js", "js/reviews.js", "js/powtorki.js", "js/day-logic.js", "js/day.js",
      "js/final-logic.js", "js/level-final.js", "js/paszport-logic.js", "js/paszport-store.js", "js/motywacja.js", "js/dzwiek.js", "css/paszport.css"],
    paszport: ["js/paszport.js"],
    kroki: ["css/lekcja.css", "js/lekcja-logic.js", "js/lekcja.js"], // lekcja w krokach: #/szlak/<przystanek>
    dziennik: ["js/journal.js"],
    silnik: ["js/exercise-logic.js", "js/exercise-engine.js", "js/journal.js", "js/sesja.js"],
    centrum: ["js/exercise-hub.js"],
    talie: ["js/fiszki-browse.js", "js/fiszki-words.js", "js/search-logic.js", "js/sesja.js"],
    zadaniaC1: ["js/exercise-logic.js", "js/c1-exercises.js", "js/journal.js"],
    powtorkaBledu: ["js/mistake-task.js"],
    pisarz: ["js/writing-trainer.js"],
    c1: ["js/c1-writing.js", "js/c1-speaking.js"],
    test: ["js/level-test.js", "js/journal.js", "js/sesja.js"],
    lab: ["js/tense-lab.js"],
    statystyki: ["js/stats-page.js"],
    notatki: ["js/notes.js", "js/search-logic.js"],
    pisanie: ["js/pisanie.js"],
    prawne: ["js/legal.js"],
    podstrona: ["js/notes.js", "js/toc.js"],
    druk: ["js/print.js"],
    szukaj: ["js/search.js", "js/search-logic.js"],
    skroty: ["js/shortcuts.js"],
    swieto: ["js/celebrate.js"],
    nagrody: ["css/nagrody.css", "js/nagrody-logic.js", "js/nagrody.js"], // koniec lekcji w krokach i wynik quizu przystanku
    // Grafiki krain: wczytuje je js/sceny.js pojedynczo, tu są po to, żeby sw.js zapisał je do pracy bez internetu
    krainy: ["assets/sceny/a1.js", "assets/sceny/a2.js", "assets/sceny/b1.js", "assets/sceny/b2.js", "assets/sceny/c1.js", "assets/sceny/c2.js", "assets/stemple.js"],
    pwa: ["js/pwa.js"],
    // Zadania od nauczyciela: uczeń, nauczyciel, lekcja na rzutniku (style w css/zadania.css)
    zadania: ["css/zadania.css", "js/zadania-logic.js", "js/zadania.js"],
    nauczyciel: ["js/search-logic.js", "assets/vendor/qrcode.js", "js/nauczyciel.js"],
    lekcja: ["js/tryb-lekcji.js"],
    plany: ["js/plan-logic.js", "js/plan-store.js", "js/plan-ui.js"], // wykonywane po kolei (PO_KOLEI)
    "tresc-c1-certyfikat": ["niezbednik/certyfikat-c1-tresc.js"]
  };
  ["a1", "a2", "b1", "b2", "c1", "c2"].forEach(function (l) { GRUPY["tresc-" + l] = ["niezbednik/tresci/" + l + ".js"]; });

  /** Wyjątek od dowolnej kolejności: każdy z tych plików przy wczytaniu korzysta z poprzedniego. */
  const PO_KOLEI = GRUPY.plany;

  /**
   * Plany są wyłączone, więc ich kodu nikt nie pobiera przy wejściu. Ta sama wartość co PLANS_ENABLED
   * w js/plan-logic.js (pilnuje tego npm test); o trybie demo rozstrzyga plan-logic.js (tylko localhost).
   */
  const PLANY = false;
  function withPlans() { return PLANY || (!!D && /[?&]plany=demo(&|$)/.test(location.search)); }

  /** Pliki grup bez powtórzeń. „egzamin:<id>” = dane egzaminu z rejestru. */
  function filesOf(groups) {
    const out = [];
    [].concat(groups).forEach(function (g) {
      const files = /^egzamin:/.test(g) ? ["niezbednik/" + g.slice(8) + "-dane.js"] : GRUPY[g];
      if (!files) throw new Error("Nieznana grupa plików: " + g);
      files.forEach(function (f) { if (out.indexOf(f) === -1) out.push(f); });
    });
    return out;
  }

  // =====================================================================
  // TRASY (czyste funkcje: adres → opis widoku albo null)
  // =====================================================================

  function decode(x) { try { return decodeURIComponent(x); } catch (e) { return x; } }
  function parts(rest) { return String(rest || "").replace(/\/+$/, "").split("/").filter(Boolean).map(decode); }

  const T = {
    test: function (hash) { return /^#\/test-poziomu\/?$/.test(hash || "") ? { kind: "test" } : null; },
    start: function (hash) { return /^#\/start\/?$/.test(hash || "") ? { kind: "start" } : null; },
    dzis: function (hash) { return /^#\/dzis\/?$/.test(hash || "") ? { kind: "today" } : null; },
    powtorki: function (hash) { return /^#\/powtorki(?:\/na-dzis)?\/?$/.test(hash || "") ? { kind: "today" } : null; },
    dziennik: function (hash) { return /^#\/powtorki\/moje-bledy\/?$/.test(hash || "") ? { kind: "list" } : null; },
    statystyki: function (hash) { return /^#\/statystyki\/?$/.test(hash || "") ? { kind: "stats" } : null; },
    notatki: function (hash) { return /^#\/notatki\/?$/.test(hash || "") ? { kind: "notes" } : null; },

    cwiczenia: function (hash) {
      const fin = /^#\/([abcABC][12])\/test\/?$/.exec(hash || "");
      if (fin) return { kind: "final", id: fin[1].toUpperCase() }; // test końcowy poziomu (js/level-final.js)
      const weak = /^#\/cwiczenia\/slabe(?:\/([a-z0-9-]+))?\/?$/.exec(hash || "");
      if (weak) return { kind: "weak", id: weak[1] || "" }; // trening słabych punktów (cały albo jeden temat)
      const hub = /^#\/cwiczenia(\/mieszane)?\/?$/.exec(hash || "");
      if (hub) return { kind: "hub", section: hub[1] ? "mieszane" : null }; // Centrum ćwiczeń (js/exercise-hub.js)
      const m = /^#\/cwiczenia\/(zestaw|mix)\/([a-z0-9-]+)\/?$/.exec(hash || "");
      if (m) return { kind: m[1] === "zestaw" ? "set" : "mix", id: m[2] };
      return /^#\/cwiczenia\/sesja\/?$/.test(hash || "") ? { kind: "custom" } : null;
    },

    lab: function (hash) {
      const m = /^#\/laboratorium-czasow(?:\/([a-z0-9-]+)(?:\/([a-z0-9-]+)\/([a-z0-9-]+))?)?\/?$/.exec(hash || "");
      if (!m) return null;
      if (!m[1]) return { tab: "map" };
      if (m[1] === "dobierz") return { tab: "pick" };
      if (m[1] === "porownaj") return { tab: "compare", a: m[2] || null, b: m[3] || null };
      return m[2] ? null : { tab: "card", id: m[1] };
    },

    fiszki: function (hash) {
      const m = /^#\/powtorki\/(talie|sesja|moje-slowa)(?:\/([^?]*))?(?:\?.*)?$/.exec(hash || "");
      if (!m) return null;
      if (m[1] === "sesja") return { kind: "session" };
      if (m[1] === "moje-slowa") return { kind: "words" };
      const p = parts(m[2]);
      if (!p.length) return { kind: "home" };
      if (p[0] === "import") return { kind: "import" };
      if (p[0] === "tematy") return { kind: "themes", level: /^(a1|a2|b1)$/.test(p[1] || "") ? p[1].toUpperCase() : "" };
      if (p[0] === "talia" && p[1] === "u-moje-slowa" && !p[2]) return { kind: "words" }; // talia systemowa „Moje słowa”
      if (p[0] === "talia" && p[1]) {
        if (p[2] === "nowa") return { kind: "edit", deck: p[1], card: null };
        if (p[2] === "karta" && p[3]) return { kind: "edit", deck: p[1], card: p[3] };
        return { kind: "deck", deck: p[1] };
      }
      return { kind: "home" };
    },

    szlak: function (hash) {
      const m = /^#\/szlak(?:\/([a-z0-9-]+))?\/?$/.exec(hash || "");
      if (!m) return null;
      // Przystanek (a1-03) to lekcja w krokach, powtórka odcinka (a1-u1-powtorka) otwiera się na Szlaku
      return /^[abc][12]-\d+$/.test(m[1] || "") ? { kind: "lesson", id: m[1] } : { kind: "trail", open: m[1] || null };
    },

    /** Paszport wędrowca: stemple, pocztówki, kapsuła czasu krainy. */
    paszport: function (hash) {
      const m = /^#\/paszport(?:\/(pocztowki|kapsula\/([abcABC][12])))?\/?$/.exec(hash || "");
      if (!m) return null;
      return m[2] ? { kind: "capsule", level: m[2].toUpperCase() } : { kind: m[1] ? "postcards" : "stamps" };
    },

    pisanie: function (hash) {
      const m = /^#\/pisanie(?:\/(.*))?$/.exec(hash || "");
      if (!m) return null;
      const p = parts(m[1]);
      if (p[0] === "wzorce" && p[1] && p[2]) return { kind: "model", exam: p[1], task: p[2] };
      return p[0] === "zwroty" ? { kind: "phrases", group: p[1] || "" } : { kind: "list" };
    },

    /** Zadania od nauczyciela: „#/zadanie/<kod>” (uczeń), „#/lekcja/<kod>” (rzutnik), „#/nauczyciel[/wyniki]”. Kod sprawdza js/zadania-logic.js. */
    zadanie: function (hash) {
      const m = /^#\/zadanie(?:\/([\s\S]*))?$/.exec(String(hash || "").slice(0, 2100));
      return m ? { kind: m[1] ? "assignment" : "list", code: m[1] || "" } : null;
    },
    lekcja: function (hash) {
      const m = /^#\/lekcja\/([\s\S]+)$/.exec(String(hash || "").slice(0, 2100));
      return m ? { kind: "lesson", code: m[1] } : null;
    },
    nauczyciel: function (hash) {
      const m = /^#\/nauczyciel(\/wyniki)?\/?$/.exec(hash || "");
      return m ? { kind: m[1] ? "results" : "create" } : null;
    },

    prawne: function (hash) {
      const h = String(hash || "").replace(/\/+$/, "");
      return h === "#/prywatnosc" ? { kind: "privacy" } : h === "#/prawa-autorskie" ? { kind: "copyright" } : null;
    },

    /** Zakładka „Certyfikat C1” (js/c1-core.js). */
    c1: function (hash) {
      const m = /^#\/certyfikat-c1(?:\/(.*))?$/.exec(hash || "");
      if (!m) return null;
      const p = parts(m[1]);
      if (!p.length) return { kind: "page", id: "przeglad" };
      if (p[0] === "cwiczenia") return p[1] ? { kind: "exercise", id: p[1] } : { kind: "exercises" };
      if (p[0] === "trening-pisanie") return { kind: "writing", task: p[1] || null };
      return p[0] === "trening-speaking" ? { kind: "speaking" } : { kind: "page", id: p[0] };
    },

    /** Podstrona niezbędnika: "#/a1/czasy-present-simple" → { file: "a1/czasy-present-simple.md" }. */
    podstrona: function (hash) {
      const m = /^#\/(.+)$/.exec(hash || "");
      if (!m) return null;
      const path = decode(m[1]).replace(/\/+$/, "");
      const sc = /^([abc][12])\/sciaga$/i.exec(path); // ściąga poziomu: #/a2/sciaga
      if (sc) return { file: "sciagi/" + sc[1].toLowerCase() + ".md", sciaga: sc[1].toUpperCase() };
      return { file: path + ".md" };
    }
  };

  // Kolejność ma znaczenie: pierwsza pasująca trasa wygrywa (egzaminy z rejestru i podstrony sprawdzamy na końcu)
  const TRASY = [["leveltest", T.test], ["start", T.start], ["today", T.dzis], ["powtorki", T.powtorki], ["journal", T.dziennik], ["exercises", T.cwiczenia],
    ["lab", T.lab], ["stats", T.statystyki], ["notes", T.notatki], ["fiszki", T.fiszki], ["legal", T.prawne], ["szlak", T.szlak], ["paszport", T.paszport],
    ["pisanie", T.pisanie], ["c1", T.c1], ["zadanie", T.zadanie], ["nauczyciel", T.nauczyciel], ["lekcja", T.lekcja]];

  function rozpoznaj(hash) {
    hash = hash || "";
    if (!hash || hash === "#" || hash === "#/") return { view: "home", route: null };
    for (let i = 0; i < TRASY.length; i++) {
      const r = TRASY[i][1](hash);
      if (r) return { view: TRASY[i][0], route: r };
    }
    const exam = ELM.exams ? ELM.exams.parseRoute(hash) : null; // egzaminy z rejestru (js/exam-core.js, powłoka)
    if (exam) return { view: "exam", route: exam };
    const level = /^#\/([abcABC][12])\/?$/.exec(hash);
    if (level) return { view: "level", route: null, levelId: level[1].toUpperCase() };
    const page = T.podstrona(hash);
    return page ? { view: "page", route: page } : { view: "home", route: null };
  }

  /** Stare adresy → „Fiszki i błędy” (location.replace w js/app.js). */
  function przekieruj(hash) {
    const h = String(hash || "");
    if (/^#\/bledy\/powtorki\/?$/.test(h)) return "#/powtorki/sesja?tylko=bledy";
    if (/^#\/bledy\/?$/.test(h)) return "#/powtorki/moje-bledy";
    if (/^#\/fiszki\/moje-slowa\/?$/.test(h)) return "#/powtorki/moje-slowa";
    if (/^#\/fiszki\/sesja\/?$/.test(h)) return "#/powtorki/sesja?tylko=talie";
    const m = /^#\/fiszki(?:\/(.*))?$/.exec(h);
    return m ? "#/powtorki/talie" + (m[1] ? "/" + m[1] : "") : null;
  }

  // =====================================================================
  // PLAN: widok → grupy
  // =====================================================================

  const PLAN = {
    home: function (r, hasProfile) { return ["glowna", "dzis"].concat(hasProfile ? ["profil"] : []); },
    start: function () { return ["start", "profil"]; },
    level: function () { return ["profil"]; },
    today: function () { return ["dzis", "profil"]; },
    powtorki: function () { return ["profil"]; },
    journal: function () { return ["profil", "dziennik"]; },
    fiszki: function () { return ["profil", "talie", "silnik", "powtorkaBledu", "zadaniaC1"]; },
    leveltest: function () { return ["profil", "test"]; },
    exercises: function (r) { return ["profil", "silnik", "notatki"].concat(r.kind === "hub" ? ["centrum"] : r.kind === "custom" ? ["nagrody"] : []); },
    lab: function () { return ["lab", "silnik", "profil", "notatki"]; },
    stats: function () { return ["profil", "silnik", "statystyki"]; },
    notes: function () { return ["notatki"]; },
    szlak: function (r) { return r.kind === "lesson" ? ["profil", "silnik", "kroki", "nagrody", "tresc-" + r.id.slice(0, 2)] : ["profil"]; },
    paszport: function () { return ["profil", "paszport", "nagrody"]; },
    legal: function () { return ["prawne"]; },
    pisanie: function () { return ["pisanie", "profil", "talie", "tresc-c1-certyfikat"]; },
    zadanie: function () { return ["zadania", "silnik", "profil"]; },
    nauczyciel: function () { return ["zadania", "nauczyciel", "silnik", "profil"]; },
    lekcja: function () { return ["zadania", "lekcja", "silnik", "profil"]; },
    c1: function (r) {
      const g = ["tresc-c1-certyfikat", "profil", "podstrona", "pisanie"];
      if (r.kind === "exercise") g.push("zadaniaC1");
      if (r.kind === "writing" || r.kind === "speaking") g.push("pisarz", "c1");
      return g;
    },
    exam: function (r) {
      if (r.kind === "soon") return [];
      const g = ["egzamin:" + r.examId, "profil", "podstrona", "pisanie"];
      if (r.kind === "exercises" || r.kind === "set") g.push("silnik", "zadaniaC1");
      if (r.kind === "writing") g.push("pisarz");
      return g;
    },
    page: function (r) {
      if (r.sciaga) return ["tresc-" + r.sciaga.toLowerCase(), "druk"];
      const m = /^([abc][12])\//.exec(r.file);
      return m ? ["tresc-" + m[1], "podstrona"] : [];
    }
  };

  /** Widoki, które bez profilu pokazują kartę powitalną (js/profiles.js) — jak PERSONAL_VIEWS w js/render.js. */
  const OSOBISTE = ["today", "powtorki", "journal", "fiszki", "stats", "notes", "leveltest", "szlak", "paszport"];

  function planOf(where, hasProfile) {
    const extra = withPlans() ? ["plany"] : []; // przed rysowaniem: ELM.planUI.gate() w js/render.js
    if (!hasProfile && OSOBISTE.indexOf(where.view) !== -1) return extra;
    return PLAN[where.view](where.route || {}, hasProfile).concat(extra);
  }

  function plan(hash, hasProfile) { return planOf(rozpoznaj(przekieruj(hash) || hash), hasProfile); }

  // =====================================================================
  // WCZYTYWANIE
  // =====================================================================

  /** Numer wersji z adresu tego skryptu (?v=…): wszystkie pliki na żądanie dostają ten sam. */
  const VERSION = (function () {
    const m = /[?&]v=([\w.-]+)/.exec((D && D.currentScript && D.currentScript.getAttribute("src")) || "");
    return m ? m[1] : "";
  })();

  function asset(file) { return file + (VERSION ? "?v=" + VERSION : ""); }

  const loading = {}; // src → Promise
  const done = {};    // plik (bez ?v=) → true po wykonaniu

  function loadScript(src) {
    if (loading[src]) return loading[src];
    loading[src] = new Promise(function (resolve, reject) {
      const css = /\.css(\?|$)/.test(src);
      const s = D.createElement(css ? "link" : "script");
      if (css) { s.rel = "stylesheet"; s.href = src; } else s.src = src;
      if (PO_KOLEI.indexOf(src.replace(/\?.*$/, "")) !== -1) s.async = false; // pobierane równolegle, wykonywane po kolei
      s.onload = function () { done[src.replace(/\?.*$/, "")] = true; resolve(); };
      s.onerror = function () { delete loading[src]; s.remove(); reject(new Error("Nie udało się wczytać " + src)); };
      D.head.appendChild(s);
    });
    return loading[src];
  }

  /** Skrypty z index.html (powłoka) też są wczytane — wywołuje js/app.js na starcie. */
  function shellReady() {
    Array.prototype.forEach.call(D.querySelectorAll("script[src]"), function (s) { done[s.getAttribute("src").replace(/\?.*$/, "")] = true; });
  }

  function loadModule(file) { return loadScript(asset(file)); }

  function has(groups) { return filesOf(groups).every(function (f) { return done[f]; }); }

  function need(groups) {
    return Promise.all(filesOf(groups).filter(function (f) { return !done[f]; }).map(loadModule)).then(function () { });
  }

  /** Oszczędzanie danych albo bardzo wolna sieć: niczego nie wczytujemy na zapas. */
  function sparing() {
    const c = navigator.connection;
    return !!(c && (c.saveData || /2g$/.test(c.effectiveType || "")));
  }

  /** Wczytuje grupy na zapas (bez komunikatów; błąd = plik wczyta się przy wejściu). Promise zawsze spełniony. */
  function ahead(groups) {
    return sparing() || has(groups) ? Promise.resolve() : need(groups).catch(function () { });
  }

  function slot(groups, make) {
    if (has(groups)) return make();
    const place = D.createElement("span");
    place.hidden = true;
    need(groups).then(function () {
      if (!place.isConnected) return; // strona zmieniła się przed wczytaniem
      const node = make();
      if (node) place.replaceWith(node); else place.remove();
    }, function (e) { console.warn(e.message); place.remove(); });
    return place;
  }

  ELM.trasy = Object.assign({ rozpoznaj: rozpoznaj, przekieruj: przekieruj }, T);
  ELM.pliki = { VERSION: VERSION, GRUPY: GRUPY, PLANY: PLANY, filesOf: filesOf, plan: plan, planOf: planOf, has: has, need: need, slot: slot, ahead: ahead, asset: asset, shellReady: shellReady };
  ELM.loadScript = loadScript;
  ELM.loadModule = loadModule; // moduł albo plik danych z tym samym ?v=… co skrypty startowe

  // =====================================================================
  // ZAPOWIEDZI MODUŁÓW: to, czego powłoka i inne widoki używają, zanim moduł się wczyta.
  // Moduł po wczytaniu podmienia cały obiekt na prawdziwy.
  // =====================================================================

  /** Funkcja silnika zwracająca Promise: najpierw wczytuje silnik, potem woła prawdziwą. */
  function viaEngine(name) {
    return function () {
      const args = arguments;
      return need("silnik").then(function () { return ELM.exercises[name].apply(null, args); });
    };
  }

  ELM.exercises = {
    BASE: "#/cwiczenia",
    asset: asset,
    parseRoute: T.cwiczenia,
    loadIndex: viaEngine("loadIndex"),
    loadSets: viaEngine("loadSets"),
    loadTopicItems: viaEngine("loadTopicItems"),
    setLabels: viaEngine("setLabels"),
    startCustom: viaEngine("startCustom"),
    topicSection: function (id) { return slot("silnik", function () { return ELM.exercises.topicSection(id); }); },
    /** Brak API albo głosy wczytane, ale żadnego angielskiego. Liczy też powtórki (js/reviews.js), więc musi działać bez silnika. */
    noEnglishVoice: function () {
      const s = "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function" ? window.speechSynthesis : null;
      const all = s ? s.getVoices() : [];
      return !s || (all.length > 0 && !all.some(function (v) { return /^en/i.test(v.lang); }));
    }
  };
  ELM.levelTest = { HASH: "#/test-poziomu" };

  // =====================================================================
  // PIERWSZY WIDOK: pliki adresu pobieramy równolegle z powłoką (tylko http(s); z file:// i tak są pod ręką)
  // =====================================================================

  if (D && /^https?:$/.test(location.protocol)) {
    let hasProfile = false;
    try { hasProfile = JSON.parse(localStorage.getItem("elm_profiles_v1")).profiles.length > 0; } catch (e) { /* brak profili */ }
    filesOf(plan(location.hash, hasProfile)).forEach(function (f) {
      const l = D.createElement("link");
      l.rel = "preload"; l.as = /\.css$/.test(f) ? "style" : "script"; l.href = asset(f);
      D.head.appendChild(l);
    });
  }
})(window.ELM);
