/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * nauczyciel.js — strona nauczyciela: tworzenie zadania (#/nauczyciel) i zbieranie wyników (#/nauczyciel/wyniki).
 * Bez serwera i kont: zadanie jest w całości w linku, a wyniki są w kodach wklejonych przez nauczyciela.
 * Szkic i wklejone wyniki żyją tylko w pamięci strony (dane uczniów nie są nigdzie zapisywane).
 *
 * Kody są niezaufane: odczyt i limity w js/zadania-logic.js, do DOM tylko jako tekst, CSV z ochroną przed formułami.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const U = ELM.utils;
  const el = U.el;
  const HASH = "#/nauczyciel";
  const PAGE = 30; // tyle wyników wyszukiwania naraz
  const KIND_FILTERS = [["", "Wszystko"], ["l", "Lekcje"], ["s", "Zestawy"], ["u", "Use of English"], ["q", "Quizy"], ["d", "Talie"]];

  function Z() { return ELM.zadaniaLogic; }
  function A() { return ELM.zadania; }
  function plural(n, one, few, many) { return ELM.c1.plural(n, one, few, many); }

  const draft = { title: "", due: "", threshold: "", steps: [] };
  const filter = { q: "", kind: "", level: "", shown: PAGE };
  let pasted = "";

  // =====================================================================
  // RAMA STRONY
  // =====================================================================

  function render(route) {
    const view = document.getElementById("view");
    const file = HASH + "/" + route.kind;
    const keep = view.dataset.file === file ? U.getScroll() : 0;
    const hash = location.hash;
    view.className = "view tool-view zd-view zd-teacher";
    view.dataset.file = file;
    view.replaceChildren(el("p", { class: "tool-note", role: "status", text: "Wczytuję listę materiałów…" }));
    document.title = (route.kind === "results" ? "Wyniki klasy" : "Nowe zadanie") + " · Dla nauczyciela · English Levels Map";
    A().catalog().then(function (list) {
      if (location.hash !== hash) return;
      view.replaceChildren(
        ELM.ui.pageHead({ title: "Dla nauczyciela", lead: "Złóż zadanie z materiałów aplikacji, wyślij link, a potem zbierz kody wyników. Bez kont i logowania." }),
        el("nav", { class: "segmented zd-tabs", "aria-label": "Strony nauczyciela" }, [["create", HASH, "Nowe zadanie"], ["results", HASH + "/wyniki", "Wyniki klasy"]].map(function (t) {
          return el("a", { class: "segmented-btn" + (t[0] === route.kind ? " is-active" : ""), href: t[1], "aria-current": t[0] === route.kind ? "page" : null, text: t[2] });
        }))
      );
      if (route.kind === "results") renderResults(view); else renderCreate(view, list);
      U.setScroll(keep);
    }, function (err) {
      console.warn(err.message);
      if (location.hash === hash) A().problem(view, "Nie udało się wczytać materiałów", "Sprawdź połączenie z internetem.", function () { render(route); });
    });
  }

  // =====================================================================
  // TWORZENIE
  // =====================================================================

  function renderCreate(view, list) {
    const fold = ELM.searchLogic.fold;
    const index = list.map(function (e) { return { e: e, text: fold([e.title, e.level, e.sub, Z().KINDS[e.kind]].join(" ")) }; });
    const found = el("div", { class: "zd-found" });
    const chosen = el("div", { class: "zd-chosen" });
    const share = el("div", { class: "zd-share" });
    const say = el("p", { class: "visually-hidden", role: "status", "aria-live": "polite" });

    const search = el("input", { class: "field", id: "zd-q", type: "search", value: filter.q, maxlength: "80", autocomplete: "off", placeholder: "np. present perfect, matura, jedzenie",
      oninput: function () { filter.q = search.value; filter.shown = PAGE; paintFound(); } });

    function chips(name, label, options) {
      return el("div", { class: "chip-filter", role: "group", "aria-label": label }, options.map(function (o) {
        return el("button", { type: "button", class: "chip-btn" + (filter[name] === o[0] ? " is-active" : ""), "aria-pressed": filter[name] === o[0] ? "true" : "false",
          onclick: function (ev) {
            filter[name] = o[0];
            filter.shown = PAGE;
            Array.prototype.forEach.call(ev.currentTarget.parentNode.children, function (b) { const on = b === ev.currentTarget; b.classList.toggle("is-active", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
            paintFound();
          } }, o[1]);
      }));
    }

    function paintFound() {
      const words = fold(filter.q).split(/\s+/).filter(Boolean);
      const hits = index.filter(function (x) {
        return (!filter.kind || x.e.kind === filter.kind) && (!filter.level || levels(x.e.level).indexOf(filter.level) !== -1) && words.every(function (w) { return x.text.indexOf(w) !== -1; });
      });
      const rows = hits.slice(0, filter.shown).map(function (x) {
        const on = draft.steps.indexOf(x.e.key) !== -1;
        return el("li", null, el("button", { type: "button", class: "zd-pick" + (on ? " is-on" : ""), "aria-pressed": on ? "true" : "false", "data-key": x.e.key, onclick: function () { toggle(x.e); } }, [
          el("span", { class: "zd-pick-mark", "aria-hidden": "true" }, ELM.icon(on ? "check" : "plus", { size: 18 })),
          el("span", { class: "zd-pick-text" }, [
            el("span", { class: "zd-pick-title", text: x.e.title }),
            el("span", { class: "zd-pick-meta", text: [Z().KINDS[x.e.kind], x.e.level, x.e.sub].filter(function (t, i, all) { return t && all.indexOf(t) === i; }).join(" · ") })
          ])
        ]));
      });
      found.replaceChildren(
        el("p", { class: "tool-note", role: "status", text: hits.length ? "Znaleziono: " + hits.length : "Nic nie pasuje. Zmień hasło albo filtry." }),
        el("ul", { class: "zd-picks" }, rows)
      );
      if (hits.length > filter.shown) found.appendChild(el("button", { type: "button", class: "btn btn-secondary", onclick: function () { filter.shown += PAGE; paintFound(); } }, "Pokaż więcej"));
    }

    function refocus(root, selector) { const n = root.querySelector(selector); if (n) n.focus(); }

    function toggle(e) {
      const at = draft.steps.indexOf(e.key);
      if (at !== -1) draft.steps.splice(at, 1);
      else if (draft.steps.length >= Z().LIMITS.steps) { ELM.ui.toast({ text: "Zadanie może mieć najwyżej " + Z().LIMITS.steps + " elementów.", icon: "info" }); return; } else draft.steps.push(e.key);
      say.textContent = (at !== -1 ? "Usunięto: " : "Dodano: ") + e.title + ". W zadaniu: " + draft.steps.length;
      paintFound();
      changed();
      refocus(found, '[data-key="' + e.key + '"]');
    }

    function move(i, by) {
      const k = draft.steps.splice(i, 1)[0];
      draft.steps.splice(i + by, 0, k);
      changed();
      const sel = '[data-row="' + k + '"] ';
      refocus(chosen, sel + (by < 0 ? ".zd-up:not(:disabled)" : ".zd-down:not(:disabled)"));
      if (!chosen.contains(document.activeElement)) refocus(chosen, sel + "button:not(:disabled)");
    }

    function changed() {
      const n = draft.steps.length;
      chosen.replaceChildren(
        el("h2", { class: "section-title", text: "W zadaniu" + (n ? " (" + n + ")" : "") }),
        n ? el("ol", { class: "zd-rows" }, draft.steps.map(function (k, i) {
          const e = A().entry(k), name = A().titleOf(k);
          return el("li", { "data-row": k }, [
            el("span", { class: "zd-row-text" }, [el("span", { class: "zd-pick-title", text: name }), el("span", { class: "zd-pick-meta", text: e ? [Z().KINDS[e.kind], e.level].join(" · ") : "Brak w tej wersji aplikacji" })]),
            el("span", { class: "zd-row-btns" }, [
              el("button", { type: "button", class: "icon-btn zd-up", "aria-label": "Wyżej: " + name, disabled: i === 0, onclick: function () { move(i, -1); } }, ELM.icon("chevron-down", { size: 18, class: "zd-flip" })),
              el("button", { type: "button", class: "icon-btn zd-down", "aria-label": "Niżej: " + name, disabled: i === n - 1, onclick: function () { move(i, 1); } }, ELM.icon("chevron-down", { size: 18 })),
              el("button", { type: "button", class: "icon-btn", "aria-label": "Usuń z zadania: " + name, onclick: function () { draft.steps.splice(i, 1); paintFound(); changed(); } }, ELM.icon("x", { size: 18 }))
            ])
          ]);
        })) : el("p", { class: "zd-empty", text: "Wybierz materiały z listy. Uczeń zobaczy je w tej kolejności." })
      );
      paintShare();
    }

    function paintShare() {
      let code;
      try { code = Z().encodeAssignment({ title: draft.title, due: draft.due || null, threshold: draft.threshold === "" ? 0 : Number(draft.threshold), steps: draft.steps }); } catch (e) {
        share.replaceChildren(el("h2", { class: "section-title", text: "Link dla uczniów" }), el("p", { class: "zd-empty", text: e.kind === "input" ? e.message : "Nie udało się utworzyć linku." }));
        return;
      }
      const link = baseUrl() + "#/zadanie/" + code;
      const status = el("p", { class: "tool-note", role: "status" });
      const field = el("input", { class: "field zd-link-field", type: "text", readonly: true, value: link, "aria-label": "Link do zadania", onfocus: function () { field.select(); } });
      share.replaceChildren(
        el("h2", { class: "section-title", text: "Link dla uczniów" }),
        el("div", { class: "zd-share-grid" }, [
          el("button", { type: "button", class: "zd-qr", "aria-label": "Powiększ kod QR", onclick: function () { bigQr(link); } }, qr(link)),
          el("div", { class: "zd-share-main" }, [
            field,
            el("div", { class: "tool-actions" }, [
              el("button", { type: "button", class: "btn btn-primary", onclick: function () { A().copy(link, function (ok) { status.textContent = ok ? "Skopiowano link." : "Zaznacz link i skopiuj go ręcznie."; if (!ok) field.focus(); }); } }, ELM.ui.withIcon("copy", "Skopiuj link")),
              el("a", { class: "btn btn-secondary", href: "#/lekcja/" + code }, ELM.ui.withIcon("play", "Tryb lekcji")),
              el("a", { class: "btn btn-secondary", href: "#/zadanie/" + code, onclick: function () { A().preview(code); } }, ELM.ui.withIcon("eye", "Zobacz jako uczeń"))
            ]),
            status,
            isLocal() ? el("p", { class: "tool-note", text: "Aplikacja działa teraz na tym komputerze, więc link otworzy się tylko na nim. Dla uczniów utwórz zadanie na opublikowanej stronie." }) : null,
            el("p", { class: "tool-note", text: "Całe zadanie jest w linku. Zmiana czegokolwiek tworzy nowy link, a wyniki ze starego trafią do osobnej tabeli." })
          ])
        ])
      );
    }

    const titleInput = el("input", { class: "field", id: "zd-title", type: "text", maxlength: String(Z().LIMITS.title), value: draft.title, autocomplete: "off", "aria-describedby": "zd-title-hint", oninput: function () { draft.title = titleInput.value; paintShare(); } });
    const dueInput = el("input", { class: "field", id: "zd-due", type: "date", min: ELM.learn.today(), value: draft.due, onchange: function () { draft.due = dueInput.value; paintShare(); } });
    const thInput = el("input", { class: "field", id: "zd-th", type: "number", min: "0", max: "100", step: "5", inputmode: "numeric", value: draft.threshold, oninput: function () { draft.threshold = thInput.value.trim(); paintShare(); } });

    const importInput = el("input", { class: "field", id: "zd-import", type: "text", maxlength: "4000", autocomplete: "off" });
    const importStatus = el("p", { class: "tool-note", role: "status" });

    U.appendChildren(view, [
      el("section", { class: "card zd-card", "aria-label": "Opis zadania" }, [
        el("div", { class: "form-field" }, [el("label", { class: "field-label", for: "zd-title", text: "Tytuł zadania" }), titleInput, el("p", { class: "field-hint", id: "zd-title-hint", text: "Tytuł jest częścią linku. Nie wpisuj w nim danych uczniów." })]),
        el("div", { class: "form-row" }, [
          el("div", { class: "form-field" }, [el("label", { class: "field-label", for: "zd-due", text: "Termin (opcjonalnie)" }), dueInput]),
          el("div", { class: "form-field" }, [el("label", { class: "field-label", for: "zd-th", text: "Próg zaliczenia w % (opcjonalnie)" }), thInput])
        ])
      ]),
      el("div", { class: "zd-build" }, [
        el("section", { class: "card zd-card", "aria-label": "Materiały" }, [
          el("div", { class: "form-field" }, [el("label", { class: "field-label", for: "zd-q", text: "Szukaj materiałów" }), search]),
          chips("kind", "Rodzaj", KIND_FILTERS),
          chips("level", "Poziom", [["", "Każdy poziom"]].concat(ELM.LEVEL_IDS.map(function (l) { return [l, l]; }))),
          found
        ]),
        el("section", { class: "card zd-card zd-chosen-card", "aria-label": "Wybrane materiały" }, chosen)
      ]),
      el("section", { class: "card zd-card", "aria-label": "Link" }, share),
      el("details", { class: "card zd-card" }, [
        el("summary", { text: "Zmień zadanie, które już masz" }),
        el("form", { class: "zd-hand-form", onsubmit: function (e) {
          e.preventDefault();
          try {
            const a = Z().decodeAssignment(Z().findAssignmentCode(importInput.value));
            Object.assign(draft, { title: a.title, due: a.due || "", threshold: a.threshold ? String(a.threshold) : "", steps: a.steps.slice() });
            render({ kind: "create" });
          } catch (err) { importStatus.textContent = err.message; importInput.focus(); }
        } }, [
          el("div", { class: "form-field is-grow" }, [el("label", { class: "field-label", for: "zd-import", text: "Link do zadania" }), importInput]),
          el("button", { type: "submit", class: "btn btn-secondary" }, "Wczytaj")
        ]),
        importStatus
      ]),
      say
    ]);
    paintFound();
    changed();
  }

  /** „B1–C1” → ["B1", "B2", "C1"]. */
  function levels(text) {
    const ids = ELM.LEVEL_IDS, p = String(text).split("–");
    const from = ids.indexOf(p[0]), to = ids.indexOf(p[1] || p[0]);
    return from === -1 || to === -1 ? [] : ids.slice(from, to + 1);
  }

  function isLocal() { return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname); }

  /** Adres aplikacji bez #. Strona otwarta z pliku: adres opublikowanej wersji (og:url z index.html). */
  function baseUrl() {
    if (/^https?:$/.test(location.protocol)) return location.origin + location.pathname.replace(/index\.html$/, "");
    const og = document.querySelector('meta[property="og:url"]');
    return og ? og.getAttribute("content") : location.href.split("#")[0];
  }

  /** Kod QR jako <svg> (assets/vendor/qrcode.js liczy tylko układ pól). Zawsze ciemny na białym: tak czytają go telefony. */
  function qr(text) {
    const q = window.qrcode(0, "M");
    q.addData(text, "Byte");
    q.make();
    const n = q.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += "M" + (c + 4) + " " + (r + 4) + "h1v1h-1z";
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    const attrs = { viewBox: "0 0 " + (n + 8) + " " + (n + 8), role: "img", "aria-label": "Kod QR z linkiem do zadania", "shape-rendering": "crispEdges", class: "zd-qr-img" };
    Object.keys(attrs).forEach(function (k) { svg.setAttribute(k, attrs[k]); });
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
    return svg;
  }

  function bigQr(link) {
    ELM.dialogs.open({ title: Z().cleanText(draft.title, Z().LIMITS.title), className: "zd-qr-dialog", body: qr(link), actions: [{ label: "Zamknij", variant: "btn-primary", autofocus: true }] });
  }

  // =====================================================================
  // WYNIKI
  // =====================================================================

  function renderResults(view) {
    const out = el("div", { class: "zd-results" });
    const area = el("textarea", { class: "field zd-paste", id: "zd-paste", rows: "7", maxlength: String(Z().LIMITS.paste), spellcheck: "false", value: pasted, "aria-describedby": "zd-paste-hint" });
    function show() {
      pasted = area.value;
      paintResults(out, Z().parsePaste(pasted));
    }
    U.appendChildren(view, [
      el("section", { class: "card zd-card", "aria-label": "Kody uczniów" }, [
        el("form", { onsubmit: function (e) { e.preventDefault(); show(); } }, [
          el("label", { class: "field-label", for: "zd-paste", text: "Wklej wiadomości od uczniów" }),
          area,
          el("p", { class: "field-hint", id: "zd-paste-hint", text: "Możesz wkleić wiele wiadomości naraz, razem z całym tekstem. Aplikacja sama znajdzie kody." }),
          el("div", { class: "tool-actions zd-paste-actions" }, [
            el("button", { type: "submit", class: "btn btn-primary" }, "Pokaż wyniki"),
            el("button", { type: "button", class: "btn btn-link", onclick: function () { area.value = pasted = ""; out.replaceChildren(); area.focus(); } }, "Wyczyść")
          ])
        ]),
        el("p", { class: "zd-warning", role: "note" }, [ELM.icon("triangle-alert", { size: 18 }), el("span", null, [
          el("strong", { text: "Nie wystawiaj ocen na podstawie tych wyników. " }),
          "Aplikacja nie ma serwera, więc uczeń może podrobić kod albo podać cudzy. Wyniki pokazują, nad czym klasa powinna popracować."
        ])]),
        el("p", { class: "tool-note", text: "Wyniki są tylko na tej stronie i znikną po jej zamknięciu. Pobierz CSV, jeśli chcesz je zachować." })
      ]),
      out
    ]);
    if (pasted) show();
  }

  function paintResults(out, res) {
    const notes = [];
    if (!res.results.length && !res.errors.length) {
      notes.push(!pasted.trim() ? "Najpierw wklej wiadomości z kodami." : res.links ? "To są linki do zadań, a nie wyniki. Uczeń kopiuje wynik na dole strony zadania." : "Nie ma tu żadnego kodu wyniku. Kod zaczyna się od W1.");
    }
    if (res.duplicates) notes.push("Pominięto powtórzone kody: " + res.duplicates + ".");
    if (res.tooMany) notes.push("To za dużo naraz. Pokazuję najwyżej " + Z().LIMITS.codes + " kodów, resztę wklej osobno.");
    const groups = Z().groupResults(res.results);
    out.replaceChildren();
    U.appendChildren(out, [
      el("div", { role: "status" }, [
        res.results.length ? el("p", { class: "zd-count", text: "Odczytano " + res.results.length + " " + plural(res.results.length, "wynik", "wyniki", "wyników") + (groups.length > 1 ? " z " + groups.length + " zadań" : "") + "." }) : null,
        notes.map(function (n) { return el("p", { class: "tool-note", text: n }); })
      ]),
      res.errors.length ? el("section", { class: "card zd-card zd-problem" }, [
        el("h2", { class: "section-title", text: "Nieodczytane kody (" + res.errors.length + ")" }),
        el("ul", null, res.errors.slice(0, 20).map(function (e) { return el("li", null, [el("code", { text: e.code }), " " + e.message]); })),
        el("p", { class: "tool-note", text: "Poproś uczniów o skopiowanie wyniku jeszcze raz." })
      ]) : null,
      groups.map(groupSection)
    ]);
  }

  function percentCell(step, threshold) {
    if (!step) return el("td", { class: "zd-cell is-none" }, [el("span", { "aria-hidden": "true", text: "–" }), el("span", { class: "visually-hidden", text: "nie zrobione" })]);
    if (step.read) return el("td", { class: "zd-cell is-done" }, ELM.icon("check", { size: 16, label: "przeczytane" }));
    const low = Z().stepStatus(step, threshold) === "low";
    return el("td", { class: "zd-cell num" + (low ? " is-low" : "") }, [step.best + "%", low ? el("span", { class: "visually-hidden", text: " (poniżej progu)" }) : null]);
  }

  function groupSection(g) {
    const a = g.assignment;
    const missing = a.steps.filter(function (k) { return !A().entry(k); });
    const nicks = {};
    g.results.forEach(function (r) { const n = ELM.searchLogic.fold(r.nick); nicks[n] = (nicks[n] || 0) + 1; });
    const rows = g.results.slice().sort(function (x, y) { return x.nick.localeCompare(y.nick, "pl"); });
    const topics = Z().topicErrors(g, function (k) { const e = A().entry(k); return e ? e.topic : "Element niedostępny"; });
    const hardBox = el("ol", { class: "zd-hard" }, el("li", { class: "tool-note", text: "Wczytuję pytania…" }));
    const hard = Z().classHardest(g, 10);
    Promise.all(hard.map(function (h) { return A().questionText(h.key, h.i); })).then(function (texts) {
      hardBox.replaceChildren.apply(hardBox, hard.map(function (h, i) {
        return el("li", null, [el("span", { class: "zd-hard-q", text: texts[i] }), el("span", { class: "zd-pick-meta", text: A().titleOf(h.key) + " · " + h.students + " " + plural(h.students, "osoba", "osoby", "osób") + ", " + h.wrong + " " + plural(h.wrong, "błąd", "błędy", "błędów") })]);
      }));
    });
    const head = function (label) { return el("th", { scope: "col", text: label }); };
    return el("section", { class: "card zd-card zd-group" }, [
      el("div", { class: "zd-group-head" }, [
        el("div", null, [
          el("h2", { class: "section-title", text: a.title }),
          el("p", { class: "tool-note", text: [g.results.length + " " + plural(g.results.length, "wynik", "wyniki", "wyników"), a.due ? "termin " + A().dateText(a.due) : null, a.threshold ? "próg " + a.threshold + "%" : null].filter(Boolean).join(" · ") })
        ]),
        el("button", { type: "button", class: "btn btn-secondary", onclick: function (e) { downloadCsv(Object.assign({}, g, { results: rows }), e.currentTarget); } }, ELM.ui.withIcon("download", "Pobierz CSV"))
      ]),
      el("div", { class: "md-table-wrap zd-table-wrap", tabindex: "0", role: "region", "aria-label": "Tabela klasy: " + a.title }, el("table", { class: "zd-table" }, [
        el("thead", null, el("tr", null, [head("Pseudonim"), head("Zrobione"), head("Średni wynik"), head("Próby"), head("Ostatnia praca")].concat(a.steps.map(function (k, i) {
          return el("th", { scope: "col", title: A().titleOf(k), "aria-label": (i + 1) + ". " + A().titleOf(k), text: String(i + 1) });
        })))),
        el("tbody", null, rows.map(function (r) {
          const s = Z().summary(a, r.steps, missing);
          return el("tr", null, [
            el("th", { scope: "row" }, [r.nick, nicks[ELM.searchLogic.fold(r.nick)] > 1 ? el("span", { class: "zd-dup", text: "powtórzony pseudonim" }) : null]),
            el("td", { class: "num", text: s.done + " z " + s.total }),
            el("td", { class: "num", text: s.average === null ? "–" : s.average + "%" }),
            el("td", { class: "num", text: String(s.attempts) }),
            el("td", null, [r.day ? A().dateText(r.day) : "–", Z().isLate(r) ? el("span", { class: "zd-dup", text: "po terminie" }) : null])
          ].concat(a.steps.map(function (k) { return percentCell(r.steps[k], a.threshold); })));
        }))
      ])),
      el("ol", { class: "zd-legend" }, a.steps.map(function (k) { return el("li", { text: A().titleOf(k) }); })),
      el("div", { class: "zd-insights" }, [
        el("div", null, [
          el("h3", { text: "Tematy z największą liczbą błędów" }),
          topics.length ? el("ol", { class: "zd-hard" }, topics.slice(0, 10).map(function (t) {
            return el("li", null, [el("span", { class: "zd-hard-q", text: t.topic }), el("span", { class: "zd-pick-meta", text: t.wrong + " " + plural(t.wrong, "błąd", "błędy", "błędów") + " na " + t.answered + " " + plural(t.answered, "odpowiedź", "odpowiedzi", "odpowiedzi") + " (" + t.percent + "%) · " + t.students + " " + plural(t.students, "osoba", "osoby", "osób") })]);
          })) : el("p", { class: "tool-note", text: "Nikt nie popełnił błędu." })
        ]),
        el("div", null, [
          el("h3", { text: "Najtrudniejsze pytania" }),
          hard.length ? hardBox : el("p", { class: "tool-note", text: "Brak pytań z błędami." })
        ])
      ])
    ]);
  }

  function downloadCsv(g, btn) {
    btn.disabled = true;
    const texts = {};
    const jobs = [];
    const top = function (r) { return Z().classHardest({ assignment: g.assignment, results: [r] }, 3); };
    g.results.forEach(function (r) { top(r).forEach(function (h) {
      const id = h.key + ":" + h.i;
      if (texts[id] === undefined) { texts[id] = ""; jobs.push(A().questionText(h.key, h.i).then(function (t) { texts[id] = t; })); }
    }); });
    Promise.all(jobs).then(function () {
      const csv = Z().resultsCsv(g, A().titleOf, function (r) { return top(r).map(function (h) { return texts[h.key + ":" + h.i]; }).join(" | "); });
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const name = ELM.searchLogic.fold(g.assignment.title).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "zadanie";
      const link = el("a", { href: url, download: "wyniki-" + name + ".csv" });
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      btn.disabled = false;
    });
  }

  ELM.nauczyciel = { HASH: HASH, render: render };
})(window.ELM);
