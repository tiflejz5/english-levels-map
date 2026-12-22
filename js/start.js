/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * start.js — pierwsze uruchomienie (#/start): imię, cel, poziom, minuty dziennie. Każdy krok można pominąć.
 *
 * Do końca kreatora nic nie jest zapisane; profil powstaje raz, razem z punktem startu Szlaku (a z nim talie fiszek),
 * przypiętym egzaminem i celem dziennym. Potem od razu pierwsza lekcja albo test poziomu.
 * Kto ma już profil, trafia z tego adresu na Dziś.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const el = ELM.utils.el;
  const STEPS = 4;
  const DEFAULT_NAME = "Mój profil";

  let draft = null;
  let finishing = false; // profil już jest, a pierwsza lekcja dopiero się otwiera

  function fresh() { return { step: 1, name: "", goal: null, exam: null, date: "", level: null, test: false, minutes: null }; }

  function exams() { return ELM.EXAM_REGISTRY.exams.filter(function (e) { return e.status !== "hidden"; }); }

  /** „Mój profil”, a gdy taki już jest, „Mój profil 2”… */
  function freeName() {
    for (let i = 1; i < 1000; i++) {
      const v = ELM.profiles.validateName(DEFAULT_NAME + (i > 1 ? " " + i : ""), null);
      if (!v.error) return v.name;
    }
    return DEFAULT_NAME;
  }

  // =====================================================================
  // KONIEC: profil i pierwsza lekcja
  // =====================================================================

  function finish() {
    const d = draft;
    finishing = true;
    ELM.app.addProfile(d.name || freeName());
    if (!d.test) ELM.szlakStore.setStart(d.level || "A1", d.level ? "manual" : "default");
    const exam = d.goal === "egzamin" && d.exam ? ELM.examMy.byId(d.exam) : null;
    if (exam) {
      if (d.date) ELM.examMy.setDate(exam, d.date);
      ELM.examMy.pin(exam.id);
    }
    ELM.profileData.saveDaily({ goal: d.goal, minutes: d.minutes || ELM.dayLogic.DEFAULT_MINUTES });
    ELM.day.status(); // plan na dziś powstaje przed pierwszą lekcją, żeby ją policzył
    draft = null;
    if (d.test) location.hash = ELM.levelTest.HASH; else ELM.day.startLesson();
  }

  // =====================================================================
  // KROKI
  // =====================================================================

  function go(step) {
    draft.step = step;
    if (step > STEPS) { finish(); return; }
    paint();
    const h = document.querySelector(".start-title");
    if (h) h.focus();
  }

  function next() { go(draft.step + 1); }

  function option(o) {
    return el("li", null, el("button", { type: "button", class: "option-btn" + (o.cls ? " " + o.cls : ""), "aria-pressed": o.on ? "true" : "false", onclick: o.pick }, [
      o.icon ? el("span", { class: "option-icon", "aria-hidden": "true" }, o.icon) : null,
      el("span", { class: "option-text" }, [el("strong", { text: o.title }), o.note ? el("span", { class: "option-note", text: o.note }) : null])
    ]));
  }

  function stepName() {
    const input = el("input", { type: "text", class: "field", id: "start-name", maxlength: "40", autocomplete: "nickname", value: draft.name, "aria-describedby": "start-error", placeholder: "np. Ola" });
    const error = el("p", { class: "menu-error", id: "start-error", "aria-live": "polite" });
    return {
      title: "Jak mamy się do Ciebie zwracać?",
      lead: "Imię albo pseudonim. Zostaje tylko w tej przeglądarce.",
      body: el("form", { class: "start-form", novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        if (!input.value.trim()) { draft.name = ""; next(); return; }
        const v = ELM.profiles.validateName(input.value, null);
        if (v.error) { error.textContent = v.error; input.setAttribute("aria-invalid", "true"); input.focus(); return; }
        draft.name = v.name;
        next();
      } }, [
        el("label", { class: "field-label", for: "start-name", text: "Imię lub pseudonim" }), input, error,
        el("button", { type: "submit", class: "btn btn-primary" }, "Dalej")
      ]),
      skip: function () { draft.name = ""; }
    };
  }

  function stepGoal() {
    const pick = function (goal) { return function () { draft.goal = goal; draft.exam = null; draft.date = ""; next(); }; };
    const icon = function (n) { return ELM.icon(n, { size: 22 }); };
    const list = [
      option({ title: "Do szkoły", note: "Lekcje, sprawdziany, oceny.", icon: icon("notebook-pen"), on: draft.goal === "szkola", pick: pick("szkola") }),
      option({ title: "Do egzaminu", note: "Ósmoklasisty, matura, certyfikat.", icon: icon("graduation-cap"), on: draft.goal === "egzamin", pick: function () { draft.goal = "egzamin"; paint(); focusOn(".start-exams .option-btn"); } }),
      option({ title: "Dla siebie", note: "Praca, podróże, przyjemność.", icon: icon("map"), on: draft.goal === "dla-siebie", pick: pick("dla-siebie") })
    ];
    const body = [el("ul", { class: "start-options" }, list)];
    if (draft.goal === "egzamin") body.push(examPicker());
    return {
      title: "Po co uczysz się angielskiego?", lead: "Pod ten cel ustawimy stronę Dziś.", body: body,
      skip: function () { draft.goal = null; draft.exam = null; draft.date = ""; }
    };
  }

  function examPicker() {
    const parts = [
      el("h2", { class: "start-sub", text: "Który egzamin?" }),
      el("ul", { class: "start-options start-exams" }, exams().map(function (e) {
        return option({ title: e.label, note: e.subtitle, on: draft.exam === e.id, pick: function () {
          draft.exam = e.id;
          draft.date = e.suggestedDate && e.suggestedDate >= ELM.learn.today() ? e.suggestedDate : "";
          paint();
          focusOn("#start-date");
        } });
      }))
    ];
    if (draft.exam) {
      parts.push(el("div", { class: "start-date" }, [
        el("label", { class: "field-label", for: "start-date", text: "Data egzaminu" }),
        el("input", { type: "date", class: "field", id: "start-date", value: draft.date, onchange: function (e) { draft.date = ELM.learn.isDay(e.target.value) ? e.target.value : ""; } }),
        el("p", { class: "field-hint", text: draft.date ? "To termin główny. Zmień go, jeśli zdajesz kiedy indziej." : "Nie znasz jeszcze daty? Zostaw puste pole." }),
        el("button", { type: "button", class: "btn btn-primary", onclick: next }, "Dalej")
      ]));
    }
    return el("div", { class: "start-exam" }, parts);
  }

  function stepLevel() {
    const exam = draft.exam ? ELM.examMy.byId(draft.exam) : null;
    return {
      title: "Jaki jest Twój poziom?",
      lead: exam ? "Wybierz obecny poziom, a nie ten z egzaminu. Od niego zacznie się Szlak." : "Od niego zacznie się Szlak. Zmienisz go w każdej chwili.",
      body: [
        el("ul", { class: "start-options" }, option({
          title: "Nie wiem, sprawdź mnie", note: "12 pytań, ok. 6 minut. Test zaczniesz po ostatnim kroku.", icon: ELM.icon("target", { size: 22 }), on: draft.test,
          pick: function () { draft.test = true; draft.level = null; next(); }
        })),
        el("ul", { class: "start-options start-levels" }, ELM.LEVEL_IDS.map(function (id) {
          const level = ELM.state.content.levels.find(function (l) { return l.id === id; });
          const m = /^\*\*(.+?)\*\*/.exec(String((level && level.description) || ""));
          return option({ title: id, note: m ? m[1] : "", cls: "lvl-" + id, icon: ELM.ui.landIcon(id, { size: 22 }), on: draft.level === id, pick: function () { draft.level = id; draft.test = false; next(); } });
        }))
      ],
      skip: function () { draft.level = null; draft.test = false; }
    };
  }

  function stepMinutes() {
    return {
      title: "Ile minut dziennie?",
      lead: draft.test ? "Z tych minut ułożymy plan na każdy dzień. Teraz zaczniesz od testu." : "Z tych minut ułożymy plan na każdy dzień. Zaraz potem pierwsza lekcja.",
      body: ELM.day.minutesPicker(draft.minutes, function (m) { draft.minutes = m; next(); }),
      skip: function () { draft.minutes = null; }
    };
  }

  function focusOn(selector) { const n = document.querySelector(selector); if (n) n.focus(); }

  // =====================================================================
  // WIDOK
  // =====================================================================

  function paint() {
    const view = document.getElementById("view");
    const s = [stepName, stepGoal, stepLevel, stepMinutes][draft.step - 1]();
    view.replaceChildren(el("section", { class: "start-box", "aria-label": "Pierwsze uruchomienie" }, [
      el("div", { class: "start-top" }, [
        el("p", { class: "start-count num", text: "Krok " + draft.step + " z " + STEPS }),
        el("button", { type: "button", class: "btn btn-link start-skip-all", onclick: finish }, "Pomiń wszystko")
      ]),
      el("div", { class: "start-bar", "aria-hidden": "true" }, el("span", { style: "transform:scaleX(" + draft.step / STEPS + ")" })),
      el("h1", { class: "start-title", tabindex: "-1", text: s.title }),
      el("p", { class: "tool-lead", text: s.lead })
    ].concat(s.body, el("div", { class: "start-nav" }, [
      draft.step > 1 ? el("button", { type: "button", class: "btn btn-secondary", onclick: function () { go(draft.step - 1); } }, ELM.ui.withIcon("chevron-left", "Wstecz")) : null,
      el("button", { type: "button", class: "btn btn-link start-skip", onclick: function () { s.skip(); next(); } }, "Pomiń ten krok")
    ]))));
    ELM.utils.setScroll(0);
  }

  function render() {
    const view = document.getElementById("view");
    view.className = "view start-view";
    view.dataset.file = "#/start";
    document.title = "Zacznij naukę · English Levels Map";
    if (ELM.app.getActiveProfile()) {
      if (!finishing) { location.replace("#/dzis"); return; }
      view.replaceChildren(el("p", { class: "tool-note", role: "status", text: "Otwieram pierwszą lekcję…" }));
      return;
    }
    draft = draft || fresh();
    paint();
    if (draft.step === 1 && window.matchMedia("(pointer: fine)").matches) focusOn("#start-name");
  }

  /** Nowe wejście na adres. */
  function onEnter() { finishing = false; draft = null; }

  ELM.start = { HASH: "#/start", render: render, onEnter: onEnter };
})(window.ELM);
