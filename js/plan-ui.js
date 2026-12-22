/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * plan-ui.js — ekrany planów. Gdy plany są wyłączone (dziś zawsze, poza ?plany=demo na localhost),
 * każda funkcja kończy się od razu i aplikacja działa dokładnie tak jak bez tego pliku.
 *
 *   #/plany            porównanie planów i pytania
 *   #/plany/moj-plan   „Mój plan”: stan, termin, rezygnacja (w demo także panel do prób)
 *
 *   ELM.planUI.gate()             jedno wywołanie w js/render.js: rysuje strony planów albo kartę
 *                                 „To część planu Plus”; true = widok narysowany
 *   ELM.planUI.menuItem(parts, close)  pozycja „Mój plan” w menu profilu (js/profiles.js)
 *   ELM.planUI.trimStats(grid)    skrócone statystyki w planie free (js/stats-page.js)
 *
 * Zasady: dane ucznia nigdy nie są blokowane, rozpoczęta sesja nie jest przerywana, bez odliczania i presji,
 * rezygnacja tak samo widoczna jak zakup. Wygląd: css/plan.css (dołączany tylko przy włączonych planach).
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const P = ELM.plan;
  const store = ELM.planStore;
  const el = ELM.utils.el;
  const HASH = "#/plany";
  const MY_HASH = "#/plany/moj-plan";
  const PRICE_TBD = "Cena do ustalenia";

  const sessions = {}; // { "<profil>|<adres>": true }: sesje otwarte, gdy były dostępne (do zamknięcia karty)

  if (store.enabled) {
    const own = document.querySelector('script[src*="js/plan-ui.js"]');
    const v = own && /\?v=\d+/.exec(own.getAttribute("src"));
    document.head.appendChild(el("link", { rel: "stylesheet", href: "css/plan.css" + (v ? v[0] : "") }));
  }

  function on() { return store.enabled; }
  function planName(id) { return P.PLANS[id].name; }
  function icon(name, size) { return ELM.icon(name, { size: size || 18 }); }
  function plural(n, one, few, many) {
    if (n === 1) return one;
    const d = n % 10, t = n % 100;
    return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
  }
  function fmtDate(ms) { return new Date(ms).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" }); }
  function currentHash() { return (location.hash || "").replace(/\/+$/, ""); }

  // =====================================================================
  // CO UCZEŃ JUŻ ZACZĄŁ (limit w planie free dotyczy tylko nowych rzeczy)
  // =====================================================================

  function examOf(id) { return ELM.EXAM_REGISTRY.exams.find(function (e) { return e.id === id; }) || null; }

  /** Id zestawów albo zadań trenera danego egzaminu, które uczeń już zaczął. */
  function startedItems(target) {
    const e = examOf(target.exam);
    if (!e) return [];
    const pd = ELM.profileData;
    if (target.feature === "examSets") {
      return (e.setIds || []).filter(function (id) { return !!pd.setScore(id) || (e.existing && ELM.c1.store.bestScore(id) !== null); });
    }
    const drafts = e.existing ? ELM.c1.store.data().drafts : pd.examData(e.id).drafts;
    const out = Object.keys(drafts).filter(function (id) { return String(drafts[id] || "").trim(); });
    if (pd.speakingSessions(e.id).length) out.push("speaking");
    return out;
  }

  function check(target) {
    const started = target.exam ? startedItems(target) : [];
    const profile = ELM.app.getActiveProfile();
    const key = (profile ? profile.id : "") + "|" + currentHash();
    const mine = started.indexOf(target.item) !== -1;
    const res = store.can(target.feature, { used: started.length - (mine ? 1 : 0), mine: mine, inSession: sessions[key] === true });
    if (res.allowed) sessions[key] = true;
    return { res: res, started: started };
  }

  // =====================================================================
  // KARTA „TO CZĘŚĆ PLANU PLUS”
  // =====================================================================

  /** Zestaw silnika zadań (#/cwiczenia/zestaw/…) czy zestaw w formacie C1 (w zakładce egzaminu)? */
  function inEngine(examId, id) {
    const e = examOf(examId), d = examData(e);
    return !e.existing && !(d && d.exercises && d.exercises[id]);
  }

  function itemHref(target, id) {
    const base = "#" + examOf(target.exam).route;
    if (target.feature === "examSets") return (inEngine(target.exam, id) ? "#/cwiczenia/zestaw/" : base + "/cwiczenia/") + id;
    if (id !== "speaking") return base + "/trening-pisanie/" + id;
    return base + (examOf(target.exam).existing ? "/trening-speaking" : "/trening-mowienie");
  }

  function examData(e) { return e.existing ? ELM.C1 : ELM.EXAMS && ELM.EXAMS[e.id]; }

  /** [nazwa, liczba] części egzaminu z manifestu. */
  function examContents(target, d) {
    if (target.feature === "examSets") {
      const out = [];
      d.manifest.sections.forEach(function (s) {
        (s.exerciseGroups || []).forEach(function (g) { if (g.sets.length) out.push(g.label + ": " + g.sets.length + " " + plural(g.sets.length, "zestaw", "zestawy", "zestawów")); });
      });
      return out;
    }
    const tr = d.trainers || {}, w = tr["trening-pisanie"];
    return [
      w ? "Trener pisania: " + w.tasks.length + " " + plural(w.tasks.length, "zadanie", "zadania", "zadań") + ", licznik słów i samoocena" : null,
      tr["trening-mowienie"] || tr["trening-speaking"] ? "Trener mówienia: karty, pomiar czasu i nagrywanie do odsłuchania" : null
    ].filter(Boolean);
  }

  function insideList(target) {
    if (target.feature === "finalTests") {
      return Promise.resolve([
        "Testy końcowe wszystkich poziomów, od A1 do C2",
        "20 pytań z całego poziomu, losowanych przy każdym podejściu",
        "Wynik z podziałem na kategorie i wskazanie tematów do powtórki"
      ]);
    }
    const e = examOf(target.exam);
    const loaded = examData(e) ? Promise.resolve(examData(e)) : ELM.exams.load(e);
    return loaded.then(function (d) { return d ? examContents(target, d) : []; });
  }

  function upsellCard(target, started, planId) {
    const name = planName(planId);
    const e = target.exam ? examOf(target.exam) : null;
    const list = el("ul", { class: "plan-inside" });
    const listTitle = el("h2", { class: "plan-inside-title", text: "Co jest w środku" });
    listTitle.hidden = true;
    insideList(target).then(function (items) {
      listTitle.hidden = !items.length;
      list.replaceChildren.apply(list, items.map(function (t) { return el("li", { text: t }); }));
      if (target.exam) links[0].href = itemHref(target, started[0]); // adres zestawu znamy na pewno dopiero po wczytaniu egzaminu
    });
    let lead, free;
    const links = [];
    if (target.feature === "finalTests") {
      lead = "Testy końcowe są w planie " + name + ". Lekcje, ćwiczenia i Szlak poziomu " + target.item + " masz bez opłat.";
      const own = ELM.profileData.finalResult(target.item); // wynik ucznia zostaje widoczny
      if (own) lead += " Twój najlepszy wynik tego testu: " + own.best.score + "/" + own.best.total + " pkt.";
      free = [["#/" + target.item.toLowerCase(), "Wróć do poziomu " + target.item]];
    } else {
      const sets = target.feature === "examSets";
      lead = "W planie Free masz " + (sets ? "jeden zestaw" : "jedno zadanie trenera") + " na każdy egzamin i w zakładce „" + e.label + "” już z niego korzystasz. Pozostałe są w planie " + name + ".";
      free = [[itemHref(target, started[0]), sets ? "Otwórz swój darmowy zestaw" : "Otwórz swoje darmowe zadanie"], ["#" + e.route, "Wróć do przeglądu egzaminu"]];
    }
    return el("section", { class: "card plan-card", "aria-labelledby": "plan-card-title" }, [
      el("h1", { class: "tool-title", id: "plan-card-title", text: "To część planu " + name }),
      el("p", { class: "tool-lead", text: lead }),
      listTitle, list,
      el("div", { class: "tool-actions" }, free.map(function (f, i) {
        return links[i] = el("a", { class: "btn " + (i ? "btn-secondary" : "btn-primary"), href: f[0] }, f[1]);
      }).concat(el("a", { class: "btn btn-link", href: HASH }, "Porównaj plany"))),
      el("p", { class: "tool-note", text: "Twoje wyniki, szkice, notatki, słowa i powtórki zostają dostępne w każdym planie." })
    ]);
  }

  // =====================================================================
  // STRONA „PLANY”
  // =====================================================================

  function cell(featureId, planId) {
    const f = P.FEATURES[featureId];
    if (f.plans.indexOf(planId) === -1) return el("span", { class: "plan-no" }, "Nie");
    if (f.ready === false) return el("span", { class: "plan-some" }, "Planowane"); // nie obiecujemy czegoś, czego jeszcze nie ma
    const limit = f.limit && f.limit[planId];
    if (limit) return el("span", { class: "plan-some" }, limit + " na egzamin");
    return el("span", { class: "plan-yes" }, [icon("check", 16), "Tak"]);
  }

  function comparison(current) {
    const ids = Object.keys(P.FEATURES);
    const row = function (id) {
      const f = P.FEATURES[id];
      return el("tr", { role: "row" }, [
        el("th", { scope: "row", role: "rowheader" }, [f.name, f.ready === false ? el("span", { class: "plan-soon", text: "Jeszcze niedostępne" }) : null])
      ].concat(P.PLAN_IDS.map(function (p) { return el("td", { role: "cell" }, cell(id, p)); })));
    };
    // Role wpisane wprost: na telefonie wiersze są siatką, a display:grid odbiera tabeli semantykę
    return el("table", { class: "plan-table", role: "table" }, [
      el("caption", { class: "visually-hidden", text: "Porównanie planów Free, Plus i Teacher" }),
      el("thead", { role: "rowgroup" }, el("tr", { role: "row" }, [
        el("th", { scope: "col", role: "columnheader", class: "plan-corner" }, el("span", { class: "visually-hidden", text: "Funkcja" }))
      ].concat(P.PLAN_IDS.map(function (p) {
        const plan = P.PLANS[p];
        return el("th", { scope: "col", role: "columnheader" }, [
          el("span", { class: "plan-name", text: plan.name }),
          el("span", { class: "plan-price", text: plan.free ? "Bez opłat" : plan.price || PRICE_TBD }),
          p === current ? el("span", { class: "plan-current", text: "Twój plan" }) : null
        ]);
      })))),
      el("tbody", { role: "rowgroup" }, ids.filter(function (id) { return !P.FEATURES[id].own; }).map(row)),
      el("tbody", { role: "rowgroup", class: "plan-own" }, [
        el("tr", { role: "row" }, el("th", { scope: "rowgroup", role: "rowheader", colspan: "4", class: "plan-group", text: "Twoje dane, zawsze dostępne" }))
      ].concat(ids.filter(function (id) { return P.FEATURES[id].own; }).map(row)))
    ]);
  }

  const FAQ = [
    ["Czy muszę za coś płacić, żeby się uczyć?", "Nie. Wszystkie lekcje od A1 do C2, Szlak, test poziomu i fiszki są w planie Free."],
    ["Co się stanie z moimi danymi, gdy plan się skończy?", "Nic. Notatki, słowa, Dziennik błędów, powtórki, wyniki i szkice zostają i możesz z nich korzystać. Eksport danych działa w każdym planie."],
    ["Jak zrezygnować?", "Na stronie „Mój plan”, jednym przyciskiem i bez podawania powodu. Plan działa do końca opłaconego okresu, a potem przechodzisz na Free."],
    ["Co, jeśli płatność się nie uda?", "Przez " + P.GRACE_DAYS + " dni nic się nie zmienia i możesz poprawić płatność. Jeśli się nie uda, przechodzisz na Free, bez utraty danych."],
    ["Czy zmiana planu przerwie mi zadanie?", "Nie. Rozpoczęty zestaw, test albo tekst możesz dokończyć."]
  ];

  function pageShell(title, lead, hash) {
    const view = document.getElementById("view");
    view.className = "view tool-view plan-view";
    view.dataset.file = hash;
    view.replaceChildren();
    document.title = title + " · English Levels Map";
    if (store.demo) view.appendChild(el("p", { class: "plan-demo-note", role: "note" }, [icon("flask-conical"), "Tryb demo. Niczego nie kupujesz i nikt nie pobiera pieniędzy."]));
    view.appendChild(ELM.ui.pageHead({ title: title, lead: lead }));
    return view;
  }

  function checkout(planId, message) {
    store.provider.startCheckout({ plan: planId }).then(function (r) {
      if (r.kind === "redirect") location.assign(r.url);
      else if (currentHash() === MY_HASH) redraw(); else location.hash = MY_HASH;
    }, function (err) { message.textContent = err.message; });
  }

  function renderPlans() {
    const s = store.status();
    const view = pageShell("Plany", "Nauka od A1 do C2 jest bez opłat. Plus dodaje pełne przygotowanie do egzaminów, a Teacher narzędzia dla nauczyciela.", HASH);
    view.appendChild(comparison(s.plan));
    const message = el("p", { class: "tool-note", role: "status", "aria-live": "polite" });
    view.appendChild(el("div", { class: "tool-actions" }, [
      // Bez przycisku „Wybierz Teacher”: ten plan nie ma jeszcze żadnej własnej funkcji
      s.plan === "free" ? el("button", { type: "button", class: "btn btn-primary", onclick: function () { checkout("plus", message); } }, "Wybierz Plus" + (store.demo ? " (demo)" : "")) : null,
      el("a", { class: "btn btn-secondary", href: MY_HASH }, "Mój plan")
    ]));
    view.appendChild(message);
    view.appendChild(el("section", { class: "plan-faq", "aria-labelledby": "plan-faq-title" }, [el("h2", { class: "section-title", id: "plan-faq-title", text: "Pytania" })].concat(FAQ.map(function (q) {
      return el("div", null, [el("h3", { text: q[0] }), el("p", { text: q[1] })]);
    }))));
  }

  // =====================================================================
  // STRONA „MÓJ PLAN”
  // =====================================================================

  function statusText(s) {
    const name = s.paidPlan ? planName(s.paidPlan) : "";
    const until = s.until ? fmtDate(s.until) : "";
    return {
      none: ["Masz plan Free", "Wszystkie lekcje, Szlak, test poziomu i fiszki są dostępne bez opłat."],
      trial: ["Okres próbny planu " + name, "Trwa do " + until + "."],
      active: ["Masz plan " + name, "Opłacony do " + until + ", potem odnowi się automatycznie."],
      past_due: ["Płatność za plan " + name + " się nie udała", "Plan działa bez zmian do " + until + ". Do tego czasu możesz poprawić płatność. Potem przejdziesz na Free, bez utraty danych."],
      canceled: ["Plan " + name + " nie odnowi się", "Działa do " + until + ". Potem przejdziesz na Free, a Twoje dane zostaną."],
      expired: ["Masz plan Free", "Plan " + name + " się zakończył. Twoje wyniki, szkice, notatki, słowa i powtórki nadal są dostępne."]
    }[s.status];
  }

  function redraw() { ELM.app.renderAll(); }

  function button(label, cls, fn) { return el("button", { type: "button", class: "btn " + cls, onclick: fn }, label); }

  function renderMine() {
    const s = store.status();
    const text = statusText(s);
    const view = pageShell("Mój plan", null, MY_HASH);
    const message = el("p", { class: "tool-note", role: "status", "aria-live": "polite" });
    const pr = store.provider;
    // Prawdziwy operator otwiera własny panel; dostawca udawany obsługuje przyciski na miejscu
    const act = function (type, done) {
      return function () {
        pr.openPortal().then(function (r) {
          if (r.kind === "redirect") { location.assign(r.url); return; }
          return pr.emit(type).then(function () { redraw(); ELM.ui.toast({ text: done, icon: "check" }); });
        }).catch(function (err) { message.textContent = err.message; });
      };
    };
    const actions = [];
    if (s.status === "past_due") actions.push(button("Popraw płatność", "btn-primary", act("payment_succeeded", "Płatność przyjęta.")));
    if (s.status === "canceled") actions.push(button("Wznów plan", "btn-primary", act("resumed", "Plan będzie się odnawiał.")));
    if (["trial", "active", "past_due"].indexOf(s.status) !== -1) actions.push(button("Zrezygnuj z planu", "btn-secondary", act("cancel_requested", "Rezygnacja przyjęta. Plan nie odnowi się.")));
    actions.push(el("a", { class: "btn " + (actions.length ? "btn-link" : "btn-secondary"), href: HASH }, "Porównaj plany"));
    view.appendChild(el("section", { class: "card plan-status", "aria-labelledby": "plan-status-title" }, [
      el("h2", { class: "section-title", id: "plan-status-title", text: text[0] }),
      el("p", { text: text[1] }),
      el("div", { class: "tool-actions" }, actions),
      message
    ]));
    if (store.demo) view.appendChild(demoPanel(s));
  }

  function demoPanel(s) {
    const pr = store.provider;
    const emit = function (type) { return function () { pr.emit(type).then(redraw); }; };
    const shift = function (days) { return function () { store.shiftClock(days); redraw(); }; };
    return el("section", { class: "plan-demo", "aria-labelledby": "plan-demo-title" }, [
      el("h2", { class: "section-title", id: "plan-demo-title", text: "Panel demo" }),
      el("p", { class: "tool-note", text: "Udaje wiadomości od operatora płatności. Widać go tylko na localhost. Zegar aplikacji: " + fmtDate(store.now()) + ", stan: " + s.status + "." }),
      el("div", { class: "tool-actions" }, [
        button("Okres próbny", "btn-secondary btn-small", emit("trial_started")),
        button("Wpłata", "btn-secondary btn-small", emit("payment_succeeded")),
        button("Nieudana płatność", "btn-secondary btn-small", emit("payment_failed")),
        button("Koniec planu", "btn-secondary btn-small", emit("period_expired"))
      ]),
      el("div", { class: "tool-actions" }, [
        button("Zegar +1 dzień", "btn-secondary btn-small", shift(1)),
        button("Zegar +8 dni", "btn-secondary btn-small", shift(8)),
        button("Zegar +31 dni", "btn-secondary btn-small", shift(31)),
        button("Wyczyść demo", "btn-secondary btn-small", function () { store.resetDemo(); redraw(); })
      ])
    ]);
  }

  // =====================================================================
  // PUNKTY PODPIĘCIA (jednolinijkowe wywołania w istniejących plikach)
  // =====================================================================

  function gate() {
    if (!on()) return false;
    const hash = currentHash();
    if (hash === HASH || hash === MY_HASH) {
      if (hash === HASH) renderPlans(); else renderMine();
      return true;
    }
    const target = P.featureOf(ELM.state, ELM.EXAM_REGISTRY);
    if (!target) return false;
    const c = check(target);
    if (c.res.allowed) return false;
    const view = document.getElementById("view");
    view.className = "view tool-view plan-view";
    view.dataset.file = hash;
    const plan = P.planFor(target.feature);
    document.title = "Plan " + planName(plan) + " · English Levels Map";
    view.replaceChildren(upsellCard(target, c.started, plan));
    ELM.utils.setScroll(0);
    return true;
  }

  function menuItem(parts, close) {
    if (!on()) return;
    const s = store.status();
    parts.push(el("div", { class: "menu-sep", role: "separator" }));
    parts.push(el("p", { class: "menu-title", text: "Plan" }));
    parts.push(el("a", {
      class: "menu-action", href: MY_HASH, "data-menu-item": "", "aria-current": currentHash() === MY_HASH ? "page" : null,
      onclick: function () { close(false); }
    }, ELM.ui.withIcon("star", "Mój plan: " + planName(s.plan))));
  }

  /** Plan free: podsumowanie, aktywność, dziennik, fiszki i Szlak zostają; analizy zastępuje jedna karta. */
  function trimStats(grid) {
    if (!on() || store.can("fullStats").allowed) return;
    let removed = 0;
    ["st-topics", "st-types", "st-weak", "st-trend"].forEach(function (id) {
      const tile = grid.querySelector('[aria-labelledby="' + id + '"]');
      if (tile) { tile.remove(); removed++; }
    });
    if (!removed) return;
    const name = planName(P.planFor("fullStats"));
    grid.appendChild(el("section", { class: "card st-tile st-wide", "aria-labelledby": "st-plan" }, [
      el("h2", { class: "tile-title", id: "st-plan", text: "Więcej statystyk w planie " + name }),
      el("p", { text: "Trafność według tematu, typu zadania i poziomu, najsłabsze miejsca i trend z 12 tygodni. Odpowiedzi zapisują się tak samo w każdym planie i zawsze możesz je wyeksportować." }),
      el("p", null, el("a", { class: "btn btn-secondary btn-small", href: HASH }, "Porównaj plany"))
    ]));
  }

  ELM.planUI = { HASH: HASH, MY_HASH: MY_HASH, gate: gate, menuItem: menuItem, trimStats: trimStats };
})(window.ELM);
