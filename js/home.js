/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * home.js — strona główna (#/).
 *   Gość: obietnica i dwa przyciski, przykładowe zadania, mapa krain, egzaminy, dla nauczycieli.
 *   Profil: „Wróć do nauki” z następnym krokiem (js/day.js), mapa krain, egzaminy.
 * Tekst obietnicy i rozwijana część „Poziomy, godziny i wskazówki” pochodzą z niezbednik/strona-glowna.md,
 * a liczby i przykładowe zadania z dane/liczby.js (tools/zbuduj-liczby.js liczy je z danych).
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const el = ELM.utils.el;

  function plural(n, one, few, many) { return n + " " + ELM.c1.plural(n, one, few, many); }

  // =====================================================================
  // GOŚĆ
  // =====================================================================

  function checkLevel() {
    ELM.app.withProfile("Test ma 12 pytań i trwa ok. 6 minut.", function () { location.hash = ELM.levelTest.HASH; });
  }

  /** Ten sam układ co wstęp w index.html (szablon home-intro), więc przy podmianie nic nie skacze. */
  function pitch(intro) {
    const n = ELM.LICZBY;
    return el("div", { class: "home-pitch" }, [
      el("h1", { text: intro.title }),
      el("p", { class: "home-lead", text: intro.lead }),
      el("div", { class: "home-cta" }, [
        el("a", { class: "btn btn-primary", href: "#/start" }, "Zacznij naukę"),
        el("button", { type: "button", class: "btn btn-secondary", onclick: checkLevel }, "Sprawdź swój poziom")
      ]),
      el("p", { class: "home-counts num", text: [
        plural(n.lekcje, "lekcja", "lekcje", "lekcji") + " na szlaku",
        plural(n.zadania, "zadanie", "zadania", "zadań"),
        plural(n.fiszki, "fiszka", "fiszki", "fiszek")
      ].join(" · ") })
    ]);
  }

  /** Przykładowe zadania: działają bez profilu i niczego nie zapisują. */
  function sample() {
    const items = ELM.LICZBY.przyklady;
    const box = el("section", { class: "card try-card", "aria-labelledby": "try-title" });

    function show(i, focus) {
      const it = items[i];
      const last = i === items.length - 1;
      const result = el("div", { class: "try-result", "aria-live": "polite" });
      const buttons = it.options.map(function (text, k) {
        return el("button", { type: "button", class: "try-option", lang: "en", onclick: function () { answer(k); } }, [el("span", { text: text })]);
      });
      function answer(k) {
        const right = k === it.correct;
        buttons.forEach(function (b, j) {
          b.disabled = true;
          if (j !== it.correct && j !== k) return;
          b.classList.add(j === it.correct ? "is-correct" : "is-wrong");
          b.appendChild(ELM.icon(j === it.correct ? "check" : "x", { size: 18 }));
        });
        const after = last
          ? el("a", { class: "btn btn-secondary", href: "#/start" }, ELM.ui.withIcon("arrow-right", "Zacznij od pierwszej lekcji"))
          : el("button", { type: "button", class: "btn btn-secondary", onclick: function () { show(i + 1, true); } }, ELM.ui.withIcon("arrow-right", "Następne zadanie"));
        result.replaceChildren(
          el("p", null, [el("strong", { text: right ? "Dobrze. " : "Poprawnie: " + it.options[it.correct] + ". " }), it.explanation]),
          after
        );
        after.focus({ preventScroll: true });
      }
      const prompt = el("p", { class: "try-prompt", id: "try-prompt", lang: "en", tabindex: "-1", text: it.prompt.replace(/_{3,}/g, "____") });
      box.replaceChildren(
        el("div", { class: "try-head" }, [el("h2", { id: "try-title", text: "Spróbuj od razu" }), el("span", { class: "tool-note num", text: it.level + " · " + (i + 1) + " z " + items.length })]),
        prompt,
        el("div", { class: "try-options", role: "group", "aria-labelledby": "try-prompt" }, buttons),
        result
      );
      if (focus) prompt.focus({ preventScroll: true });
    }
    show(0);
    return box;
  }

  function teachers() {
    return el("section", { class: "home-teachers", "aria-labelledby": "home-teachers-title" }, [
      el("h2", { id: "home-teachers-title", text: "Dla nauczycieli" }),
      el("p", { text: "Ułóż zadanie z lekcji i ćwiczeń, wyślij uczniom link albo kod QR, a wyniki zbierz w tabeli klasy. Bez kont i logowania. Każdy poziom ma też jednostronicową ściągę do druku." }),
      el("p", { class: "home-links" }, [
        el("a", { href: "#/nauczyciel" }, "Utwórz zadanie dla klasy"),
        el("a", { href: "#/a1/sciaga" }, "Ściąga A1 do druku"),
        el("a", { href: "#/cwiczenia" }, "Centrum ćwiczeń")
      ])
    ]);
  }

  // =====================================================================
  // PROFIL
  // =====================================================================

  function back() {
    const s = ELM.day.nextStep();
    return el("section", { class: "card home-back lvl-" + (ELM.today.currentLevelId() || "A1"), "aria-labelledby": "home-back-title" }, [
      el("div", { class: "home-back-text" }, [
        el("p", { class: "eyebrow", text: "Cześć, " + ELM.app.getActiveProfile().name }),
        el("h1", { id: "home-back-title", text: s.finished ? "Na dziś wystarczy" : "Wróć do nauki" }),
        s.finished ? el("p", { text: "Dzisiejszy plan jest zrobiony. Jeśli masz ochotę na więcej, dalej czeka:" }) : null,
        el("p", { class: "home-back-step" }, el("strong", { text: s.title })),
        el("p", { class: "tool-note", text: s.note })
      ]),
      el("div", { class: "home-cta" }, [
        ELM.day.stepButton(s, s.finished ? "btn-secondary" : "btn-primary"),
        el("a", { class: "btn btn-link", href: "#/dzis" }, "Plan na dziś")
      ])
    ]);
  }

  // =====================================================================
  // WIDOK
  // =====================================================================

  function map() {
    return el("section", { class: "home-map", "aria-labelledby": "home-map-title" }, [
      el("h2", { id: "home-map-title", text: "Sześć krain, jedna droga" }),
      ELM.today.landMap()
    ]);
  }

  function render() {
    const view = document.getElementById("view");
    const keepScroll = view.dataset.file === "#home" ? ELM.utils.getScroll() : 0;
    const doc = ELM.niezbednik.homeDoc(); // { title, lead, sections }
    const guest = !ELM.app.getActiveProfile();
    view.className = "view home-view";
    view.dataset.file = "#home";
    document.title = "English Levels Map (A1–C2)";
    view.replaceChildren(el("div", { class: "home" }, [
      guest ? el("div", { class: "home-hero" }, [pitch(doc), sample()]) : back(),
      map(),
      ELM.examCover.homeSection(),
      guest ? teachers() : null,
      el("details", { class: "home-more" }, [
        el("summary", { text: "Poziomy, godziny i wskazówki" }),
        doc.sections
      ])
    ]));
    ELM.utils.setScroll(keepScroll);
  }

  ELM.home = { render: render };
})(window.ELM);
