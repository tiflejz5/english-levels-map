/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * dzwiek.js — trzy krótkie dźwięki z WebAudio, bez plików (spec v11 17, sekcja 9). Domyślnie wyłączone.
 *
 *   ELM.dzwiek.dobrze()       dobra odpowiedź
 *   ELM.dzwiek.zamalowanie()  zaliczony przystanek
 *   ELM.dzwiek.stempel()      stempel odcinka albo krainy
 *   ELM.dzwiek.wlaczony(), ELM.dzwiek.ustaw(true | false)   wybór zapisany w elm.<id>.paszport (sound)
 *   ELM.dzwiek.przelacznik(klasa)   przycisk z ikoną głośnika (pasek sesji)
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  let ctx = null;

  function store() { return ELM.paszportStore.paszport; }
  function wlaczony() { return store().data().sound; }

  function audio() {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    if (!ctx) ctx = new A();
    if (ctx.state === "suspended") ctx.resume().catch(function () { /* przeglądarka czeka na dotknięcie */ });
    return ctx;
  }

  /** Jeden ton: częstotliwość na początku i końcu, od kiedy, jak długo, jak głośno. */
  function tone(type, from, to, at, length, volume) {
    const c = audio();
    if (!c) return;
    const t = c.currentTime + at, osc = c.createOscillator(), gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(t); osc.stop(t + length + 0.02);
  }

  function play(fn) {
    return function () {
      try { if (wlaczony()) fn(); } catch (e) { console.warn(e.message); } // dźwięk nigdy nie może zatrzymać nauki
    };
  }

  const dobrze = play(function () { tone("sine", 587, 587, 0, 0.12, 0.12); tone("sine", 880, 880, 0.08, 0.18, 0.12); });
  const zamalowanie = play(function () { tone("triangle", 220, 520, 0.2, 0.6, 0.09); });
  const stempel = play(function () { tone("sine", 150, 60, 0.75, 0.22, 0.35); tone("triangle", 420, 180, 0.75, 0.07, 0.1); });

  function ustaw(on) {
    store().data().sound = !!on;
    store().save();
    if (on) dobrze(); // od razu słychać, jak głośno będzie
  }

  function przelacznik(cls) {
    const b = ELM.utils.el("button", { type: "button", class: cls, "aria-label": "Dźwięk" });
    const paint = function () {
      b.setAttribute("aria-pressed", wlaczony() ? "true" : "false");
      b.replaceChildren(ELM.icon(wlaczony() ? "volume-2" : "volume-x", { size: 22 }));
    };
    b.addEventListener("click", function () { ustaw(!wlaczony()); paint(); });
    paint();
    return b;
  }

  ELM.dzwiek = { wlaczony: wlaczony, ustaw: ustaw, dobrze: dobrze, zamalowanie: zamalowanie, stempel: stempel, przelacznik: przelacznik };
})(window.ELM);
