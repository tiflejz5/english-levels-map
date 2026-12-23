/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * sw.js — działanie bez internetu (rejestruje js/pwa.js, tylko na https i localhost).
 *
 * Zapis z góry (install):  powłoka — index.html i wszystko, co wskazuje (lista czytana z niego, bez drugiej listy),
 *                          fonty i kod widoków z js/trasy.js (przy oszczędzaniu danych: bez kodu widoków).
 * Po użyciu (fetch):       treści (niezbednik/, dane/, cwiczenia/, szlak/…) i reszta plików strony.
 *
 * Pamięć podręczna ma numer wersji ten sam co ?v= w index.html (npm run wersja). Każda wersja ma własną, więc pliki
 * dwóch wersji nigdy się nie mieszają. Nowa wersja czeka w tle (bez skipWaiting), aż użytkownik kliknie „Odśwież”
 * w js/pwa.js albo zamknie wszystkie karty. Ścieżki są względne: strona stoi pod /english-levels-map/.
 *
 * localhost / 127.0.0.1: najpierw sieć (zmiany w kodzie widać od razu), kopia tylko bez połączenia.
 */
"use strict";

const VERSION = "156";
const PREFIX = "elm-pliki-";
const CACHE = PREFIX + VERSION;
const DEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(self.location.hostname);
const PAGE = new URL("./", self.location).href; // index.html pod adresem folderu

// Mapa plików widoków (js/trasy.js działa też bez dokumentu)
self.window = self;
importScripts("js/trasy.js?v=" + VERSION);

function versioned(file) { return new URL(file + "?v=" + VERSION, self.location).href; }

/** Pobiera z pominięciem starej kopii przeglądarki (nagłówek ETag oszczędza transfer) i zapisuje. */
function store(cache, url) {
  return fetch(new Request(url, { cache: "no-cache" })).then(function (r) {
    if (!r.ok) throw new Error(url + ": " + r.status);
    return cache.put(url, r);
  });
}

/** Po kilka plików naraz, bez zajmowania łącza; błąd pojedynczego pliku nic nie psuje. */
function storeQuietly(cache, urls) {
  const left = urls.slice();
  return Promise.all([0, 1, 2].map(function next() {
    const url = left.shift();
    if (!url) return null;
    return cache.match(url).then(function (hit) { return hit || store(cache, url); }).catch(function () { }).then(next);
  }));
}

async function install() {
  const cache = await caches.open(CACHE);
  const page = await fetch(new Request(PAGE, { cache: "reload" }));
  const html = await page.clone().text();
  // Strona i sw.js z różnych wersji (publikacja w toku): przerywamy, przeglądarka spróbuje przy następnym wejściu
  if (!page.ok || html.indexOf("js/app.js?v=" + VERSION + '"') === -1) throw new Error("index.html nie jest w wersji " + VERSION);
  const shell = [];
  html.replace(/<(?:script|link)\b[^>]*?\s(?:src|href)="([^":]+)"/g, function (all, src) { shell.push(new URL(src, self.location).href); });
  ["atkinson-latin", "atkinson-latin-ext", "national-park-latin", "national-park-latin-ext"].forEach(function (f) { shell.push(new URL("assets/fonts/" + f + ".woff2", self.location).href); });
  shell.push(new URL("manifest.webmanifest", self.location).href);
  await Promise.all(shell.map(function (u) { return store(cache, u); }));
  await cache.put(PAGE, page);

  if (self.navigator.connection && self.navigator.connection.saveData) return;
  const code = [versioned("css/plan.css")]; // styl grupy „plany” (js/plan-ui.js dołącza go po włączeniu planów)
  const groups = self.ELM.pliki.GRUPY;
  Object.keys(groups).forEach(function (g) { if (!/^tresc-/.test(g)) groups[g].forEach(function (f) { code.push(versioned(f)); }); });
  // Treści otwierane w poprzedniej wersji: pobieramy ich nowe kopie, żeby po aktualizacji nadal działały bez internetu
  const old = (await caches.keys()).filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; });
  for (const k of old) {
    const keys = await (await caches.open(k)).keys();
    keys.forEach(function (r) { code.push(r.url.replace(/\?v=[\w.-]+$/, "?v=" + VERSION)); });
  }
  await storeQuietly(cache, code.filter(function (u, i) { return code.indexOf(u) === i; }));
}

self.addEventListener("install", function (e) { e.waitUntil(install()); });

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("message", function (e) {
  const m = e.data || {};
  if (m.typ === "aktywuj") self.skipWaiting();
  // Pierwsza wizyta: pliki wczytane, zanim sw.js przejął stronę
  if (m.typ === "zapisz" && Array.isArray(m.pliki)) {
    const mine = m.pliki.filter(function (u) { return typeof u === "string" && u.indexOf(PAGE) === 0 && u !== PAGE; });
    e.waitUntil(caches.open(CACHE).then(function (cache) { return storeQuietly(cache, mine); }));
  }
});

function fromNetwork(cache, req, key) {
  return fetch(req).then(function (r) {
    if (r.ok && r.status === 200) cache.put(key, r.clone()).catch(function () { /* brak miejsca: działa dalej, tylko bez kopii */ });
    return r;
  });
}

self.addEventListener("fetch", function (e) {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range") || req.url.indexOf(PAGE) !== 0) return;
  const url = req.url.replace(/#.*$/, "");
  const isPage = req.mode === "navigate";
  if (isPage && url.replace(/\?.*$/, "") !== PAGE && url.replace(/\?.*$/, "") !== PAGE + "index.html") return; // np. otwarty obrazek
  if (/\/sw\.js$/.test(url)) return;
  const key = isPage ? PAGE : url;
  e.respondWith(caches.open(CACHE).then(function (cache) {
    if (DEV) {
      return fromNetwork(cache, req, key).catch(function (err) {
        return cache.match(key).then(function (hit) { if (hit) return hit; throw err; });
      });
    }
    return cache.match(key).then(function (hit) { return hit || fromNetwork(cache, req, key); });
  }));
});
