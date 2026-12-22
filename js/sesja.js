/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * sesja.js — oprawa sesji zadań i fiszek (DESIGN.md, sekcja 3.18). Silniki (js/fiszki.js, js/exercise-engine.js,
 * js/level-test.js, js/mistake-task.js) o niej nie wiedzą: moduł obserwuje #view i dokłada wyłącznie wygląd.
 *
 *   html.is-session  — na ekranie jest zadanie albo fiszka (telefon: dolny pasek nawigacji ustępuje przyciskom sesji)
 *   .is-dock         — wiersz z głównym przyciskiem (telefon: przyklejony na dole; --dock-h = jego wysokość)
 *   fiszka           — obrót przy odsłonięciu, wjazd następnej, przesunięcie palcem: w prawo Dobrze, w lewo Znowu
 *   postęp i wynik   — pasek rośnie płynnie od poprzedniej wartości, podsumowanie odlicza liczby (ELM.motion.countUp)
 *   html.is-kb       — otwarta klawiatura ekranowa; --kb = jej wysokość w px
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const root = document.documentElement;
  const SESSION = ".fc-session .fc-card, .ex-view .ex-card, .mt-task, .lt-options";
  const DOCK = ".fc-session > .fc-reveal-row, .fc-session > .fc-grades, .ex-card .ex-actions, .mt-task .c1-ex-actions, .lt-card:has(.lt-options) > .tool-actions";
  const phone = window.matchMedia("(max-width: 767px)");
  let view = null;

  function still() { return !!(ELM.reducedMotion && ELM.reducedMotion()) || document.hidden; }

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

  function update(records) {
    const on = !!view.querySelector(SESSION);
    root.classList.toggle("is-session", on);
    dock();
    cards(records || []);
    progress(on);
    feedback();
    results();
  }

  // =====================================================================
  // PRZYCISK POD KCIUKIEM (telefon; wygląd w CSS: .is-dock)
  // =====================================================================

  let docked = null;
  const sizer = window.ResizeObserver ? new ResizeObserver(measureDock) : null;

  function measureDock() { root.style.setProperty("--dock-h", (docked && docked.isConnected ? docked.offsetHeight : 0) + "px"); }

  function dock() {
    const n = view.querySelector(DOCK);
    if (n === docked) return;
    if (docked && sizer) sizer.unobserve(docked);
    docked = n;
    if (n) { n.classList.add("is-dock"); if (sizer) sizer.observe(n); }
    measureDock();
  }

  /** Telefon: komunikat po sprawdzeniu i tył fiszki nie mogą zostać pod przyklejonym przyciskiem. */
  let shown = null;
  function feedback() {
    const n = view.querySelector(".ex-card .ex-status.lt-feedback, .lt-card .lt-feedback, .fc-card.is-revealed .fc-backside");
    if (n === shown) return;
    shown = n;
    if (!n || !phone.matches) return;
    requestAnimationFrame(function () {
      if (!n.isConnected) return;
      const r = n.getBoundingClientRect();
      const floor = window.innerHeight - (docked ? docked.offsetHeight : 0) - 12;
      const by = Math.min(r.bottom - floor, r.top - 76); // komunikat dłuższy niż ekran: od jego początku
      if (by > 0) window.scrollBy({ top: by, behavior: still() ? "auto" : "smooth" });
    });
  }

  // =====================================================================
  // FISZKA: OBRÓT, WJAZD NASTĘPNEJ, PRZESUWANIE PALCEM
  // =====================================================================

  const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
  let undo = false;      // ostatnia czynność to „Cofnij”: karta wraca z lewej
  let swiped = null;     // karta oceniona przesunięciem: { dx } — odlatuje z miejsca, w którym ją puszczono
  let swipeKnown = false;

  function front(card) { const n = card.querySelector(".fc-front"); return n ? n.textContent : ""; }

  function cards(records) {
    const session = view.querySelector(".fc-session");
    const now = session && session.querySelector(":scope > .fc-card");
    let old = null, repainted = false;
    records.forEach(function (r) {
      if (!r.target.classList || !r.target.classList.contains("fc-session")) return;
      r.removedNodes.forEach(function (n) {
        if (n.nodeType !== 1 || n.classList.contains("fc-ghost") || n.classList.contains("fc-swipe-note")) return;
        repainted = true;
        if (n.classList.contains("fc-card")) old = n;
      });
    });
    if (now && now.classList.contains("is-revealed") && !now.dataset.swipe) {
      now.dataset.swipe = "1";
      swipeable(now);
      if (coarse.matches && !swipeKnown) now.after(document.createRange().createContextualFragment('<p class="tool-note fc-swipe-note">Przesuń kartę: w prawo Dobrze, w lewo Znowu.</p>'));
    }
    if (!repainted) return;
    const from = swiped, back = undo;
    swiped = null; undo = false;
    if (still() || !session || !session.animate) return;
    if (from && old) flyOut(session, old, now, from.dx);
    if (!now) return;
    const wasOpen = old && old.classList.contains("is-revealed"), open = now.classList.contains("is-revealed");
    if (old && !wasOpen && open && !back) { flip(session, old, now); return; }
    if (old && wasOpen === open && front(old) === front(now)) return; // to samo odświeżone (np. inna karta przeglądarki)
    now.animate([
      { opacity: 0, transform: "translateX(" + (back ? -56 : 56) + "px)" },
      { opacity: 1, transform: "none" }
    ], { duration: 260, easing: EASE_OUT });
  }

  /** Kopia poprzedniej karty nad nową: tylko obraz, niewidoczna dla czytnika i klawiatury. */
  function ghost(session, old, over) {
    old.classList.add("fc-ghost");
    old.setAttribute("aria-hidden", "true");
    old.inert = true;
    old.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
    old.querySelectorAll("[aria-live], [role]").forEach(function (n) { n.removeAttribute("aria-live"); n.removeAttribute("role"); });
    old.style.top = (over ? over.offsetTop : 60) + "px";
    old.style.width = (over ? over.offsetWidth : session.offsetWidth) + "px";
    session.appendChild(old);
    return old;
  }

  function drop(anim, node) {
    const end = function () { node.remove(); };
    anim.finished.then(end, end);
  }

  function flip(session, old, now) {
    const g = ghost(session, old, now);
    const turn = function (deg) { return "perspective(1400px) rotateY(" + deg + "deg)"; };
    drop(g.animate([{ transform: turn(0) }, { transform: turn(90) }], { duration: 140, easing: "ease-in", fill: "forwards" }), g);
    now.animate([{ transform: turn(-90), opacity: 0 }, { transform: turn(-90), opacity: 1, offset: 0.001 }, { transform: turn(0), opacity: 1 }], { duration: 200, delay: 140, easing: EASE_OUT, fill: "backwards" });
  }

  function flyOut(session, old, over, dx) {
    const g = ghost(session, old, over);
    const to = (dx > 0 ? 1 : -1) * Math.max(window.innerWidth, 420);
    drop(g.animate([{ transform: tilt(dx), opacity: 1 }, { transform: tilt(to), opacity: 0 }], { duration: 220, easing: "ease-in", fill: "forwards" }), g);
  }

  function tilt(dx) { return "translateX(" + dx + "px) rotate(" + Math.max(-6, Math.min(6, dx * 0.025)).toFixed(2) + "deg)"; }

  /** Czy palec leży na czymś, co samo przewija się w poziomie (tabela, długie zdanie)? */
  function scrollsX(n, card) {
    for (; n && n !== card; n = n.parentElement) {
      if (n.scrollWidth > n.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true;
    }
    return false;
  }

  function swipeable(card) {
    let start = null, dx = 0, dragging = false, badge = null;

    function reset(animate) {
      card.style.transform = "";
      if (animate && dx && !still()) card.animate([{ transform: tilt(dx) }, { transform: "none" }], { duration: 200, easing: EASE_OUT });
      if (badge) { badge.remove(); badge = null; }
      card.classList.remove("is-dragging");
      start = null; dx = 0; dragging = false;
    }

    card.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "touch" || !e.isPrimary || scrollsX(e.target, card)) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return; // zaznacza tekst
      start = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    });
    card.addEventListener("pointermove", function (e) {
      if (!start || !e.isPrimary) return;
      const x = e.clientX - start.x, y = e.clientY - start.y;
      if (!dragging) {
        if (Math.abs(y) > 12 && Math.abs(y) > Math.abs(x)) { start = null; return; } // to przewijanie strony
        if (Math.abs(x) < 12) return;
        dragging = true;
        card.classList.add("is-dragging");
        if (card.setPointerCapture) card.setPointerCapture(e.pointerId);
        badge = document.createElement("span");
        badge.setAttribute("aria-hidden", "true");
        card.appendChild(badge);
      }
      dx = x;
      const good = dx > 0, enough = Math.abs(dx) >= threshold(card);
      const cls = "fc-swipe-badge " + (good ? "is-good" : "is-again") + (enough ? " is-on" : "");
      if (badge.className !== cls) { badge.className = cls; badge.textContent = good ? "Dobrze" : "Znowu"; }
      card.style.transform = tilt(dx);
    });
    card.addEventListener("pointerup", function (e) {
      if (!dragging) { start = null; return; }
      const fast = Math.abs(dx) > 48 && Math.abs(dx) / Math.max(1, e.timeStamp - start.t) > 0.6;
      const btn = Math.abs(dx) >= threshold(card) || fast ? view.querySelector(".fc-session > .fc-grades .fc-grade." + (dx > 0 ? "is-good" : "is-again")) : null;
      card.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); }, { capture: true, once: true });
      if (!btn) { reset(true); return; }
      swiped = { dx: dx };
      swipeKnown = true;
      reset(false);
      btn.click();
    });
    card.addEventListener("pointercancel", function () { if (dragging) reset(true); else start = null; });
  }

  function threshold(card) { return Math.min(110, card.offsetWidth * 0.28); }

  document.addEventListener("click", function (e) { undo = !!(e.target.closest && e.target.closest(".fc-tools .btn:first-child")); }, true);
  document.addEventListener("keydown", function (e) { undo = e.key === "z" || e.key === "Z"; }, true);

  // =====================================================================
  // PASEK POSTĘPU
  // =====================================================================

  let lastShare = null; // ostatnia pokazana wartość paska (0–1) w tej sesji
  let lastFill = null;

  function progress(on) {
    let fill = view.querySelector(".fc-progress-fill"), share = null;
    if (fill) share = (parseFloat(fill.style.width) || 0) / 100;
    else {
      // Zadania i test poziomu mają kropki: pod nimi cienki pasek z częścią zrobionych
      const box = view.querySelector(".lt-progress");
      const dots = box ? box.querySelectorAll(".lt-dot") : [];
      if (dots.length > 1) {
        share = box.querySelectorAll(".lt-dot.is-ok, .lt-dot.is-bad, .lt-dot.is-done").length / dots.length;
        let bar = box.querySelector(".ses-bar");
        if (!bar) {
          bar = document.createElement("div");
          bar.className = "ses-bar";
          bar.setAttribute("aria-hidden", "true");
          bar.appendChild(document.createElement("span"));
          box.appendChild(bar);
        }
        fill = bar.firstChild;
        const css = "scaleX(" + share + ")";
        if (fill.style.transform !== css) fill.style.transform = css;
      }
    }
    if (!fill) { if (!on) { lastShare = null; lastFill = null; } return; }
    if (fill === lastFill && share === lastShare) return;
    const before = lastShare;
    lastShare = share; lastFill = fill;
    if (before === null || before === share || still() || !fill.animate) return;
    const wide = fill.style.transform ? function (v) { return "scaleX(" + v + ")"; } : function (v) { return "scaleX(" + (share ? v / share : 1) + ")"; };
    fill.animate([{ transform: wide(before) }, { transform: wide(share) }], { duration: 420, easing: EASE_OUT });
  }

  // =====================================================================
  // PODSUMOWANIE: ODLICZANIE WYNIKU
  // =====================================================================

  let counted = null;

  function results() {
    const box = view.querySelector(".fc-summary, .ex-result");
    if (box === counted) return;
    counted = box;
    if (!box || still() || !ELM.motion) return;
    const nums = Array.from(box.querySelectorAll(".fc-sum-stats strong, .ex-result-score strong, .ex-result-pct")).map(function (n) {
      const text = n.textContent, m = /^(\d+)(.*)$/.exec(text);
      return m && n.childElementCount === 0 && +m[1] > 0 ? { n: n, text: text, to: +m[1], rest: m[2] } : null;
    }).filter(Boolean);
    if (!nums.length) return;
    // aria-busy: czytnik ekranu odczyta dopiero gotowy wynik, a nie kolejne liczby
    const done = function () { nums.forEach(function (x) { x.n.textContent = x.text; }); box.removeAttribute("aria-busy"); };
    box.setAttribute("aria-busy", "true");
    ELM.motion.run([], function (gsap) {
      if (!gsap || !box.isConnected) { done(); return; }
      nums.forEach(function (x) { ELM.motion.countUp(gsap, x.n, x.to, 0.9, function (v) { return v + x.rest; }); });
      gsap.delayedCall(1, done);
    });
    setTimeout(done, 2500); // zabezpieczenie: wynik zawsze kończy się prawdziwą liczbą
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
