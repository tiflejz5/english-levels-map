/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * pwa.js — rejestracja sw.js (działanie bez internetu) i komunikat o nowej wersji. Wczytywany na końcu startu (js/app.js).
 *
 * Tylko https i localhost; z dysku (file://) nic nie robi. Nowa wersja pobiera się w tle. Komunikat „Dostępna nowa wersja”
 * pokazujemy poza zadaniami, a strona odświeża się wyłącznie po kliknięciu „Odśwież”.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const HOUR = 60 * 60 * 1000;
  let waiting = null;    // nowa wersja gotowa do włączenia
  let clicked = false;   // użytkownik wybrał „Odśwież” w tej karcie
  let shownAt = 0;
  let checked = Date.now();

  function supported() {
    return "serviceWorker" in navigator && (location.protocol === "https:" || /^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost)$/.test(location.hostname));
  }

  /** Uczeń jest w trakcie zadania, sesji albo pisania: komunikat poczeka na zmianę strony. */
  function busy() {
    const s = ELM.state, r = s.toolRoute || s.c1Route || {};
    if (document.querySelector("dialog[open]")) return true;
    if (s.view === "leveltest") return true;
    if (s.view === "exercises") return r.kind !== "hub";
    if (s.view === "fiszki") return r.kind === "session" || r.kind === "edit" || r.kind === "import";
    if (s.view === "c1" || s.view === "exam") return ["exercise", "set", "writing", "speaking"].indexOf(r.kind) !== -1;
    const f = document.activeElement;
    return !!f && /^(INPUT|TEXTAREA)$/.test(f.tagName);
  }

  function offer() {
    if (!waiting || busy() || Date.now() - shownAt < HOUR / 2) return; // zamknięty komunikat nie wraca przy każdym kliknięciu
    shownAt = Date.now();
    ELM.ui.toast({
      text: "Dostępna nowa wersja.",
      icon: "sparkles",
      duration: 15000,
      action: { label: "Odśwież", onClick: function () { clicked = true; if (waiting === true) location.reload(); else waiting.postMessage({ typ: "aktywuj" }); } }
    });
  }

  function start() {
    if (!supported()) return;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (clicked) { location.reload(); return; }
      // Nową wersję włączono w innej karcie: ta działa dalej, a odświeży się, gdy uczeń zechce
      if (hadController) { waiting = true; shownAt = 0; offer(); }
    });
    navigator.serviceWorker.register("sw.js").then(function (reg) {
      const ready = function (w) { if (navigator.serviceWorker.controller) { waiting = w; offer(); } };
      if (reg.waiting) ready(reg.waiting);
      reg.addEventListener("updatefound", function () {
        const w = reg.installing;
        w.addEventListener("statechange", function () { if (w.state === "installed") ready(w); });
      });
      // Długo otwarta karta: sprawdzamy nową wersję po powrocie do niej, najwyżej raz na godzinę
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState !== "visible" || Date.now() - checked < HOUR) return;
        checked = Date.now();
        reg.update().catch(function () { /* bez internetu */ });
      });
      if (!hadController) navigator.serviceWorker.ready.then(function (r) {
        const files = performance.getEntriesByType("resource").map(function (x) { return x.name; });
        r.active.postMessage({ typ: "zapisz", pliki: files });
      });
    }).catch(function (e) { console.warn("Tryb bez internetu niedostępny: " + e.message); });
    window.addEventListener("hashchange", function () { setTimeout(offer, 600); });
  }

  ELM.pwa = { start: start };
})(window.ELM);
