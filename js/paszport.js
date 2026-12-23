/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * paszport.js — Paszport wędrowca (spec v11 17, sekcje 3, 4, 6 i 8). Dane i zapis: js/motywacja.js. Style: css/paszport.css.
 *
 *   #/paszport                 stemple: strona na krainę, egzaminy, „Odśwież stempel”
 *   #/paszport/pocztowki       pocztówki tygodni i przebytych krain, zapis PNG (js/nagrody.js)
 *   #/paszport/kapsula/<a1>    kapsuła czasu krainy: pisanie, czekanie, dwa teksty obok siebie
 *
 * Teksty ucznia trafiają na stronę wyłącznie jako tekst (textContent).
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const U = ELM.utils;
  const el = U.el;

  function M() { return ELM.motywacja; }
  function P() { return ELM.paszportLogic; }
  function S() { return ELM.paszportStore; }
  function pd() { return ELM.profileData; }
  function today() { return ELM.learn.today(); }
  function plural(n, one, few, many) { return M().plural(n, one, few, many); }
  function capsuleHref(level) { return M().HASH + "/kapsula/" + level.toLowerCase(); }

  function start(title) {
    const view = document.getElementById("view");
    view.className = "view tool-view ps-view";
    view.dataset.file = M().HASH;
    view.replaceChildren();
    document.title = title + " · English Levels Map";
    return view;
  }

  function head(tab) {
    const n = Object.keys(S().paszport.data().stamps).length, days = pd().activityDays().length;
    const link = function (id, text, href) { return el("a", { class: "pw-tab" + (id === tab ? " is-active" : ""), href: href, "aria-current": id === tab ? "page" : null }, text); };
    return el("header", { class: "ps-head" }, [
      el("h1", { class: "ps-title", text: "Paszport wędrowca" }),
      el("p", { class: "ps-lead num", text: n + " " + plural(n, "stempel", "stemple", "stempli") + " · " + days + " " + plural(days, "dzień", "dni", "dni") + " na szlaku" }),
      el("nav", { class: "pw-tabs", "aria-label": "Paszport" }, [link("stamps", "Stemple", M().HASH), link("postcards", "Pocztówki", M().HASH + "/pocztowki")])
    ]);
  }

  // =====================================================================
  // STEMPLE
  // =====================================================================

  /** state: "on" | "fade" | "empty"; art: grafika stempla. Stan jest też w tekście. */
  function stampItem(state, art, name, note, cls) {
    return el("li", { class: "ps-stamp is-" + state + (cls ? " " + cls : "") }, [
      art,
      el("span", { class: "ps-name", text: name }),
      note ? el("span", { class: "ps-note", text: note }) : null,
      state === "empty" ? el("span", { class: "visually-hidden", text: "jeszcze bez stempla" }) : null
    ]);
  }

  /** Kapsułę pisze się na starcie krainy, więc w dalszych krainach jeszcze o niej nie ma mowy. */
  function capsuleLine(level) {
    const cur = ELM.szlak.current(), state = M().stanKapsuly(level);
    if (state === "none" && (!cur || cur.level !== level)) return null;
    const text = { none: "Napisz 3 zdania do kapsuły czasu", closed: "Kapsuła czasu czeka na koniec krainy", ready: "Otwórz kapsułę czasu", open: "Kapsuła czasu" }[state];
    return text ? el("p", { class: "ps-line" }, el("a", { href: capsuleHref(level) }, text)) : null;
  }

  function landPage(tr, level, units, fading) {
    const stamps = S().paszport.data().stamps, land = ELM.ui.LANDS[level].name;
    const skipped = P().pominieta(tr, level), landStamp = stamps["kraina-" + level.toLowerCase()];
    const mine = units.filter(function (u) { return u.level === level; });
    const items = mine.map(function (u) {
      const s = stamps[u.id];
      if (!s) return skipped ? null : stampItem("empty", ELM.sceny.stempel(level), u.title);
      const fade = fading.indexOf(u.id) !== -1;
      return stampItem(fade ? "fade" : "on", ELM.sceny.stempel(level), u.title, fade ? "blaknie" : null);
    });
    if (landStamp || !skipped) items.push(stampItem(landStamp ? "on" : "empty", ELM.sceny.stempel(level), landStamp ? land + " za Tobą" : "Test końcowy " + level, null, "is-land"));
    const shown = items.filter(Boolean), first = mine.find(function (u) { return u.id === fading[0]; }) || mine.find(function (u) { return fading.indexOf(u.id) !== -1; });
    return el("section", { class: "ps-land lvl-" + level, "aria-labelledby": "ps-" + level }, [
      el("h2", { class: "ps-land-title", id: "ps-" + level }, [land + " ", el("small", { text: level })]),
      shown.length ? el("ul", { class: "ps-stamps" }, shown) : null,
      skipped && !landStamp ? el("div", { class: "ps-call" }, [
        el("p", { text: "Tę krainę znasz już ze startu." }),
        el("a", { class: "btn btn-secondary", href: ELM.levelFinal.testHash(level) }, "Zdobądź stempel testem końcowym")
      ]) : null,
      first ? el("div", { class: "ps-call" }, [
        el("p", { text: "„" + first.title + "” blaknie. 2 minuty powtórki i wraca kolor." }),
        el("button", { type: "button", class: "btn btn-primary", onclick: function () { M().odswiezStempel(first.id); } }, "Odśwież stempel")
      ]) : null,
      skipped ? null : capsuleLine(level)
    ]);
  }

  /** Egzaminy, które uczeń zaczął: kółko z kodem. */
  function examPage() {
    const stamps = S().paszport.data().stamps;
    const list = M().egzaminy().filter(function (e) { return e.sets || stamps["egzamin-" + e.id]; });
    if (!list.length) return null;
    return el("section", { class: "ps-land is-exams", "aria-labelledby": "ps-egzaminy" }, [
      el("h2", { class: "ps-land-title", id: "ps-egzaminy", text: "Egzaminy" }),
      el("ul", { class: "ps-stamps" }, list.map(function (e) {
        const on = !!stamps["egzamin-" + e.id];
        return stampItem(on ? "on" : "empty", el("span", { class: "ps-exam-mark", "aria-hidden": "true" }, e.code), e.label, on ? null : e.sets + " z " + e.total + " zestawów");
      }))
    ]);
  }

  function renderStamps(tr) {
    const units = P().units(tr), fading = M().blaknace(tr).map(function (u) { return u.id; });
    const view = start("Paszport");
    view.append.apply(view, [
      head("stamps"),
      el("div", { class: "ps-lands" }, P().LEVELS.map(function (l) { return landPage(tr, l, units, fading); }).concat(examPage() || []))
    ]);
  }

  // =====================================================================
  // POCZTÓWKI
  // =====================================================================

  function weekCard(c) {
    const groups = c.stops.map(function (id) { return "tresc-" + id.slice(0, 2); }).filter(function (g, i, all) { return all.indexOf(g) === i; });
    return { level: c.level, title: P().KINDS[c.kind].name + " za mną", date: c.at, file: "pocztowka-" + c.at + ".png", groups: groups,
      lines: function () { return ELM.nagrodyLogic.zdaniaPrzystankow(ELM.SZLAK, c.stops, ELM.NIEZBEDNIK.pages, 3); } };
  }

  /** Pocztówki krain, w których zaliczone są wszystkie przystanki; dzień ostatniego przystanku. */
  function landCards(tr) {
    const stamps = S().paszport.data().stamps;
    return P().LEVELS.filter(function (l) { const p = ELM.szlakLogic.levelProgress(tr, l); return p.total && p.done === p.total; }).map(function (l) {
      const at = P().units(tr).filter(function (u) { return u.level === l && stamps[u.id]; }).reduce(function (m, u) { return stamps[u.id].at > m ? stamps[u.id].at : m; }, "");
      return ELM.nagrody.pocztowkaKrainy(l, at || today());
    });
  }

  function postcard(c, name) {
    const lines = el("ul", { class: "pc-lines", lang: "en" });
    ELM.pliki.need(c.groups).then(function () { c.lines().forEach(function (s) { lines.appendChild(el("li", { text: s })); }); }, function (e) { console.warn(e.message); });
    const status = el("p", { class: "pc-status", role: "status" });
    const save = el("button", { type: "button", class: "btn btn-secondary", onclick: function () {
      save.disabled = true;
      status.textContent = "";
      ELM.nagrody.pocztowka(c, name()).then(function () { status.textContent = "Pocztówka zapisana."; }, function (e) {
        console.warn(e);
        status.textContent = "Nie udało się zapisać pocztówki. Spróbuj jeszcze raz.";
      }).then(function () { save.disabled = false; });
    } }, ELM.ui.withIcon("download", "Pobierz pocztówkę"));
    return el("li", { class: "pc lvl-" + c.level }, el("article", null, [
      el("div", { class: "pc-scene" }, ELM.sceny.scena(c.level, { lazy: true })),
      el("div", { class: "pc-body" }, [
        el("h2", { class: "pc-title", text: c.title }),
        el("p", { class: "pc-date", text: ELM.nagrody.dateText(c.date) }),
        lines, save, status
      ])
    ]));
  }

  function renderPostcards(tr) {
    const cards = S().wyprawa.data().cards.map(weekCard).concat(landCards(tr)).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    const profile = ELM.app.getActiveProfile(), sign = el("input", { type: "checkbox" });
    const name = function () { return sign.checked ? profile.name : ""; };
    const view = start("Pocztówki");
    view.append.apply(view, [head("postcards")].concat(cards.length ? [
      el("label", { class: "ps-sign" }, [sign, el("span", { text: "Podpisz pocztówki moim imieniem" })]),
      el("ul", { class: "pc-list" }, cards.map(function (c) { return postcard(c, name); }))
    ] : el("div", { class: "ps-empty" }, [
      el("p", { text: "Pierwszą pocztówkę dostaniesz za ukończoną wyprawę tygodnia albo przebytą krainę." }),
      el("a", { class: "btn btn-primary", href: "#/dzis" }, "Zobacz plan na dziś")
    ])));
  }

  // =====================================================================
  // KAPSUŁA CZASU
  // =====================================================================

  /** Szkic w sesji przeglądarki: przypadkowe wyjście ze strony nie kasuje tekstu. */
  function draftKey(level, part) { return "elm_kapsula." + ELM.app.getActiveProfile().id + "." + level + "." + part; }
  function draft(key, text) {
    try {
      if (text === undefined) return sessionStorage.getItem(key) || "";
      if (text) sessionStorage.setItem(key, text); else sessionStorage.removeItem(key);
    } catch (e) { /* bez szkicu */ }
    return "";
  }

  function form(level, part, label, buttonText, extra) {
    const MAX = P().TEXT_MAX, key = draftKey(level, part);
    const count = el("span", { class: "kc-count num" });
    const area = el("textarea", { class: "field kc-area", id: "kc-text", rows: "9", maxlength: String(MAX), lang: "en", "aria-describedby": "kc-error" });
    const error = el("p", { class: "kc-error", id: "kc-error", role: "alert" });
    const paint = function () { count.textContent = area.value.length + " z " + MAX + " znaków"; };
    area.value = draft(key);
    area.addEventListener("input", function () { paint(); draft(key, area.value); error.textContent = ""; });
    paint();
    return el("form", { class: "kc-form", onsubmit: function (e) {
      e.preventDefault();
      if (!area.value.trim()) { error.textContent = "Napisz choć jedno zdanie."; area.focus(); return; }
      if (!M().zapiszKapsule(level, part, area.value)) { error.textContent = "Nie udało się zapisać. Skopiuj tekst i spróbuj jeszcze raz."; return; }
      draft(key, "");
      ELM.markActivity(); // pisanie po angielsku to też nauka
      render({ kind: "capsule", level: level });
      if (ELM.app.refreshLearning) ELM.app.refreshLearning();
      const h = document.querySelector(".ps-title");
      if (h) h.focus({ preventScroll: true });
    } }, [
      el("label", { for: "kc-text", text: label }),
      area,
      el("div", { class: "kc-under" }, [count, el("span", { text: "Tekst zostaje na tym urządzeniu, bez ocen." })]),
      error,
      el("div", { class: "tool-actions" }, [el("button", { type: "submit", class: "btn btn-primary" }, buttonText), extra])
    ]);
  }

  function textBox(title, x) {
    return el("section", { class: "kc-text" }, [
      el("h2", { text: title }),
      el("p", { class: "kc-date", text: x ? ELM.nagrody.dateText(x.at) : "" }),
      x ? el("div", { class: "kc-body", lang: "en", text: x.text }) : null
    ]);
  }

  function renderCapsule(level) {
    const t = P().TOPICS[level], state = M().stanKapsuly(level), x = S().kapsula.data().lands[level] || {};
    if (state === "skipped" && pd().passedLevels()[level]) { location.replace(M().HASH); return; } // kraina przebyta bez kapsuły
    const view = start("Kapsuła czasu"), skip = function (href) { return function () { M().pominKapsule(level); if (href) location.hash = href; else render({ kind: "capsule", level: level }); }; };
    view.classList.add("lvl-" + level);
    let body;
    if (state === "none" || state === "skipped") body = [
      el("p", { class: "ps-lead", text: t.ask + " Po angielsku, tak jak dziś umiesz. Otworzysz kapsułę " + t.end + "." }),
      form(level, "start", "Twój tekst", "Zamknij kapsułę", state === "none" ? el("button", { type: "button", class: "btn btn-link", onclick: skip("#/dzis") }, "Pomiń") : null)
    ];
    else if (state === "closed") body = [
      el("p", { class: "ps-lead", text: "Kapsuła zamknięta: " + ELM.nagrody.dateText(x.start.at) + ". Otworzy ją test końcowy " + level + " " + t.end + "." }),
      el("div", { class: "tool-actions" }, el("a", { class: "btn btn-primary", href: "#/dzis" }, "Wróć na Dziś"))
    ];
    else if (state === "ready") body = [
      el("p", { class: "ps-lead", text: "Najpierw napisz na ten sam temat jeszcze raz. Potem zobaczysz oba teksty obok siebie." }),
      form(level, "end", t.ask, "Otwórz kapsułę", el("button", { type: "button", class: "btn btn-link", onclick: skip(null) }, "Otwórz bez pisania"))
    ];
    else body = [
      el("div", { class: "kc-pair" + (x.end ? "" : " is-single") }, [textBox("Na początku krainy", x.start), x.end ? textBox("Na końcu", x.end) : null]),
      el("div", { class: "tool-actions" }, el("a", { class: "btn btn-primary", href: M().HASH }, "Wróć do paszportu"))
    ];
    view.append.apply(view, [
      el("p", { class: "tool-eyebrow" }, el("a", { href: M().HASH }, "Paszport")),
      el("h1", { class: "ps-title", tabindex: "-1", text: "Kapsuła czasu: " + t.title })
    ].concat(body));
  }

  // =====================================================================

  function render(route) {
    const r = M().sync(), rec = S().paszport.data();
    const keep = document.getElementById("view").dataset.file === M().HASH ? U.getScroll() : 0;
    if (rec.news) { rec.news = 0; S().paszport.save(); } // uczeń właśnie je widzi
    if (route.kind === "capsule") { renderCapsule(route.level); U.setScroll(0); return; }
    if (route.kind === "postcards") renderPostcards(r.tr); else renderStamps(r.tr);
    U.setScroll(keep);
  }

  ELM.paszport = { render: render };
})(window.ELM);
