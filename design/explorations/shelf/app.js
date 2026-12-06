/* Shelf — shared behaviour for the mockup.
   Appearance (theme + accent), custom accent with an AA guard, view density,
   status filtering and small motion helpers. No dependencies, no build step. */
(function () {
  "use strict";

  var root = document.documentElement;
  var THEME_KEY = "omnibus-theme";
  var ACCENT_KEY = "omnibus-accent";
  var CUSTOM_KEY = "omnibus-accent-custom";
  var VIEW_KEY = "omnibus-view";
  var PRESETS = ["forest", "indigo", "plum", "terracotta", "ocean"];
  var ACCENTS = PRESETS.concat(["custom"]);
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function write(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }
  function param(name) { try { return new URLSearchParams(location.search).get(name); } catch (e) { return null; } }

  function themePref() {
    var p = param("theme");
    if (p === "light" || p === "dark" || p === "system") return p;
    var t = read(THEME_KEY);
    return t === "light" || t === "dark" || t === "system" ? t : "system";
  }
  function accentPref() {
    var p = param("accent");
    if (ACCENTS.indexOf(p) > -1) return p;
    var a = read(ACCENT_KEY);
    return ACCENTS.indexOf(a) > -1 ? a : "forest";
  }
  function customHex() {
    var v = read(CUSTOM_KEY);
    return /^#[0-9a-f]{6}$/i.test(v || "") ? v : "#c40069";
  }
  function isDark() {
    var t = themePref();
    return t === "dark" || (t === "system" && !!mq && mq.matches);
  }
  function pinPrefs() {
    if (!location.search) return;
    write(THEME_KEY, themePref());
    write(ACCENT_KEY, accentPref());
    history.replaceState(null, "", location.pathname);
  }

  /* ---------- colour maths ---------- */
  function hexToRgb(hex) {
    var h = hex.replace("#", "");
    if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join("");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgbToHex(r, g, b) {
    return "#" + [r, g, b].map(function (v) {
      var n = Math.max(0, Math.min(255, Math.round(v))).toString(16);
      return n.length === 1 ? "0" + n : n;
    }).join("");
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s * 100, l * 100];
  }
  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }
  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    s = Math.max(0, Math.min(100, s)) / 100;
    l = Math.max(0, Math.min(100, l)) / 100;
    if (s === 0) {
      var v = Math.round(l * 255);
      return rgbToHex(v, v, v);
    }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    return rgbToHex(
      hue2rgb(p, q, h + 1 / 3) * 255,
      hue2rgb(p, q, h) * 255,
      hue2rgb(p, q, h - 1 / 3) * 255
    );
  }
  function luminance(hex) {
    var c = hexToRgb(hex).map(function (v) {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) {
    var l1 = luminance(a), l2 = luminance(b);
    var hi = Math.max(l1, l2), lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }
  function mix(a, b, amount) {
    var ca = hexToRgb(a), cb = hexToRgb(b);
    return rgbToHex(
      ca[0] + (cb[0] - ca[0]) * amount,
      ca[1] + (cb[1] - ca[1]) * amount,
      ca[2] + (cb[2] - ca[2]) * amount
    );
  }
  function round(n) { return Math.round(n * 10) / 10; }

  /* Neutral surfaces tinted by the accent hue. Same recipe as the presets in
     style.css: near-white paper in light mode, near-black in dark mode, with
     the hue only in the low-saturation channel. */
  function deriveSurfaces(hue, theme) {
    var h = ((hue % 360) + 360) % 360;
    if (theme === "dark") {
      return {
        bg: hslToHex(h, 14, 9),
        surface: hslToHex(h, 12, 13),
        surface2: hslToHex(h, 12, 16),
        ink: hslToHex(h, 30, 93),
        muted: hslToHex(h, 10, 70),
        faint: hslToHex(h, 8, 57),
        line: hslToHex(h, 10, 21),
        lineStrong: hslToHex(h, 10, 29),
        blush: hslToHex(h, 12, 18)
      };
    }
    return {
      bg: hslToHex(h, 22, 93),
      surface: hslToHex(h, 38, 98),
      surface2: hslToHex(h, 22, 89),
      ink: hslToHex(h, 14, 13),
      muted: hslToHex(h, 8, 38),
      faint: hslToHex(h, 9, 39),
      line: hslToHex(h, 20, 85),
      lineStrong: hslToHex(h, 20, 77),
      blush: hslToHex(h, 20, 92)
    };
  }

  /* Derive a palette that always clears 4.5:1 for text and 3:1 for UI. */
  function deriveAccent(hex, theme) {
    var hsl = rgbToHsl.apply(null, hexToRgb(hex));
    var h = hsl[0], s = Math.max(18, Math.min(92, hsl[1])), l = hsl[2];
    var surfaces = deriveSurfaces(h, theme);
    var surface = surfaces.surface;
    var bg = surfaces.bg;
    var accent = null, on = null;

    for (var step = 0; step <= 100; step++) {
      var L = theme === "dark" ? Math.min(100, l + step) : Math.max(0, l - step);
      var candidate = hslToHex(h, s, L);
      var white = contrast("#ffffff", candidate);
      var black = contrast("#000000", candidate);
      var ink = white >= black ? "#ffffff" : "#000000";
      if (contrast(candidate, surface) >= 4.6 && contrast(candidate, bg) >= 4.6 && Math.max(white, black) >= 4.6) {
        accent = candidate; on = ink; break;
      }
      if (theme === "dark" && L >= 100) break;
      if (theme !== "dark" && L <= 0) break;
    }
    if (!accent) { accent = theme === "dark" ? "#ffffff" : "#000000"; on = theme === "dark" ? "#000000" : "#ffffff"; }

    var soft = null;
    for (var pct = 16; pct >= 3; pct--) {
      var tint = mix(accent, surface, pct / 100);
      if (contrast(accent, tint) >= 4.6) { soft = tint; break; }
    }
    if (!soft) soft = mix(accent, surface, 0.03);

    return { accent: accent, on: on, soft: soft, ratio: round(contrast(accent, surface)), surfaces: surfaces };
  }

  var SURFACE_VARS = {
    bg: "--bg", surface: "--surface", surface2: "--surface-2", ink: "--ink",
    muted: "--muted", faint: "--faint", line: "--line", lineStrong: "--line-strong",
    blush: "--blush"
  };

  function clearCustom() {
    root.style.removeProperty("--forest");
    root.style.removeProperty("--on-forest");
    root.style.removeProperty("--forest-soft");
    Object.keys(SURFACE_VARS).forEach(function (k) { root.style.removeProperty(SURFACE_VARS[k]); });
  }
  function applyCustom(theme) {
    var palette = deriveAccent(customHex(), theme);
    root.style.setProperty("--forest", palette.accent);
    root.style.setProperty("--on-forest", palette.on);
    root.style.setProperty("--forest-soft", palette.soft);
    Object.keys(SURFACE_VARS).forEach(function (k) {
      root.style.setProperty(SURFACE_VARS[k], palette.surfaces[k]);
    });
    return palette;
  }

  /* ---------- appearance ---------- */
  var customRow, customInput, customHexLabel, customAa;

  function syncAppearance() {
    var t = themePref(), a = accentPref();
    document.querySelectorAll('input[name="theme"]').forEach(function (r) { r.checked = r.value === t; });
    document.querySelectorAll('input[name="accent"]').forEach(function (r) { r.checked = r.value === a; });
    if (customRow) customRow.setAttribute("data-active", String(a === "custom"));
    if (customInput) customInput.value = customHex();
    if (customHexLabel) customHexLabel.textContent = customHex().toUpperCase();
    if (customAa) {
      var theme = isDark() ? "dark" : "light";
      var palette = deriveAccent(customHex(), theme);
      customAa.textContent = "AA " + palette.ratio.toFixed(1) + ":1";
    }
    var note = document.querySelector("[data-theme-note]");
    if (note) {
      if (t === "system") {
        note.hidden = false;
        note.textContent = "Following your device \u2014 currently " + (isDark() ? "Dark" : "Light") + ".";
      } else {
        note.hidden = true;
        note.textContent = "";
      }
    }
  }

  function applyAppearance() {
    var dark = isDark();
    root.setAttribute("data-theme", dark ? "dark" : "light");
    root.setAttribute("data-accent", accentPref());
    if (accentPref() === "custom") applyCustom(dark ? "dark" : "light");
    else clearCustom();
    syncAppearance();
  }

  function initAppearance() {
    customRow = document.querySelector("[data-custom-row]");
    customInput = document.getElementById("custom-color");
    customHexLabel = document.querySelector("[data-custom-hex]");
    customAa = document.querySelector("[data-custom-aa]");

    var dlg = document.getElementById("appearance");
    document.querySelectorAll("[data-appearance-open]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!dlg) return;
        syncAppearance();
        if (typeof dlg.showModal === "function") dlg.showModal();
        else dlg.setAttribute("open", "");
      });
    });
    if (dlg) dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });

    document.querySelectorAll('input[name="theme"]').forEach(function (r) {
      r.addEventListener("change", function () { if (r.checked) { pinPrefs(); write(THEME_KEY, r.value); applyAppearance(); } });
    });
    document.querySelectorAll('input[name="accent"]').forEach(function (r) {
      r.addEventListener("change", function () { if (r.checked) { pinPrefs(); write(ACCENT_KEY, r.value); applyAppearance(); } });
    });
    if (customInput) {
      customInput.addEventListener("input", function () {
        pinPrefs();
        write(CUSTOM_KEY, customInput.value);
        write(ACCENT_KEY, "custom");
        applyAppearance();
      });
      customInput.addEventListener("change", function () {
        pinPrefs();
        write(CUSTOM_KEY, customInput.value);
        write(ACCENT_KEY, "custom");
        applyAppearance();
      });
    }

    if (mq) {
      var onSystem = function () { if (themePref() === "system") applyAppearance(); };
      if (mq.addEventListener) mq.addEventListener("change", onSystem);
      else if (mq.addListener) mq.addListener(onSystem);
    }

    applyAppearance();
    if (dlg && param("panel") === "1" && typeof dlg.showModal === "function") dlg.showModal();
  }

  /* ---------- view density ---------- */
  function viewPref() {
    var v = read(VIEW_KEY);
    return v === "compact" ? "compact" : "grid";
  }
  function applyView(view, animate) {
    var shelf = document.querySelector(".shelf");
    if (shelf) shelf.classList.toggle("is-compact", view === "compact");
    document.querySelectorAll("[data-view]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.getAttribute("data-view") === view));
    });
    write(VIEW_KEY, view);
  }
  function initView() {
    var shelf = document.querySelector(".shelf");
    if (!shelf) return;
    var pv = param("view");
    var initial = pv === "compact" ? "compact" : pv === "grid" ? "grid" : viewPref();
    applyView(initial, false);
    document.querySelectorAll("[data-view]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var next = btn.getAttribute("data-view");
        if (document.startViewTransition) document.startViewTransition(function () { applyView(next, true); });
        else applyView(next, true);
      });
    });
  }

  /* ---------- filtering ---------- */
  var activeFilter = "all";
  function cardStatus(card) { return card.getAttribute("data-status") || "planned"; }
  function filterLabel(status) {
    var map = { all: "All titles", planned: "Planned", watching: "Watching", reading: "Reading", completed: "Completed", on_hold: "On hold", dropped: "Dropped" };
    return map[status] || "All titles";
  }
  function applyFilter(status) {
    activeFilter = status;
    var cards = document.querySelectorAll(".shelf .card");
    var shown = 0;
    cards.forEach(function (card) {
      var match = status === "all" || cardStatus(card) === status;
      card.hidden = !match;
      if (match) shown++;
    });
    document.querySelectorAll("[data-filter]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.getAttribute("data-filter") === status));
    });
    document.querySelectorAll("[data-filter-label]").forEach(function (el) { el.textContent = filterLabel(status); });
    document.querySelectorAll("[data-filter-count]").forEach(function (el) { el.textContent = String(shown); });
    document.querySelectorAll(".mobile-filter-btn .dot").forEach(function (el) {
      el.className = "dot dot--" + status;
    });
    var empty = document.querySelector("[data-filter-empty]");
    if (empty) empty.hidden = shown !== 0;
    var applyBtn = document.querySelector("[data-filters-apply]");
    if (applyBtn) applyBtn.textContent = "Show " + shown + (shown === 1 ? " title" : " titles");
    var sheet = document.getElementById("filters");
    if (sheet && sheet.open) sheet.close();
  }
  function refreshCounts() {
    var cards = document.querySelectorAll(".shelf .card");
    var counts = { all: cards.length, planned: 0, watching: 0, reading: 0, completed: 0, on_hold: 0, dropped: 0 };
    cards.forEach(function (card) { var s = cardStatus(card); if (counts[s] != null) counts[s]++; });
    document.querySelectorAll("[data-filter]").forEach(function (btn) {
      var n = btn.querySelector(".n");
      if (n) n.textContent = String(counts[btn.getAttribute("data-filter")] || 0);
    });
    document.querySelectorAll("[data-filter-count]").forEach(function (el) {
      el.textContent = String(activeFilter === "all" ? counts.all : (counts[activeFilter] || 0));
    });
  }
  function initFilters() {
    if (!document.querySelector(".shelf")) return;
    refreshCounts();
    document.querySelectorAll("[data-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () { applyFilter(btn.getAttribute("data-filter")); });
    });
    var sheet = document.getElementById("filters");
    document.querySelectorAll("[data-filters-open]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!sheet) return;
        if (typeof sheet.showModal === "function") sheet.showModal();
        else sheet.setAttribute("open", "");
      });
    });
    if (sheet) sheet.addEventListener("click", function (e) { if (e.target === sheet) sheet.close(); });
    var applyBtn = document.querySelector("[data-filters-apply]");
    if (applyBtn) applyBtn.addEventListener("click", function () {
      applyFilter(activeFilter);
    });
    document.querySelectorAll("[data-filter-reset]").forEach(function (btn) {
      btn.addEventListener("click", function () { applyFilter("all"); refreshCounts(); });
    });

    document.querySelectorAll(".shelf .status select").forEach(function (sel) {
      sel.addEventListener("change", function () {
        var card = sel.closest(".card");
        var label = sel.closest(".status");
        var value = sel.value;
        card.setAttribute("data-status", value);
        if (label) {
          label.className = label.className.replace(/status--[a-z_]+/, "status--" + value);
        }
        refreshCounts();
        if (activeFilter !== "all" && value !== activeFilter) {
          card.hidden = true;
        } else if (activeFilter === "all") {
          card.hidden = false;
        }
      });
    });
  }

  /* ---------- motion ---------- */
  function initMotion() {
    document.querySelectorAll(".cover img, .mini-cover img, .res-cover img").forEach(function (img) {
      if (img.complete) img.classList.add("is-loaded");
      else img.addEventListener("load", function () { img.classList.add("is-loaded"); });
    });
  }

  function init() {
    initAppearance();
    initView();
    initFilters();
    initMotion();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
