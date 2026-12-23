/* © 2026 Adam Bogacz. Wszelkie prawa zastrzeżone. */
/*
 * paszport-store.js — trzy magazyny motywacji w localStorage, osobne dla każdego profilu (spec v11 17, sekcja 10):
 *
 *   elm.<id>.paszport   { version: 1, since: dzień | null, stamps: { <id>: { at, lastAt, strength: 0–4 } },
 *                         offer: { day, id, done } | null, news: ile stempli czeka na komunikat, sound: true | false }
 *   elm.<id>.wyprawa    { version: 1, current: { week: poniedziałek, kind, base, stops, sessions, done } | null,
 *                         cards: [{ week, kind, at, level, stops: [id] }] }
 *   elm.<id>.kapsula    { version: 1, lands: { A1: { start?: { text, at }, end?: { text, at }, skipped? } } }
 *
 * Zasady jak w js/szlak-store.js: stary plik kopii bez tych części zostawia dane, uszkodzony zapis trafia
 * do <klucz>_corrupt_backup, bez profilu stan jest tymczasowy. Walidacja: ELM.paszportLogic.sanitize….
 *
 *   ELM.paszportStore.paszport | wyprawa | kapsula   { data(), save(), keyOf(id) }
 *   exportData(), parseImport(raw), applyImport(parsed, ids), removeProfile(id), clearAll()   wszystkie trzy naraz
 */
window.ELM = window.ELM || {};

(function (ELM) {
  "use strict";

  const PREFIX = "elm.";

  function activeId() { const p = ELM.app && ELM.app.getActiveProfile(); return p ? p.id : null; }

  function store(name, empty, sanitize) {
    const SUFFIX = "." + name;
    const memory = {};
    function keyOf(pid) { return PREFIX + pid + SUFFIX; }

    function load(pid) {
      if (!pid) return ELM.paszportLogic[empty]();
      if (memory[pid]) return memory[pid];
      let raw = null, data = null;
      try { raw = window.localStorage.getItem(keyOf(pid)); } catch (e) { raw = null; }
      if (raw) {
        try { data = ELM.paszportLogic[sanitize](JSON.parse(raw)); } catch (e) {
          try { window.localStorage.setItem(keyOf(pid) + "_corrupt_backup", raw); } catch (e2) { /* trudno */ }
        }
      }
      memory[pid] = data || ELM.paszportLogic[empty]();
      return memory[pid];
    }

    function save(pid) {
      pid = pid || activeId();
      if (!pid || !memory[pid]) return true;
      if (ELM.state && ELM.state.storageOk === false) return false;
      try {
        window.localStorage.setItem(keyOf(pid), JSON.stringify(memory[pid]));
        return true;
      } catch (e) {
        if (ELM.app && ELM.app.reportSaveError) ELM.app.reportSaveError("Nie zapisano paszportu! Brak miejsca albo dostępu do pamięci przeglądarki.");
        return false;
      }
    }

    function set(value) {
      const pid = activeId();
      if (!pid) return false;
      memory[pid] = value;
      return save(pid);
    }

    function storedIds() {
      const out = Object.keys(memory);
      try {
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (!k || k.indexOf(PREFIX) !== 0 || k.slice(-SUFFIX.length) !== SUFFIX) continue;
          const pid = k.slice(PREFIX.length, -SUFFIX.length);
          if (out.indexOf(pid) === -1) out.push(pid);
        }
      } catch (e) { /* brak dostępu */ }
      return out;
    }

    function removeProfile(pid) {
      delete memory[pid];
      try { window.localStorage.removeItem(keyOf(pid)); } catch (e) { /* brak dostępu */ }
    }

    return {
      keyOf: keyOf, data: function () { return load(activeId()); }, save: function () { return save(); }, set: set, removeProfile: removeProfile,
      exportData: function () {
        const out = {};
        storedIds().forEach(function (pid) { out[pid] = JSON.parse(JSON.stringify(load(pid))); });
        return out;
      },
      parseImport: function (raw) {
        if (raw === undefined || raw === null) return null;
        if (typeof raw !== "object" || Array.isArray(raw)) throw new Error("Część „" + name + "” pliku ma nieprawidłowy format.");
        const out = {};
        Object.keys(raw).slice(0, 500).forEach(function (pid) { if (pid.length <= 80) out[pid] = ELM.paszportLogic[sanitize](raw[pid]); });
        return out;
      },
      applyImport: function (parsed, ids) {
        if (parsed) {
          storedIds().forEach(function (pid) { if (!parsed[pid]) removeProfile(pid); });
          Object.keys(parsed).forEach(function (pid) { memory[pid] = parsed[pid]; save(pid); });
        }
        if (ids) storedIds().forEach(function (pid) { if (ids.indexOf(pid) === -1) removeProfile(pid); });
      },
      clearAll: function () { storedIds().forEach(removeProfile); }
    };
  }

  const stores = {
    paszport: store("paszport", "emptyPaszport", "sanitizePaszport"),
    wyprawa: store("wyprawa", "emptyWyprawa", "sanitizeWyprawa"),
    kapsula: store("kapsula", "emptyKapsula", "sanitizeKapsula")
  };
  const NAMES = Object.keys(stores);
  function each(fn) { NAMES.forEach(function (n) { fn(stores[n], n); }); }

  ELM.paszportStore = Object.assign({
    /** Części pliku kopii: { paszport: { <id>: stan }, wyprawa: …, kapsula: … }. */
    exportData: function () { const out = {}; each(function (s, n) { out[n] = s.exportData(); }); return out; },
    /** Brak części (stary plik) → null na jej miejscu; zły format → wyjątek z opisem. */
    parseImport: function (data) { const out = {}; each(function (s, n) { out[n] = s.parseImport(data[n]); }); return out; },
    applyImport: function (parsed, ids) { each(function (s, n) { s.applyImport(parsed ? parsed[n] : null, ids); }); },
    removeProfile: function (pid) { each(function (s) { s.removeProfile(pid); }); },
    clearAll: function () { each(function (s) { s.clearAll(); }); }
  }, stores);
})(window.ELM);
