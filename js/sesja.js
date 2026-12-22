/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * sesja.js — oprawa sesji zadań i fiszek (DESIGN.md, sekcja 3.18). Silniki (js/fiszki.js, js/exercise-engine.js,
 * js/level-test.js, js/mistake-task.js) o niej nie wiedzą: moduł obserwuje #view i dokłada wyłącznie wygląd.
 *
 *   html.is-session  — na ekranie jest zadanie albo fiszka (telefon: dolny pasek nawigacji ustępuje przyciskom sesji)
 *   html.is-kb       — otwarta klawiatura ekranowa; --kb = jej wysokość w px
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const root = document.documentElement;
  const SESSION = ".fc-session .fc-card, .ex-view .ex-card, .mt-task, .lt-options";
  let view = null;

  // =====================================================================
  // KLAWIATURA EKRANOWA (visualViewport; bez niego: samo pole tekstowe na dotyku)
  // =====================================================================

  const vv = window.visualViewport || null;
  const coarse = window.matchMedia("(pointer: coarse)");
  let tallest = { w: 0, h: 0 }; // najwyższe okno przy tej szerokości (starszy Android zmniejsza też innerHeight)

  function isTextField(n) {
    if (!n) return false;
    if (n.isContentEditable || n.tagName === "TEXTAREA") return true;
    return n.tagName === "INPUT" && !/^(checkbox|radio|button|submit|reset|range|file|color)$/i.test(n.type);
  }

  function keyboard() {
    if (tallest.w !== window.innerWidth) tallest = { w: window.innerWidth, h: 0 };
    tallest.h = Math.max(tallest.h, window.innerHeight);
    const typing = isTextField(document.activeElement);
    const visible = vv ? vv.height * vv.scale : window.innerHeight;
    const open = typing && (vv ? tallest.h - visible > 120 : coarse.matches);
    root.classList.toggle("is-kb", open);
    // O tyle trzeba podnieść elementy przyklejone do dołu, żeby stanęły nad klawiaturą (0, gdy okno samo się zmniejszyło)
    const lift = open && vv && vv.scale === 1 ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
    root.style.setProperty("--kb", lift + "px");
  }

  // =====================================================================
  // OBSERWACJA WIDOKU
  // =====================================================================

  function update() {
    root.classList.toggle("is-session", !!view.querySelector(SESSION));
  }

  function init() {
    view = document.getElementById("view");
    if (!view) return;
    new MutationObserver(update).observe(view, { childList: true, subtree: true });
    update();
    document.addEventListener("focusin", keyboard);
    document.addEventListener("focusout", function () { setTimeout(keyboard, 50); });
    window.addEventListener("resize", keyboard);
    if (vv) { vv.addEventListener("resize", keyboard); vv.addEventListener("scroll", keyboard); }
    keyboard();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(window.ELM);
