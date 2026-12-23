/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * sceny.js — krajobrazy, podłoża i stemple krain (kierunek „Kraina”, DESIGN.md sekcja 2.10).
 * Dane: assets/sceny/<poziom>.js i assets/stemple.js (tools/zbuduj-krainy.js), wczytywane dopiero, gdy są potrzebne.
 *
 *   ELM.sceny.scena("A1", { lazy })   warstwa z krajobrazem (wypełnia rodzica z position: relative); lazy: dopiero blisko ekranu
 *   ELM.sceny.podloze(el, "A1")       wzór podłoża na elemencie .kraina-grunt
 *   ELM.sceny.stempel("A1")           stempel krainy w kolorze tekstu (currentColor)
 *
 * Zanim scena się wczyta, w jej miejscu są kolory nieba i podłoża (CSS), więc nic się nie przesuwa.
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  let copies = 0;

  function load(level) {
    const l = level.toLowerCase();
    if (ELM.SCENY && ELM.SCENY[l]) return Promise.resolve(ELM.SCENY[l]);
    return ELM.loadModule("assets/sceny/" + l + ".js").then(function () { return ELM.SCENY[l]; });
  }

  function parse(svg) { return document.importNode(new DOMParser().parseFromString(svg, "image/svg+xml").documentElement, true); }

  /** Identyfikatory (clipPath sceny B1) z przyrostkiem, żeby kilka kopii na stronie nie wchodziło sobie w drogę. */
  function withOwnIds(svg) {
    const n = ++copies;
    const ids = [];
    svg.replace(/\bid="([^"]+)"/g, function (all, id) { ids.push(id); });
    return ids.reduce(function (s, id) { return s.split('id="' + id + '"').join('id="' + id + "-" + n + '"').split("#" + id + ")").join("#" + id + "-" + n + ")"); }, svg);
  }

  let near = null;
  /** fn(), gdy element jest blisko ekranu (bez IntersectionObserver od razu). */
  function whenNear(node, fn) {
    if (!window.IntersectionObserver) { fn(); return; }
    if (!near) near = new IntersectionObserver(function (list) {
      list.forEach(function (e) { if (e.isIntersecting) { near.unobserve(e.target); e.target._whenNear(); } });
    }, { rootMargin: "300px 0px" });
    node._whenNear = fn;
    near.observe(node);
  }

  function scena(level, opts) {
    const box = document.createElement("div");
    box.className = "kraina-scena";
    box.setAttribute("aria-hidden", "true");
    const draw = function (s) { box.replaceChildren(parse(withOwnIds(s.svg))); };
    const ready = ELM.SCENY && ELM.SCENY[level.toLowerCase()];
    const go = function () { load(level).then(draw, function (e) { console.warn(e.message); }); };
    if (ready) draw(ready); else if (opts && opts.lazy) whenNear(box, go); else go();
    return box;
  }

  function podloze(node, level) {
    load(level).then(function (s) { node.style.setProperty("--wz", s.wzor); }, function () { /* bez wzoru zostaje sam kolor */ });
    return node;
  }

  function stempel(level) {
    const box = document.createElement("span");
    box.className = "kraina-stempel";
    box.setAttribute("aria-hidden", "true");
    const draw = function () { box.replaceChildren(parse(ELM.STEMPLE[level.toLowerCase()])); };
    if (ELM.STEMPLE) draw(); else ELM.loadModule("assets/stemple.js").then(draw, function (e) { console.warn(e.message); });
    return box;
  }

  ELM.sceny = { scena: scena, podloze: podloze, stempel: stempel };
})(window.ELM);
