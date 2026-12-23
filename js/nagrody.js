/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * nagrody.js — ekrany nagród w trzech wielkościach (spec v11 17, sekcja 2). Style: css/nagrody.css. Logika: js/nagrody-logic.js.
 *
 *   ELM.nagrody.ekran(o) → <section>   nagroda za przystanek (znak szlaku) albo odcinek (scena i stempel);
 *                                      za krainę dodatkowo otwiera okno na cały ekran z zachodem słońca i pocztówką
 *     o = { reward,                    wynik ELM.nagrodyLogic.rozpoznaj
 *           stop, page,                przystanek ze Szlaku i jego podstrona („a1/gramatyka-zaimki”)
 *           score, total, items,       wynik i pytania quizu (total 0: samoocena, wtedy sam scoreText)
 *           scoreText,                 tekst po „3 z 4”, domyślnie „dobrych odpowiedzi”
 *           unit: { done, total, answers: { good, total } | null, review: { href, size } | null },
 *           land: { total, next: "A2" | null, testHref: adres testu końcowego | null },
 *           next: { href, title, minutes } | null,
 *           fresh }                    false = bez animacji (ponowne rysowanie tego samego wyniku)
 *
 * Moduł nic nie zapisuje i nie wie, skąd przyszedł wynik: ten sam ekran pokaże quiz i lekcja w krokach.
 * Animacje są w CSS (klasa .is-fresh). Dotknięcie albo klawisz przeskakuje do stanu końcowego (.is-ready).
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const U = ELM.utils;
  const el = U.el;
  const ADDRESS = "tiflejz5.github.io/english-levels-map";

  function NL() { return ELM.nagrodyLogic; }
  function plural(n, one, few, many) {
    if (n === 1) return one;
    const d = n % 10, t = n % 100;
    return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
  }
  function minutesText(m) { return m + " " + plural(m, "minuta", "minuty", "minut"); }

  /** Przeskoczenie animacji: pierwszy dotyk albo klawisz. */
  function skippable(node, fresh) {
    if (!fresh) return node;
    node.classList.add("is-fresh");
    const skip = function () { node.classList.add("is-ready"); };
    node.addEventListener("pointerdown", skip, { once: true });
    node.addEventListener("keydown", skip, { once: true });
    return node;
  }

  /** „Umiesz już: She knows him.” Zdanie pojawia się, gdy treść poziomu jest wczytana. */
  function known(o) {
    const box = el("p", { class: "ng-known" });
    const fill = function () {
      // Wspólna podstrona słownictwa ma jeden pierwszy przykład dla kilku przystanków, więc wtedy zdanie z quizu
      const shared = NL().czyWspolna(ELM.SZLAK, o.page);
      const text = (shared && NL().zdanieZQuizu(o.items)) || (shared ? "" : NL().zdanie(ELM.NIEZBEDNIK.pages[o.page + ".md"]));
      if (text) box.replaceChildren("Umiesz już: ", el("strong", { lang: "en", text: text })); else box.remove();
    };
    if (ELM.NIEZBEDNIK.pages[o.page + ".md"]) fill();
    else ELM.pliki.need("tresc-" + o.reward.level.toLowerCase()).then(fill, function () { box.remove(); });
    return box;
  }

  function actions(o) {
    return el("div", { class: "ng-actions" }, [
      o.next ? el("a", { class: "btn btn-primary ng-next", href: o.next.href }, [
        el("span", { text: "Dalej: " + o.next.title }), el("small", { text: minutesText(o.next.minutes) })
      ]) : el("a", { class: "btn btn-primary ng-next", href: "#/szlak" }, "Zobacz cały szlak"),
      el("a", { class: "btn btn-link", href: "#/dzis" }, "Na dziś wystarczy")
    ]);
  }

  function stopScreen(o) {
    return [
      el("div", { class: "ng-mark", "aria-hidden": "true" }, [el("span", { class: "ng-paint" }), ELM.icon("check", { size: 48 })]),
      el("h1", { class: "ng-title", text: "Przystanek zaliczony" }),
      el("p", { class: "ng-name", text: o.stop.title }),
      known(o),
      el("p", { class: "ng-score" }, [o.total ? el("strong", { class: "num", text: o.score + " z " + o.total }) : null, (o.total ? " " : "") + (o.scoreText || "dobrych odpowiedzi")]),
      actions(o)
    ];
  }

  function row(value, text) { return el("li", null, [el("strong", { class: "num", text: value }), el("span", null, text)]); }

  function unitScreen(o) {
    const u = o.unit;
    return [
      el("div", { class: "ng-scene" }, [ELM.sceny.scena(o.reward.level), el("div", { class: "ng-stamp" }, ELM.sceny.stempel(o.reward.level))]),
      el("h1", { class: "ng-title", text: o.reward.unitTitle + " za Tobą" }),
      known(o),
      el("ul", { class: "ng-sum" }, [
        row(u.done + " z " + u.total, plural(u.total, "przystanek", "przystanki", "przystanków")),
        u.answers ? row(u.answers.good + " z " + u.answers.total, "dobrych odpowiedzi") : null,
        u.review ? row(u.review.size + " " + plural(u.review.size, "pytanie", "pytania", "pytań"), el("a", { href: u.review.href }, "powtórka odcinka")) : null
      ]),
      actions(o)
    ];
  }

  // =====================================================================
  // KRAINA: okno na cały ekran
  // =====================================================================

  /** Pocztówka krainy w formacie pocztowka(). date: dzień na pocztówce. */
  function pocztowkaKrainy(level, date) {
    return { level: level, title: ELM.ui.LANDS[level].name + " za mną", date: date, file: "pocztowka-" + level.toLowerCase() + ".png",
      groups: ["tresc-" + level.toLowerCase()], lines: function () { return NL().zdaniaKrainy(ELM.SZLAK, level, ELM.NIEZBEDNIK.pages, 3); } };
  }

  let open = null;
  function closeLand() { if (open) open.close(); }

  function landDialog(o, onClose) {
    closeLand();
    const level = o.reward.level, next = o.land.next;
    const profile = ELM.app.getActiveProfile();
    const status = el("p", { class: "ng-note", role: "status" });
    const name = el("input", { type: "checkbox" });
    const save = el("button", { type: "button", class: "btn btn-secondary", onclick: function () {
      save.disabled = true;
      status.textContent = "";
      pocztowka(pocztowkaKrainy(level, ELM.learn.today()), name.checked && profile ? profile.name : "").then(function () { status.textContent = "Pocztówka zapisana."; }, function (e) {
        console.warn(e);
        status.textContent = "Nie udało się zapisać pocztówki. Spróbuj jeszcze raz.";
      }).then(function () { save.disabled = false; });
    } }, ELM.ui.withIcon("download", "Pobierz pocztówkę"));
    const back = el("button", { type: "button", class: "btn btn-link", onclick: closeLand }, "Zobacz stempel odcinka");
    const dlg = el("dialog", { class: "ng-land lvl-" + level + (next ? " has-next" : ""), "aria-labelledby": "ng-land-title" }, [
      el("div", { class: "ng-land-scene" }, [
        next ? el("div", { class: "ng-land-next kraina-" + next.toLowerCase() }, ELM.sceny.scena(next)) : null,
        el("div", { class: "ng-land-now" }, ELM.sceny.scena(level))
      ]),
      el("div", { class: "ng-land-body" }, [
        el("h1", { class: "ng-title", id: "ng-land-title", text: o.reward.land + " za Tobą" }),
        el("p", { class: "ng-known" }, [
          o.land.total + " " + plural(o.land.total, "przystanek zaliczony", "przystanki zaliczone", "przystanków zaliczonych") + "." + (next ? " Przed Tobą " + ELM.ui.LANDS[next].name + "." : " To koniec szlaku."),
          o.land.testHref ? [" Został jeszcze ", el("a", { href: o.land.testHref }, "test końcowy " + level), "."] : null
        ]),
        actions(o),
        el("div", { class: "ng-card-row" }, [
          save,
          profile ? el("label", { class: "ng-check" }, [name, el("span", { text: "Podpisz moim imieniem" })]) : null,
          back
        ]),
        status
      ])
    ]);
    skippable(dlg, true);
    open = dlg;
    dlg.addEventListener("click", function (e) { if (e.target.closest("a")) dlg.close(); });
    dlg.addEventListener("close", function () {
      window.removeEventListener("hashchange", closeLand);
      open = null;
      dlg.remove();
      onClose();
    });
    window.addEventListener("hashchange", closeLand); // „Wstecz” w przeglądarce
    document.body.appendChild(dlg);
    dlg.showModal();
    dlg.querySelector(".ng-next").focus({ preventScroll: true });
    dlg.scrollTop = 0;
    return dlg;
  }

  // =====================================================================
  // POCZTÓWKA: PNG 1080 × 1350, w całości w przeglądarce
  // =====================================================================

  /** Scena jako obrazek: zmienne kolorów zamienione na wartości bieżącego motywu. */
  function sceneImage(level, w, h) {
    const probe = el("div", { class: "lvl-" + level, hidden: true });
    document.body.appendChild(probe);
    const css = getComputedStyle(probe);
    const colors = {};
    ["--lvl-tint", "--lvl-text", "--ink", "--ink-muted"].forEach(function (k) { colors[k] = css.getPropertyValue(k).trim(); });
    const l = level.toLowerCase();
    const ready = ELM.SCENY && ELM.SCENY[l] ? Promise.resolve() : ELM.loadModule("assets/sceny/" + l + ".js");
    return ready.then(function () {
      const svg = ELM.SCENY[l].svg
        .replace(/var\((--[\w-]+)(?:,([^()]*))?\)/g, function (all, k, d) { return css.getPropertyValue(k).trim() || d || "none"; })
        .replace("<svg ", '<svg width="' + w + '" height="' + h + '" ');
      return new Promise(function (resolve, reject) {
        const img = new Image();
        img.onload = function () { resolve({ img: img, colors: colors }); };
        img.onerror = function () { reject(new Error("Scena " + level + " nie dała się narysować.")); };
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      });
    }).finally(function () { probe.remove(); });
  }

  function dateText(day) { return new Date(day + "T12:00:00").toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" }); }

  function draw(o, name) {
    const W = 1080, H = 1350, SCENE = 640, X = 80;
    const level = o.level;
    const root = getComputedStyle(document.documentElement);
    const display = root.getPropertyValue("--font-display"), text = root.getPropertyValue("--font");
    const fonts = document.fonts ? Promise.all(["700 100px " + display, "600 44px " + text, "400 34px " + text].map(function (f) { return document.fonts.load(f, "Wzgórza ąęł"); })).catch(function () { }) : Promise.resolve();
    const content = ELM.pliki.need(o.groups).catch(function () { });
    return Promise.all([sceneImage(level, W, SCENE), fonts, content]).then(function (r) {
      const c = r[0].colors;
      const canvas = el("canvas", { width: W, height: H });
      const g = canvas.getContext("2d");
      const line = function (font, color, s, y) {
        g.font = font; g.fillStyle = color;
        g.fillText(s, X, y, W - 2 * X);
      };
      g.fillStyle = c["--lvl-tint"];
      g.fillRect(0, 0, W, H);
      g.drawImage(r[0].img, 0, 0, W, SCENE);
      line("700 112px " + display, c["--lvl-text"], o.title, SCENE + 136);
      line("400 34px " + text, c["--ink"], [name, "poziom " + level, dateText(o.date)].filter(Boolean).join(" · "), SCENE + 200);
      o.lines().forEach(function (s, i) { line("600 44px " + text, c["--ink"], s, SCENE + 310 + i * 76); });
      line("700 36px " + display, c["--lvl-text"], "English Levels Map", H - 112);
      line("400 30px " + text, c["--ink-muted"], ADDRESS, H - 66);
      return canvas;
    });
  }

  /** Zapisuje pocztówkę. o: { level, title, date, file, groups: grupy z treścią, lines() → do 3 zdań }; name: podpis albo "". */
  function pocztowka(o, name) {
    return draw(o, name).then(function (canvas) {
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) { reject(new Error("Pusty obraz pocztówki.")); return; }
          const url = URL.createObjectURL(blob);
          const a = el("a", { href: url, download: o.file });
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
          resolve();
        }, "image/png");
      });
    });
  }

  // =====================================================================

  function ekran(o) {
    const size = o.reward.size, big = size !== "stop";
    if (o.fresh) ELM.dzwiek[big ? "stempel" : "zamalowanie"]();
    // .ex-result: silnik ustawia tu fokus na przycisku „Dalej”
    const box = el("section", { class: "ex-result ng ng-" + (big ? "unit" : "stop") + " lvl-" + o.reward.level }, big ? unitScreen(o) : stopScreen(o));
    if (size === "land" && o.fresh) {
      // Stempel odcinka opada dopiero po zamknięciu okna krainy
      setTimeout(function () {
        if (!box.isConnected) return;
        landDialog(o, function () { if (box.isConnected) { skippable(box, true); const b = box.querySelector(".ng-next"); if (b) b.focus({ preventScroll: true }); } });
      }, 0);
      return box;
    }
    return skippable(box, o.fresh);
  }

  ELM.nagrody = { ekran: ekran, pocztowka: pocztowka, pocztowkaKrainy: pocztowkaKrainy, dateText: dateText };
})(window.ELM);
