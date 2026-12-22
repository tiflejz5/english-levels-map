/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * tryb-lekcji.js — zadanie na rzutniku (#/lekcja/<kod>): jeden slajd naraz, duży tekst, odpowiedzi odsłaniane klawiszem.
 * Niczego nie zapisuje: ani w profilu, ani w dzienniku, ani w statystykach. Slajdy układa js/zadania-logic.js.
 *
 * Klawisze: Spacja / Enter / PageDown — odsłoń odpowiedź, potem dalej (PageDown wysyłają piloty do prezentacji);
 * → dalej bez odsłaniania; ← / PageUp — wstecz; + / − rozmiar tekstu; F — pełny ekran; Esc — zakończ (w pełnym ekranie
 * pierwszy Esc zamyka pełny ekran, tak działa przeglądarka).
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const U = ELM.utils;
  const el = U.el;
  const SCALES = [0.8, 1, 1.2, 1.45, 1.7, 2];
  const EXIT = "#/nauczyciel";

  function Z() { return ELM.zadaniaLogic; }

  let deck = null;   // { code, slides: [{ kicker, make(box, open), answer: czy jest co odsłonić }] }
  let at = 0;
  let open = false;  // odpowiedź na bieżącym slajdzie odsłonięta
  let scale = 1;     // indeks SCALES

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // =====================================================================
  // SLAJDY
  // =====================================================================

  function md(blocks) {
    const box = el("div", { class: "md tl-md" }, ELM.markdown.render(blocks));
    if (ELM.callouts) ELM.callouts.apply(box);
    return box;
  }

  function lines(text, cls) {
    return el("div", { class: cls }, String(text).split("\n").map(function (l) { return el("p", { text: l }); }));
  }

  function listenBtn(script, label) {
    const b = el("button", { type: "button", class: "btn btn-secondary btn-large", onclick: function () {
      if (b.dataset.on) { ELM.exercises.stopSpeaking(); idle(); return; }
      b.dataset.on = "1";
      b.replaceChildren.apply(b, ELM.ui.withIcon("pause", "Zatrzymaj"));
      ELM.exercises.speakScript({}, script, idle);
      focusStage();
    } });
    function idle() { delete b.dataset.on; b.replaceChildren.apply(b, ELM.ui.withIcon("volume-2", label)); }
    idle();
    if (ELM.exercises.noEnglishVoice()) return el("p", { class: "tl-note", text: "Ta przeglądarka nie ma angielskiego głosu. Przeczytaj nagranie na głos albo odsłoń tekst." });
    return b;
  }

  function questionView(q, box, shown) {
    if (q.note) box.appendChild(el("p", { class: "tl-note", text: q.note }));
    if (q.script) box.appendChild(listenBtn(q.script, "Odtwórz nagranie"));
    if (q.ask) box.appendChild(lines(q.ask, "tl-ask"));
    if (q.keyword) box.appendChild(el("p", { class: "tl-keyword", text: q.keyword }));
    (q.lines || []).forEach(function (l) { box.appendChild(el("p", { class: "tl-line", text: l })); });
    if (q.columns) box.appendChild(el("div", { class: "tl-columns" }, q.columns.map(function (c, k) {
      return el(k ? "ol" : "ul", { class: k ? "tl-letters" : null }, c.map(function (t) { return el("li", { text: t }); }));
    })));
    if (q.options) box.appendChild(el("ol", { class: "tl-options tl-letters" }, q.options.map(function (o, i) {
      const good = shown && i === q.correct;
      return el("li", { class: good ? "is-correct" : null }, [o, good ? ELM.icon("check", { size: 28, label: "poprawna odpowiedź" }) : null]);
    })));
    if (!shown) return;
    box.appendChild(el("div", { class: "tl-answer" }, [
      q.options ? null : q.columns ? el("ul", null, q.answer.split("; ").map(function (t) { return el("li", { text: t }); })) : lines(q.answer, "tl-answer-text"),
      q.explanation ? el("p", { class: "tl-expl", text: q.explanation }) : null,
      q.script && q.ask !== q.answer && q.note !== "Dyktando" ? el("details", null, [el("summary", { text: "Tekst nagrania" }), lines(q.script, "tl-script")]) : null
    ]));
  }

  /** Slajdy jednego kroku. */
  function slidesOf(e, c) {
    const kicker = e.title;
    if (e.kind === "l") {
      return Z().pageSlides(c.blocks).map(function (s) {
        return { kicker: kicker, answer: !!s.answer, make: function (box, shown) {
          box.appendChild(el("h2", { class: "tl-title", text: s.title || e.title }));
          box.appendChild(md(s.blocks));
          if (shown && s.answer) box.appendChild(el("div", { class: "tl-answer" }, md(s.answer)));
        } };
      });
    }
    const out = [];
    if (c.passage) out.push({ kicker: kicker, make: function (box) { box.appendChild(md(ELM.markdown.parse(c.passage).blocks)); } });
    if (c.script) out.push({ kicker: kicker, make: function (box) {
      box.appendChild(el("h2", { class: "tl-title", text: "Nagranie do kolejnych pytań" }));
      box.appendChild(listenBtn(c.script, "Odtwórz nagranie"));
    } });
    c.items.forEach(function (it, i) {
      const q = Z().questionSlide(it, ELM.exercises.modelAnswer(it), shuffle);
      out.push({ kicker: kicker + " · " + (i + 1) + " z " + c.items.length, answer: true, make: function (box, shown) { questionView(q, box, shown); } });
    });
    return out;
  }

  function build(a) {
    const A = ELM.zadania;
    return A.catalog().then(function () {
      return Promise.all(a.steps.map(function (k) {
        const e = A.entry(k);
        const missing = [{ kicker: a.title, make: function (box) { box.appendChild(el("p", { class: "tl-ask", text: e ? "Nie udało się wczytać: " + e.title : "Ten element nie istnieje w tej wersji aplikacji." })); } }];
        return e ? A.content(e).then(function (c) { return slidesOf(e, c); }).catch(function (err) { console.warn(err.message); return missing; }) : missing;
      }));
    }).then(function (parts) {
      const starts = [];
      const slides = [{ kicker: "", make: function (box) {
        box.appendChild(el("h1", { class: "tl-cover", text: a.title }));
        box.appendChild(el("ol", { class: "tl-toc" }, a.steps.map(function (k, i) {
          return el("li", null, el("button", { type: "button", class: "tl-toc-btn", onclick: function () { go(starts[i]); } }, A.titleOf(k)));
        })));
      } }];
      parts.forEach(function (p) { starts.push(slides.length); p.forEach(function (s) { slides.push(s); }); });
      return { code: a.code, title: a.title, slides: slides };
    });
  }

  // =====================================================================
  // WIDOK
  // =====================================================================

  function render(route) {
    const view = document.getElementById("view");
    const hash = location.hash;
    view.className = "view tl-view";
    view.dataset.file = "#/lekcja";
    let a;
    try { a = Z().decodeAssignment(Z().findAssignmentCode(route.code)); } catch (e) {
      ELM.zadania.problem(view, "Nie można otworzyć lekcji", e.message);
      return;
    }
    document.title = a.title + " · Lekcja · English Levels Map";
    if (deck && deck.code === a.code) { paint(); return; } // przerysowanie tej samej lekcji zostaje na tym samym slajdzie
    view.replaceChildren(el("p", { class: "tool-note", role: "status", text: "Przygotowuję slajdy…" }));
    build(a).then(function (d) {
      if (location.hash !== hash) return;
      deck = d;
      at = 0;
      open = false;
      paint();
    }, function (err) {
      console.warn(err.message);
      if (location.hash === hash) ELM.zadania.problem(view, "Nie udało się wczytać lekcji", "Sprawdź połączenie z internetem.", function () { render(route); });
    });
  }

  function onLesson() { return ELM.state.view === "lekcja" && !!deck && document.documentElement.classList.contains("lesson-mode"); }
  function focusStage() { const s = document.querySelector(".tl-stage"); if (s) s.focus({ preventScroll: true }); }

  function btn(label, icon, fn, opts) {
    return el("button", Object.assign({ type: "button", class: "btn btn-secondary", onclick: function () { fn(); focusStage(); } }, opts || {}), icon ? ELM.ui.withIcon(icon, label) : label);
  }

  function paint() {
    const view = document.getElementById("view");
    const s = deck.slides[at];
    document.documentElement.classList.add("lesson-mode");
    const box = el("div", { class: "tl-slide" });
    s.make(box, open);
    const last = at === deck.slides.length - 1;
    const hiding = s.answer && !open;
    view.replaceChildren(el("div", { class: "tl", style: "--tl-scale:" + SCALES[scale] }, [
      el("div", { class: "tl-top" }, [
        el("p", { class: "tl-kicker", text: s.kicker }),
        el("div", { class: "tl-tools" }, [
          btn("A−", null, function () { zoom(-1); }, { "aria-label": "Mniejszy tekst", disabled: scale === 0 }),
          btn("A+", null, function () { zoom(1); }, { "aria-label": "Większy tekst", disabled: scale === SCALES.length - 1 }),
          document.documentElement.requestFullscreen ? btn(document.fullscreenElement ? "Zamknij pełny ekran" : "Pełny ekran", null, fullscreen, { "data-fs": "" }) : null,
          el("button", { type: "button", class: "btn btn-link", onclick: leave }, "Zakończ")
        ])
      ]),
      el("div", { class: "tl-stage", tabindex: "-1", role: "region", "aria-live": "polite", "aria-label": "Slajd " + (at + 1) + " z " + deck.slides.length }, box),
      el("div", { class: "tl-bottom" }, [
        btn("Wstecz", "chevron-left", back, { disabled: at === 0 && !open }),
        el("p", { class: "tl-count num", text: (at + 1) + " / " + deck.slides.length }),
        btn(hiding ? "Odsłoń odpowiedź" : "Dalej", hiding ? "eye" : "arrow-right", advance, { class: "btn btn-primary", disabled: last && !hiding }),
        el("p", { class: "tl-keys", text: "Spacja: odsłoń i dalej · ← wstecz · F pełny ekran" })
      ])
    ]));
    focusStage();
  }

  function go(i) {
    if (i < 0 || i >= deck.slides.length) return;
    ELM.exercises.stopSpeaking();
    at = i;
    open = false;
    paint();
  }

  function reveal() {
    open = true;
    paint();
    const a = document.querySelector(".tl-answer, .tl-options .is-correct");
    if (a) a.scrollIntoView({ block: "nearest" });
  }

  function advance() { if (deck.slides[at].answer && !open) reveal(); else go(at + 1); }
  function back() { if (open) { open = false; paint(); } else go(at - 1); }
  function zoom(by) { scale = Math.max(0, Math.min(SCALES.length - 1, scale + by)); paint(); }

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () { /* przeglądarka odmówiła: lekcja działa dalej w oknie */ });
  }

  function leave() {
    ELM.exercises.stopSpeaking();
    if (document.fullscreenElement) document.exitFullscreen();
    deck = null;
    location.hash = EXIT;
  }

  document.addEventListener("fullscreenchange", function () {
    const b = document.querySelector(".tl [data-fs]");
    if (b) b.textContent = document.fullscreenElement ? "Zamknij pełny ekran" : "Pełny ekran";
  });

  // Faza przechwytywania: skróty aplikacji (wyszukiwarka, następny temat) nie działają podczas lekcji
  document.addEventListener("keydown", function (e) {
    if (!onLesson() || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    const press = (e.key === " " || e.key === "Enter") && t && t.closest && t.closest("button, a, summary"); // działa przycisk pod fokusem
    const act = press ? null : {
      " ": advance, Enter: advance, PageDown: advance, ArrowRight: function () { go(at + 1); },
      ArrowLeft: back, PageUp: back, Home: function () { go(0); }, "+": function () { zoom(1); }, "=": function () { zoom(1); }, "-": function () { zoom(-1); },
      f: fullscreen, F: fullscreen, Escape: leave
    }[e.key];
    e.stopPropagation();
    if (!act) return;
    e.preventDefault();
    if (!e.repeat) act();
  }, true);

  ELM.trybLekcji = { render: render };
})(window.ELM);
