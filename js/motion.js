/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * motion.js — animacje GSAP w jednym miejscu (DESIGN.md, sekcja 4).
 *
 *   ELM.motion.run(plugins, setup)
 *     Ładuje GSAP (i wtyczki) na żądanie, a potem wywołuje setup(gsap, reduce)
 *     wewnątrz gsap.matchMedia(): przy prefers-reduced-motion reduce = true
 *     i animacje ruchu trzeba pominąć. Poprzednia animacja jest sprzątana
 *     (mm.revert()) przy kolejnym run() i przy zmianie strony (cleanup()).
 *     Gdy GSAP nie da się wczytać albo ruch jest ograniczony, setup dostaje
 *     gsap = null — widok ma wtedy od razu stan końcowy.
 *
 *   ELM.motion.countUp(gsap, el, to, duration, format)  — liczba odliczana od zera (tabular-nums);
 *     format(n) → tekst, np. "80%" (domyślnie sama liczba)
 *
 *   ELM.motion.navigate(update, fallback)  — zmiana strony z przejściem (View Transitions API, sekcja 4.1).
 *     update() rysuje nowy widok; fallback() to dawna animacja wejścia, gdy przeglądarka nie zna API.
 *     Wołaj dopiero, gdy pliki widoku są wczytane (js/app.js, onRoute); leave() wcześniej, przy opuszczaniu strony.
 *     Kierunek: "forward" (głębiej), "back" (powrót), "tab" (inna zakładka).
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  let current = null;

  function cleanup() {
    if (current && current.mm) current.mm.revert();
    current = null;
  }

  function run(plugins, setup) {
    cleanup();
    const token = {};
    current = token;
    if (ELM.reducedMotion && ELM.reducedMotion()) { setup(null, true); return Promise.resolve(); }
    return ELM.loadGsap(plugins).then(function (gsap) {
      if (current !== token) return; // w międzyczasie zmieniła się strona
      const mm = gsap.matchMedia();
      token.mm = mm;
      mm.add({ reduce: "(prefers-reduced-motion: reduce)", ok: "(prefers-reduced-motion: no-preference)" }, function (ctx) {
        setup(gsap, !!ctx.conditions.reduce);
      });
    }).catch(function () {
      if (current === token) setup(null, true);
    });
  }

  /** Odlicza liczbę w elemencie od 0 do „to” (tekst końcowy jest już w HTML). */
  function countUp(gsap, el, to, duration, format) {
    if (!gsap || !el || !to) return null;
    const text = format || String;
    const proxy = { v: 0 };
    return gsap.to(proxy, {
      v: to,
      duration: duration || 0.9,
      ease: "power2.out",
      onUpdate: function () { el.textContent = text(Math.round(proxy.v)); },
      onComplete: function () { el.textContent = text(to); }
    });
  }

  // =====================================================================
  // PRZEJŚCIA MIĘDZY WIDOKAMI (View Transitions API)
  // =====================================================================

  const root = document.documentElement;
  const TITLE = "elm-title";
  const LESSON = /^#\/[abc][12]\/[^/?]+$/i;
  const trail = [location.hash || "#/"]; // odwiedzone adresy tej karty: rozpoznaje powrót (Wstecz albo link do poprzedniej strony)
  let active = null;      // trwające przejście
  let pending = false;    // przejście czeka na narysowanie nowego widoku
  let dir = "tab";
  const scrolls = {};     // przewinięcie opuszczonych stron (adres → px), odtwarzane przy powrocie
  let navClick = 0;       // czas ostatniego kliknięcia w nawigacji (panel, dolny pasek, menu profilu)

  // Przeglądarka przewijałaby jeszcze starą stronę, zanim narysuje się nowa; robimy to sami w placeView()
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("#sidebar, #tabbar, #topbar, .exam-pop")) navClick = Date.now();
  }, true);

  function parts(hash) { return String(hash || "#/").split("?")[0].replace(/^#?\/?/, "").split("/").filter(Boolean); }

  function directionTo(hash) {
    const prev = trail[trail.length - 1];
    if (hash === prev) return dir;
    const back = trail.length > 1 && trail[trail.length - 2] === hash;
    if (back) trail.pop(); else trail.push(hash);
    if (trail.length > 50) trail.shift();
    if (Date.now() - navClick < 600) return "tab";
    if (back) return "back";
    const a = parts(prev), b = parts(hash);
    if (b.length !== a.length) return b.length > a.length ? "forward" : "back";
    return a.length > 1 && a[0] === b[0] ? "forward" : "tab"; // np. „Następny temat”
  }

  function onScreen(n) {
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return r.width && r.bottom > 60 && r.top < window.innerHeight - 20 ? n : null;
  }

  /** Tytuł tematu na bieżącym ekranie: nagłówek lekcji albo podpis przystanku / wiersz listy prowadzący do tej lekcji. */
  function titleNode(here, lesson) {
    const view = document.getElementById("view");
    if (!view || !LESSON.test(lesson)) return null;
    if (here === lesson) return onScreen(view.querySelector("h1"));
    const safe = lesson.replace(/["\\]/g, "");
    return onScreen(view.querySelector('[data-page="' + safe + '"] .sz-title, .ess-link[href="' + safe + '"] > span:first-child'));
  }

  function setName(n) { if (n) { n.style.viewTransitionName = TITLE; n.classList.add("is-vt-title"); } }
  function clearNames() {
    document.querySelectorAll(".is-vt-title").forEach(function (n) { n.style.viewTransitionName = ""; n.classList.remove("is-vt-title"); });
  }

  /** Kliknięty link zniknął razem ze starym widokiem: fokus na nagłówek nowej strony (Tab i czytnik ekranu idą dalej od niego). */
  function keepFocus() {
    const a = document.activeElement;
    if (a && a !== document.body && document.contains(a)) return;
    const h = document.querySelector("#view h1") || document.getElementById("main");
    if (!h) return;
    if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
  }

  /**
   * Przewinięcie po zmianie strony: powrót → tam, gdzie się skończyło; inna strona → góra.
   * Widok, który sam wybiera miejsce (Szlak: bieżący przystanek), ustawia view.dataset.ownScroll.
   */
  function placeView(from, viewBefore) {
    const U = ELM.utils, view = document.getElementById("view");
    const to = location.hash || "#/";
    if (!U || !view || from === to || view.dataset.ownScroll) return;
    if (dir === "back" && typeof scrolls[to] === "number") {
      const y = scrolls[to];
      U.setScroll(y);
      // Treść doczytywana po chwili: druga próba, o ile uczeń sam nie zaczął przewijać
      const got = U.getScroll();
      if (got < y - 2) setTimeout(function () { if ((location.hash || "#/") === to && Math.abs(U.getScroll() - got) < 2) U.setScroll(y); }, 200);
    } else if (ELM.state && ELM.state.view !== viewBefore) U.setScroll(0);
  }

  /** Zapamiętuje przewinięcie opuszczanej strony. Osobno od navigate(), bo między nimi może pokazać się szkielet. */
  function leave() {
    const from = trail[trail.length - 1];
    if (!pending && from !== (location.hash || "#/")) scrolls[from] = ELM.utils.getScroll();
  }

  function navigate(draw, fallback) {
    if (pending) return; // widok jeszcze się nie narysował: narysuje od razu najnowszy adres
    const from = trail[trail.length - 1];
    const to = location.hash || "#/";
    const viewBefore = ELM.state && ELM.state.view;
    dir = directionTo(to);
    const update = function () {
      const view = document.getElementById("view");
      if (view) delete view.dataset.ownScroll;
      draw();
      placeView(from, viewBefore);
    };
    const plain = !document.startViewTransition || document.hidden || (ELM.reducedMotion && ELM.reducedMotion());
    if (plain || active || from === to) {
      // Szybkie klikanie: trwające przejście kończy się od razu, a nowy widok pojawia się bez czekania
      if (active) active.skipTransition();
      const quick = !!active || from === to;
      update();
      keepFocus();
      if (!quick && fallback) fallback();
      return;
    }
    const lesson = LESSON.test(to) ? to : from;
    const source = titleNode(from, lesson);
    setName(source);
    root.setAttribute("data-vt", dir);
    pending = true;
    const t = active = document.startViewTransition(function () {
      pending = false;
      const now = location.hash || "#/";
      if (now !== to) dir = directionTo(now);
      update();
      keepFocus();
      clearNames();
      if (source && now === to) setName(titleNode(to, lesson));
    });
    const done = function () {
      if (active !== t) return;
      active = null;
      clearNames();
      root.removeAttribute("data-vt");
    };
    t.updateCallbackDone.catch(function (e) { pending = false; console.error(e); });
    t.ready.catch(function () { /* przejście pominięte: widok jest już na miejscu */ });
    t.finished.then(done, done);
  }

  ELM.motion = { run: run, cleanup: cleanup, countUp: countUp, leave: leave, navigate: navigate, direction: function () { return dir; } };
})(window.ELM);
