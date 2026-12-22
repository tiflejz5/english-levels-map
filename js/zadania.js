/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * zadania.js — zadanie od nauczyciela po stronie ucznia (#/zadanie/<kod>), lista zadań (#/zadanie), karta na „Dziś”,
 * pasek pod lekcją i oddawanie wyniku kodem. Format kodów, walidacja i liczenie: js/zadania-logic.js.
 *
 * Postęp: z profilem w elm_assignments_v1 (ELM.profileData), bez profilu tylko w pamięci strony (guest); po utworzeniu
 * profilu przechodzi do niego. Podgląd nauczyciela (preview) niczego nie zapisuje.
 *
 * Tytuł, termin i pseudonim pochodzą z linku albo wklejki: trafiają do DOM wyłącznie jako tekst (ELM.utils.el).
 * Wspólne z js/nauczyciel.js i js/tryb-lekcji.js: catalog(), content(), copy(), dateText().
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const U = ELM.utils;
  const el = U.el;
  const HASH = "#/zadanie";
  const DECK_ROUND = 20; // kart w jednej próbie talii

  function Z() { return ELM.zadaniaLogic; }
  function pd() { return ELM.profileData; }
  function plural(n, one, few, many) { return ELM.c1.plural(n, one, few, many); }
  function hasProfile() { return !!ELM.app.getActiveProfile(); }

  // =====================================================================
  // TREŚCI: katalog i zadania kroku
  // =====================================================================

  let catalogPromise = null;
  let byKey = null; // klucz kroku → pozycja katalogu

  /** Katalog wszystkiego, co można zadać. Promise<[pozycja]>; odrzucony, gdy nie udało się wczytać indeksu ćwiczeń. */
  function catalog() {
    if (!catalogPromise) {
      catalogPromise = ELM.pliki.need(["profil", "zadania"]).then(function () { return ELM.loadModule("cwiczenia/cwiczenia-indeks.js"); }).then(function () {
        const list = Z().buildCatalog({ pages: ELM.NIEZBEDNIK.index, sets: ELM.CWICZENIA.sets, exams: ELM.EXAM_REGISTRY, c1: ELM.C1.manifest, trail: ELM.SZLAK, decks: ELM.FISZKI_INDEX.decks });
        byKey = {};
        list.forEach(function (x) { byKey[x.key] = x; });
        return list;
      });
      catalogPromise.catch(function () { catalogPromise = null; });
    }
    return catalogPromise;
  }

  /** Pozycja katalogu albo null (treści nie ma w tej wersji aplikacji). Po catalog(). */
  function entry(key) { return (byKey && Object.prototype.hasOwnProperty.call(byKey, key) && byKey[key]) || null; }
  function titleOf(key) { const e = entry(key); return e ? e.title : "Element niedostępny"; }
  function missingOf(a) { return a.steps.filter(function (k) { return !entry(k); }); }

  /** Zadania kroku w formacie silnika: Promise<{ items, passage, script }>; lekcja: { blocks }. Odrzucony, gdy treści nie da się wczytać. */
  function content(e) {
    const need = ELM.pliki.need;
    if (e.kind === "l") {
      return need("tresc-" + e.level.toLowerCase()).then(function () {
        const text = ELM.NIEZBEDNIK.pages[e.file];
        if (!text) throw new Error("Brak treści lekcji " + e.id);
        return { items: [], blocks: ELM.markdown.parse(text).blocks };
      });
    }
    if (e.kind === "s") {
      return ELM.exercises.loadSets([e.id]).then(function (sets) {
        if (!sets.length) throw new Error("Brak zestawu " + e.id);
        return { items: sets[0].items, passage: sets[0].passage || null, script: sets[0].script || null };
      });
    }
    if (e.kind === "u") {
      const c1 = e.exam === "certyfikat-c1";
      return need(c1 ? "tresc-c1-certyfikat" : "egzamin:" + e.exam).then(function () {
        const src = c1 ? ELM.C1.exercises : ELM.EXAMS[e.exam].exercises;
        if (!src || !src[e.id]) throw new Error("Brak zestawu " + e.id);
        return Z().uoeItems(src[e.id], e.level);
      });
    }
    if (e.kind === "q") {
      return ELM.loadModule("szlak/quizy-" + e.level.toLowerCase() + ".js").then(function () {
        const quiz = ELM.SZLAK_QUIZY[e.id];
        if (!quiz) throw new Error("Brak quizu " + e.id);
        return { items: quiz.items.map(function (it) { return Object.assign({ topic: quiz.topic, level: quiz.level, setId: quiz.id, tags: ["szlak"] }, it); }) };
      });
    }
    const deck = ELM.FISZKI_INDEX.decks.find(function (d) { return d.id === e.id; });
    return ELM.loadScript(deck.file).then(function () { return { items: Z().deckItems(ELM.FISZKI_DECKS[e.id]) }; });
  }

  // =====================================================================
  // WSPÓLNE DROBIAZGI
  // =====================================================================

  function dateText(day) { return day ? Number(day.slice(8, 10)) + "." + day.slice(5, 7) + "." + day.slice(0, 4) : ""; }

  function dueText(day) {
    const left = Math.round((Date.parse(day) - Date.parse(ELM.learn.today())) / 86400000);
    const when = left === 0 ? "dziś" : left === 1 ? "jutro" : left > 1 ? "za " + left + " dni" : left === -1 ? "minął wczoraj" : "minął " + (-left) + " dni temu";
    return { text: "Termin: " + dateText(day) + " (" + when + ")", late: left < 0 };
  }

  /** Kopiuje tekst; done(true | false). Bez dostępu do schowka próbuje starszego sposobu (np. strona otwarta z pliku). */
  function copy(text, done) {
    function old() {
      const t = el("textarea", { value: text, readonly: true, "aria-hidden": "true", style: "position:fixed;top:0;left:0;opacity:0" });
      (document.querySelector("dialog[open]") || document.body).appendChild(t);
      t.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      t.remove();
      done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, old);
    else old();
  }

  /** Karta z komunikatem błędu (zły kod, brak plików). */
  function problem(view, title, message, retry) {
    view.replaceChildren(
      ELM.ui.pageHead({ title: title }),
      el("section", { class: "card zd-problem", role: "alert" }, [
        el("p", { text: message }),
        el("div", { class: "tool-actions" }, [
          retry ? el("button", { type: "button", class: "btn btn-primary", onclick: retry }, "Spróbuj ponownie") : null,
          el("a", { class: "btn btn-secondary", href: hasProfile() ? "#/dzis" : "#/" }, hasProfile() ? "Przejdź do Dziś" : "Strona główna")
        ])
      ])
    );
  }

  // =====================================================================
  // POSTĘP (profil albo pamięć strony)
  // =====================================================================

  const guest = {};       // bez profilu: kod → { day, nick, sentAt, steps }
  let previewCode = null; // nauczyciel ogląda własne zadanie
  let active = null;      // zadanie, z którego otwarto lekcję: { code, assignment }

  function isPreview(code) { return previewCode === code; }

  function progressOf(code) {
    const mem = hasProfile() && !isPreview(code) ? pd().assignments()[code] : guest[code];
    return mem || { addedAt: null, day: null, nick: "", sentAt: null, steps: {} };
  }

  function saveProgress(code, rec) {
    if (hasProfile() && !isPreview(code)) pd().saveAssignment(code, rec);
    else guest[code] = rec;
  }

  /** Otwarcie zadania z profilem: trafia na listę i na „Dziś”; postęp zrobiony wcześniej bez profilu przechodzi do profilu. */
  function adopt(code) {
    if (!hasProfile() || isPreview(code)) return;
    const saved = pd().assignments()[code];
    const mem = guest[code];
    if (saved && !mem) return;
    const rec = saved || { steps: {} };
    if (mem) {
      Object.keys(mem.steps).forEach(function (k) { if (!rec.steps[k]) rec.steps[k] = mem.steps[k]; });
      rec.day = mem.day || rec.day;
      rec.nick = rec.nick || mem.nick;
      delete guest[code];
    }
    pd().saveAssignment(code, rec);
  }

  function setStep(code, key, step) {
    const rec = progressOf(code);
    const steps = Object.assign({}, rec.steps);
    if (step) steps[key] = step; else delete steps[key];
    saveProgress(code, Object.assign({}, rec, { steps: steps, day: ELM.learn.today() }));
  }

  // =====================================================================
  // WIDOK
  // =====================================================================

  function render(route) {
    const view = document.getElementById("view");
    const file = HASH + "/" + route.code;
    const keep = view.dataset.file === file ? U.getScroll() : 0;
    view.className = "view tool-view zd-view";
    view.dataset.file = file;
    view.replaceChildren(el("p", { class: "tool-note", role: "status", text: "Wczytuję zadanie…" }));
    document.title = "Zadanie · English Levels Map";
    const hash = location.hash;
    let a = null;
    if (route.kind === "assignment") {
      try { a = Z().decodeAssignment(Z().findAssignmentCode(route.code)); } catch (e) {
        problem(view, "Nie można otworzyć zadania", e.message + " Poproś nauczyciela o link jeszcze raz i skopiuj go w całości.");
        return;
      }
    }
    catalog().then(function () {
      if (location.hash !== hash || !view.isConnected) return;
      if (a) { adopt(a.code); renderAssignment(view, a); } else renderList(view);
      U.setScroll(keep);
    }, function (err) {
      console.warn(err.message);
      if (location.hash === hash) problem(view, "Nie udało się wczytać zadania", "Sprawdź połączenie z internetem.", function () { render(route); });
    });
  }

  function redraw() {
    const r = ELM.trasy.zadanie(location.hash);
    if (r) render(r);
  }

  function stepState(e, step, threshold) {
    if (!step) return "Do zrobienia";
    if (step.read) return "Przeczytane";
    const low = Z().stepStatus(step, threshold) === "low";
    return "Najlepszy wynik " + step.best + "%" + (low ? ", próg " + threshold + "%" : "") + " · " + step.attempts + " " + plural(step.attempts, "próba", "próby", "prób");
  }

  function stepRow(a, key, i, rec) {
    const e = entry(key);
    if (!e) {
      return el("li", { class: "zd-step is-missing" }, [
        el("span", { class: "zd-step-no", "aria-hidden": "true" }, ELM.icon("info", { size: 18 })),
        el("div", { class: "zd-step-body" }, [
          el("p", { class: "zd-step-title", text: "Ten element nie istnieje w tej wersji aplikacji" }),
          el("p", { class: "tool-note", text: "Nie liczy się do postępu. Odśwież stronę, a jeśli to nie pomoże, daj znać nauczycielowi." })
        ])
      ]);
    }
    const step = rec.steps[key];
    const status = Z().stepStatus(step, a.threshold);
    const meta = [Z().KINDS[e.kind], e.level, e.kind === "d" ? Math.min(DECK_ROUND, e.count) + " z " + e.count + " kart na próbę" : e.count ? e.count + " " + plural(e.count, "pytanie", "pytania", "pytań") : null].filter(Boolean).join(" · ");
    const open = e.kind === "l"
      ? el("a", { class: "btn " + (step ? "btn-secondary" : "btn-primary"), href: e.href, "aria-label": "Otwórz lekcję: " + e.title, onclick: function () { active = a; } }, "Otwórz")
      : el("button", { type: "button", class: "btn " + (status === "done" ? "btn-secondary" : "btn-primary"), "aria-label": (step ? "Powtórz: " : "Zacznij: ") + e.title, onclick: function (ev) { start(a, e, ev.currentTarget); } }, step ? "Powtórz" : "Zacznij");
    return el("li", { class: "zd-step is-" + status, "data-step": key }, [
      el("span", { class: "zd-step-no num", "aria-hidden": "true" }, status === "done" ? ELM.icon("check", { size: 18 }) : String(i + 1)),
      el("div", { class: "zd-step-body" }, [
        el("p", { class: "zd-step-title", text: e.title }),
        el("p", { class: "zd-step-meta", text: meta }),
        el("p", { class: "zd-step-state", text: stepState(e, step, a.threshold) })
      ]),
      el("div", { class: "zd-step-actions" }, [
        open,
        e.kind === "l" ? el("button", { type: "button", class: "btn btn-link btn-small", "aria-pressed": step ? "true" : "false", "aria-label": (step ? "Cofnij przeczytanie: " : "Oznacz jako przeczytane: ") + e.title,
          onclick: function () { setStep(a.code, key, step ? null : { read: true }); if (!step && !isPreview(a.code)) ELM.markActivity(); redraw(); } }, step ? "Cofnij" : "Przeczytane") : null
      ])
    ]);
  }

  function renderAssignment(view, a) {
    const rec = progressOf(a.code);
    const missing = missingOf(a);
    const sum = Z().summary(a, rec.steps, missing);
    const due = a.due ? dueText(a.due) : null;
    const pct = sum.total ? Math.round(100 * sum.done / sum.total) : 0;
    const preview = isPreview(a.code);
    document.title = a.title + " · Zadanie · English Levels Map";
    view.replaceChildren();
    U.appendChildren(view, [
      preview ? el("p", { class: "tool-note zd-preview", role: "note" }, ["Podgląd nauczyciela: tak widzi zadanie uczeń. Postęp i wyniki nie zapisują się w profilu. ", el("a", { href: "#/nauczyciel" }, "Wróć do tworzenia")])
        : guestNote(a.code),
      el("header", { class: "tool-head zd-head" }, [
        el("p", { class: "tool-eyebrow", text: "Zadanie od nauczyciela" }),
        el("h1", { class: "tool-title", text: a.title }),
        el("p", { class: "zd-terms" }, [
          due ? el("span", { class: due.late ? "zd-due is-late" : "zd-due" }, ELM.ui.withIcon("calendar-days", due.text)) : null,
          a.threshold ? el("span", null, ELM.ui.withIcon("target", "Próg zaliczenia: " + a.threshold + "%")) : null
        ])
      ]),
      el("section", { class: "card zd-card", "aria-label": "Kroki zadania" }, [
        el("div", { class: "zd-progress" }, [
          el("p", { class: "zd-progress-text" }, [el("strong", { class: "num", text: sum.done + " z " + sum.total }), " " + "zrobione"]),
          el("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct), "aria-label": "Postęp zadania" },
            el("div", { class: "progress-fill", style: "transform:scaleX(" + pct / 100 + ")" }))
        ]),
        el("ol", { class: "zd-steps" }, a.steps.map(function (k, i) { return stepRow(a, k, i, rec); }))
      ]),
      handIn(a, rec, sum),
      hasProfile() && !preview ? el("p", { class: "zd-foot" }, [
        el("a", { class: "btn btn-link", href: HASH }, "Wszystkie zadania"),
        el("button", { type: "button", class: "btn btn-link", onclick: function () { remove(a); } }, "Usuń zadanie")
      ]) : null
    ]);
  }

  function guestNote(code) {
    if (hasProfile()) return null;
    return el("p", { class: "tool-note guest-note", role: "note" }, [
      "Pracujesz bez profilu, więc postęp zniknie po zamknięciu albo odświeżeniu strony. ",
      el("button", { type: "button", class: "btn btn-link btn-small", onclick: function () {
        ELM.app.withProfile("Postęp w zadaniu zapisuje się w profilu, a zadanie pojawi się na „Dziś”.", function () { adopt(code); ELM.app.renderAll(); });
      } }, "Zapisz w profilu")
    ]);
  }

  function remove(a) {
    ELM.dialogs.confirm({
      title: "Usunąć zadanie?", message: "Zadanie „" + a.title + "” i postęp w nim znikną z tego profilu. Możesz otworzyć je ponownie z linku, ale od zera.",
      confirmLabel: "Usuń zadanie", danger: true
    }).then(function (ok) { if (ok) { pd().removeAssignment(a.code); location.hash = HASH; } });
  }

  // =====================================================================
  // ROZWIĄZYWANIE (silnik zadań)
  // =====================================================================

  const seenCards = {}; // kod:krok → numery kart z poprzednich prób (talia dłuższa niż jedna próba)

  function start(a, e, btn) {
    if (btn) btn.disabled = true;
    content(e).then(function (c) {
      let picks = c.items.map(function (_, i) { return i; });
      if (e.kind === "d") {
        const id = a.code + ":" + e.key;
        const seen = seenCards[id] && seenCards[id].size < c.items.length ? seenCards[id] : new Set();
        picks = Z().pickCards(c.items.length, DECK_ROUND, seen, Math.random);
        picks.forEach(function (i) { seen.add(i); });
        seenCards[id] = seen;
      }
      const own = e.kind === "d" || e.kind === "u"; // zadania utworzone w locie: bez dziennika błędów i statystyk ćwiczeń
      const preview = isPreview(a.code);
      ELM.exercises.startCustom({
        title: e.title, items: picks.map(function (i) { return c.items[i]; }), passage: c.passage, script: c.script, mode: "learn", isMix: false, autostart: true,
        back: { href: HASH + "/" + a.code, label: "Wróć do zadania" },
        hooks: {
          noJournal: own || preview, noLog: own || preview, noActivity: preview,
          finish: function (run, s) {
            const answers = [];
            run.items.forEach(function (p, n) { if (p.res && !p.res.skipped) answers.push({ i: picks[n], ok: !!p.res.correct }); });
            const pct = s.total ? 100 * s.score / s.total : 0;
            setStep(a.code, e.key, Z().addAttempt(progressOf(a.code).steps[e.key], pct, answers));
            if (hasProfile() && !preview) {
              if (e.kind === "s") pd().saveSetScore(e.id, s.score, s.total);
              if (e.kind === "q") ELM.szlakStore.recordQuiz(e.stop, s.score);
            }
            return { percent: Math.round(pct) };
          },
          renderDone: function (view, run, api) { renderResult(view, run, api, a, e); }
        }
      });
    }, function (err) {
      console.warn(err.message);
      if (btn) btn.disabled = false;
      ELM.ui.toast({ text: "Nie udało się wczytać tego elementu. Sprawdź połączenie i spróbuj ponownie.", icon: "triangle-alert" });
    });
  }

  function renderResult(view, run, api, a, e) {
    const wrong = run.items.filter(api.isWrong);
    const low = a.threshold && run.final.percent < a.threshold;
    const back = HASH + "/" + a.code;
    document.title = "Wynik: " + e.title + " · English Levels Map";
    U.appendChildren(view, [
      el("header", { class: "tool-head" }, [
        ELM.ui.breadcrumbs([{ label: a.title, href: back }, { label: e.title }]),
        el("h1", { class: "tool-title", text: "Wynik: " + e.title })
      ]),
      el("section", { class: "card ex-result", "aria-live": "polite" }, [
        el("p", { class: "ex-result-score" }, [el("strong", { class: "num", text: run.score + "/" + run.total + " pkt" }), el("span", { class: "ex-result-pct num", text: run.final.percent + "%" })]),
        el("p", { class: "ex-result-comment", text: low ? "Do progu " + a.threshold + "% jeszcze trochę brakuje. Przejrzyj błędy i spróbuj ponownie, liczy się najlepszy wynik." : "Krok zaliczony. Liczy się najlepszy wynik, więc możesz go jeszcze poprawić." }),
        el("div", { class: "tool-actions" }, [
          el("a", { class: "btn " + (low ? "btn-secondary" : "btn-primary"), href: back }, "Wróć do zadania"),
          el("button", { type: "button", class: "btn " + (low ? "btn-primary" : "btn-secondary"), onclick: function (ev) { start(a, e, ev.currentTarget); } }, ELM.ui.withIcon("rotate-ccw", "Spróbuj jeszcze raz"))
        ])
      ]),
      wrong.length ? el("section", { class: "card ex-review" }, [
        el("h2", { class: "section-title", text: "Do poprawki (" + wrong.length + ")" }),
        el("ol", { class: "ex-wrong" }, wrong.map(function (p) {
          return el("li", null, [
            el("p", { class: "ex-wrong-q", text: api.itemSummary(p.item) }),
            el("p", { class: "journal-row is-wrong" }, [el("span", { class: "review-label", text: "Twoja odpowiedź: " }), el("span", { text: api.userAnswer(p) || "(brak)" })]),
            el("p", { class: "journal-row is-right" }, [el("span", { class: "review-label", text: "Poprawnie: " }), el("strong", { text: api.modelAnswer(p.item) })]),
            p.item.explanation ? el("p", { class: "ex-wrong-expl", text: p.item.explanation }) : null
          ]);
        }))
      ]) : null
    ]);
  }

  // =====================================================================
  // ODDAWANIE
  // =====================================================================

  /** Najtrudniejsze pytania całego zadania z treścią: Promise<[tekst]>. */
  function hardLines(a, steps, max) {
    const all = [];
    a.steps.forEach(function (k) { if (entry(k)) Z().hardest(steps[k]).forEach(function (h) { all.push({ key: k, i: h.i, n: h.n }); }); });
    all.sort(function (x, y) { return y.n - x.n; });
    return Promise.all(all.slice(0, max).map(function (h) {
      return questionText(h.key, h.i).then(function (t) { return t + " (" + h.n + " " + plural(h.n, "błąd", "błędy", "błędów") + ")"; });
    }));
  }

  /** Treść pytania nr i (od 0) w kroku; zawsze spełniony. */
  function questionText(key, i) {
    const e = entry(key);
    const plain = titleOf(key) + ", pytanie " + (i + 1);
    if (!e || e.kind === "l") return Promise.resolve(plain);
    return content(e).then(function (c) {
      if (!c.items[i]) return plain;
      const s = ELM.exercises.itemSummary(c.items[i]).replace(/\s+/g, " ");
      return c.items[i].type === "dictation" ? "Dyktando: " + c.items[i].text : s.length > 140 ? s.slice(0, 139) + "…" : s;
    }, function () { return plain; });
  }

  function handIn(a, rec, sum) {
    const started = Object.keys(rec.steps).length > 0;
    const input = el("input", { class: "field", id: "zd-nick", type: "text", maxlength: String(Z().LIMITS.nick), value: rec.nick || "", autocomplete: "off", "aria-describedby": "zd-nick-hint" });
    const status = el("p", { class: "tool-note", role: "status", "aria-live": "polite" });
    const out = el("textarea", { class: "field zd-code", rows: "6", readonly: true, "aria-label": "Wynik do wysłania nauczycielowi", hidden: true });
    if (rec.sentAt) status.textContent = "Ostatnio skopiowano wynik " + dateText(rec.sentAt) + ". Po kolejnych próbach skopiuj go jeszcze raz.";
    return el("section", { class: "card zd-hand", "aria-labelledby": "zd-hand-title" }, [
      el("h2", { class: "section-title", id: "zd-hand-title", text: "Oddaj zadanie" }),
      el("p", { class: "tool-note", text: started ? "Skopiuj wynik i wyślij go nauczycielowi tak, jak zwykle piszecie do siebie. Możesz oddać też niedokończone zadanie." : "Zrób co najmniej jeden krok, a tutaj skopiujesz wynik dla nauczyciela." }),
      el("form", { class: "zd-hand-form", onsubmit: function (e) {
        e.preventDefault();
        const nick = Z().cleanText(input.value, Z().LIMITS.nick);
        if (!nick) { input.setAttribute("aria-invalid", "true"); status.textContent = "Wpisz pseudonim, po którym nauczyciel Cię rozpozna."; input.focus(); return; }
        input.removeAttribute("aria-invalid");
        hardLines(a, rec.steps, 3).then(function (hard) {
          const now = progressOf(a.code);
          const code = Z().encodeResult({ assignment: a, nick: nick, day: now.day || ELM.learn.today(), steps: now.steps });
          const text = [
            "Wynik zadania: " + a.title,
            "Pseudonim: " + nick,
            "Zrobione: " + sum.done + " z " + sum.total + (sum.average === null ? "" : ", średni wynik " + sum.average + "%, prób: " + sum.attempts)
          ].concat(hard.length ? ["Najtrudniejsze:"].concat(hard.map(function (h) { return "- " + h; })) : [], ["Kod wyniku (nie zmieniaj go):", code]).join("\n");
          saveProgress(a.code, Object.assign({}, now, { nick: nick, sentAt: ELM.learn.today() }));
          out.value = text;
          out.hidden = false;
          copy(text, function (ok) {
            status.textContent = ok ? "Skopiowano. Wklej wynik w wiadomości do nauczyciela." : "Przeglądarka nie pozwoliła skopiować. Zaznacz tekst poniżej i skopiuj go ręcznie.";
            if (!ok) { out.focus(); out.select(); }
          });
        });
      } }, [
        el("div", { class: "form-field is-grow" }, [
          el("label", { class: "field-label", for: "zd-nick", text: "Pseudonim" }), input,
          el("p", { class: "field-hint", id: "zd-nick-hint", text: "Ustalcie go z nauczycielem. Nie wpisuj imienia i nazwiska." })
        ]),
        el("button", { type: "submit", class: "btn btn-primary", disabled: !started }, ELM.ui.withIcon("copy", "Skopiuj wynik dla nauczyciela"))
      ]),
      status, out,
      el("p", { class: "tool-note", text: "Aplikacja nie ma serwera, więc wynik da się podrobić. Służy do ćwiczenia, a nie do wystawiania ocen." })
    ]);
  }

  // =====================================================================
  // LISTA ZADAŃ I „DZIŚ”
  // =====================================================================

  /** Zapisane zadania profilu: [{ a, rec, sum }], najbliższy termin najpierw. Po catalog(). */
  function saved() {
    const items = pd().assignments();
    const out = [];
    Object.keys(items).forEach(function (code) {
      let a;
      try { a = Z().decodeAssignment(code); } catch (e) { return; }
      out.push({ a: a, rec: items[code], sum: Z().summary(a, items[code].steps, missingOf(a)) });
    });
    return out.sort(function (x, y) { return (x.a.due || "9999").localeCompare(y.a.due || "9999"); });
  }

  function listRow(x) {
    const due = x.a.due ? dueText(x.a.due) : null;
    const done = x.sum.total > 0 && x.sum.done === x.sum.total;
    const state = done ? (x.rec.sentAt ? "Gotowe, wynik skopiowany " + dateText(x.rec.sentAt) : "Gotowe, oddaj wynik") : x.sum.done + " z " + x.sum.total + " zrobione";
    return el("li", null, el("a", { class: "zd-link", href: HASH + "/" + x.a.code }, [
      el("span", { class: "zd-link-title", text: x.a.title }),
      el("span", { class: "zd-link-meta" }, [state, due ? el("span", { class: due.late && !done ? "zd-due is-late" : "zd-due", text: " · " + due.text }) : null]),
      ELM.icon("chevron-right", { size: 18 })
    ]));
  }

  function renderList(view) {
    const list = hasProfile() ? saved() : [];
    view.replaceChildren();
    const input = el("input", { class: "field", id: "zd-open", type: "text", autocomplete: "off", maxlength: "4000" });
    const status = el("p", { class: "tool-note", role: "status" });
    U.appendChildren(view, [
      ELM.ui.pageHead({ title: "Zadania od nauczyciela", lead: "Zadanie pojawia się tutaj po otwarciu linku albo kodu QR od nauczyciela." }),
      el("section", { class: "card zd-card", "aria-label": "Twoje zadania" }, list.length
        ? el("ul", { class: "zd-list" }, list.map(listRow))
        : el("p", { class: "zd-empty", text: hasProfile() ? "Nie masz jeszcze żadnego zadania." : "Bez profilu zadania nie są zapamiętywane. Otwórz link od nauczyciela, żeby zacząć." })),
      el("section", { class: "card zd-hand" }, el("form", { class: "zd-hand-form", onsubmit: function (e) {
        e.preventDefault();
        try { location.hash = HASH + "/" + Z().decodeAssignment(Z().findAssignmentCode(input.value)).code; } catch (err) { status.textContent = err.message; input.focus(); }
      } }, [
        el("div", { class: "form-field is-grow" }, [el("label", { class: "field-label", for: "zd-open", text: "Masz link do zadania? Wklej go tutaj" }), input]),
        el("button", { type: "submit", class: "btn btn-secondary" }, "Otwórz")
      ]), status)
    ]);
  }

  /** Kafelek na „Dziś”: zadania niedokończone albo nieoddane; 14 dni po terminie znikają (zostają na liście #/zadanie). */
  function todayCard() {
    const card = el("section", { class: "card bento-tile zd-today", "aria-labelledby": "zd-today-title", hidden: true });
    catalog().then(function () {
      const limit = ELM.learn.addDays(ELM.learn.today(), -14);
      const list = saved().filter(function (x) { return (!x.rec.sentAt || x.sum.done < x.sum.total) && (!x.a.due || x.a.due >= limit); });
      if (!list.length) { card.remove(); return; }
      card.replaceChildren(
        el("h2", { class: "section-title", id: "zd-today-title", text: plural(list.length, "Zadanie od nauczyciela", "Zadania od nauczyciela", "Zadania od nauczyciela") }),
        el("ul", { class: "zd-list" }, list.slice(0, 3).map(listRow))
      );
      if (list.length > 3) card.appendChild(el("a", { class: "btn btn-link", href: HASH }, "Wszystkie zadania (" + list.length + ")"));
      card.hidden = false;
    }, function (e) { console.warn(e.message); card.remove(); });
    return card;
  }

  /** Pasek pod lekcją otwartą z zadania (js/niezbednik.js) albo null. */
  function pageBar(pageId) {
    const key = Z() && Z().stepKey("l", pageId);
    if (!active || active.steps.indexOf(key) === -1) return null;
    const a = active;
    const back = HASH + "/" + a.code;
    const read = !!progressOf(a.code).steps[key];
    return el("aside", { class: "card sz-bar zd-bar", "aria-label": "Zadanie od nauczyciela" }, [
      el("p", { class: "sz-bar-text" }, el("span", null, ["Zadanie: ", el("strong", { text: a.title }), read ? " · przeczytane" : ""])),
      el("div", { class: "sz-bar-actions" }, [
        read ? null : el("button", { type: "button", class: "btn btn-primary btn-small", onclick: function () { setStep(a.code, key, { read: true }); if (!isPreview(a.code)) ELM.markActivity(); location.hash = back; } }, ELM.ui.withIcon("check", "Przeczytane, wróć do zadania")),
        el("a", { class: "btn btn-secondary btn-small", href: back }, "Wróć do zadania")
      ])
    ]);
  }

  ELM.zadania = {
    HASH: HASH, render: render, todayCard: todayCard, pageBar: pageBar,
    catalog: catalog, entry: entry, titleOf: titleOf, content: content, questionText: questionText,
    copy: copy, dateText: dateText, problem: problem,
    preview: function (code) { previewCode = code; delete guest[code]; }
  };
})(window.ELM);
