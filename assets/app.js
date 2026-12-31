/* MeinLev Termine: Filter, Merkliste, Slider, Formular. Ohne Fremdserver, ohne Cookies. */
(function () {
  "use strict";
  var DATA = window.MEINLEV_DATA;
  if (!DATA) return;
  var PREVIEW = !!window.__ML_PREVIEW;
  var T = DATA.termine, BYID = {}, BYSLUG = {};
  T.forEach(function (t) { BYID[t.id] = t; BYSLUG[t.slug] = t; });
  var WT = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  var MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  var doc = document.documentElement;

  /* ---------- Helfer ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(x) { return String(x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function root() { return PREVIEW ? "" : (doc.getAttribute("data-root") || ""); }
  function U(p) { return PREVIEW ? "#" + (p.replace(/\/$/, "").replace(/\//g, "--") || "start") : (root() + p || "./"); }
  function A(p) { return root() + p; }
  function norm(s) { return String(s).toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/str\./g, "strasse").replace(/\s+/g, " ").trim(); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function D(s) { var p = s.slice(0, 10).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function addDays(s, n) { var d = D(s); d.setDate(d.getDate() + n); return iso(d); }
  /* Uhrzeit vom Server (B 23.12.: „nach Uhrzeit auf dem Server“): Abstand Geräteuhr zur Serveruhr in ms, fällt die Abfrage aus, bleibt die Geräteuhr */
  var OFFSET = 0;
  function jetztDate() { return new Date(Date.now() + OFFSET); }
  function berlinToday() {
    try {
      var p = {}; new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(jetztDate()).forEach(function (x) { p[x.type] = x.value; });
      return p.year + "-" + p.month + "-" + p.day;
    } catch (e) { return iso(jetztDate()); }
  }
  var mem = { merk: [], stand: "" };
  function lsGet(k, d) { try { var v = window.localStorage.getItem(k); return v === null ? d : v; } catch (e) { return mem[k.replace("ml_", "")] !== undefined ? mem[k.replace("ml_", "")] : d; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { mem[k.replace("ml_", "")] = v; } }
  function today() { var s = PREVIEW ? lsGet("ml_stand", "") : ""; return (typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s)) ? s : berlinToday(); }
  var TODAY = today();
  /* Uhrzeit (B 23.12.): Termine von heute gelten ab ihrem Ende als vorbei, ohne Endzeit 2 Stunden nach Beginn. Was begonnen hat, steht nicht mehr bei „Als Nächstes“. */
  function berlinMin() {
    try { var p = {}; new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(jetztDate()).forEach(function (x) { p[x.type] = x.value; }); return (+p.hour % 24) * 60 + (+p.minute); }
    catch (e) { var d = jetztDate(); return d.getHours() * 60 + d.getMinutes(); }
  }
  var JETZT = berlinMin();
  function minOf(h, m) { return (+h) * 60 + (+(m || 0)); }
  function zeiten(t) {
    if (!t || !t.time || t.s !== t.e || !/^\d{1,2}:\d{2}$/.test(t.time)) return null;
    var hm = t.time.split(":"), b = minOf(hm[0], hm[1]), e = null;
    var m = /(\d{1,2})(?:[:.](\d{2}))?\s*(?:Uhr)?\s*(?:–|-|bis)\s*(\d{1,2})(?:[:.](\d{2}))?\s*Uhr/.exec(t.when || "");
    if (m && minOf(m[1], m[2]) === b) { e = minOf(m[3], m[4]); if (e <= b) e = 24 * 60; }
    return [b, e === null ? Math.min(b + 120, 24 * 60) : e];
  }
  function heuteVorbei(t) { if (!t || t.s !== TODAY) return false; var z = zeiten(t); return !!z && JETZT >= z[1]; }
  function heuteBegonnen(t) { if (!t || t.s !== TODAY) return false; var z = zeiten(t); return !!z && JETZT >= z[0]; }
  /* Ruhetage mehrtägiger Termine (B 26.12.: an Ruhetagen nie „läuft gerade“) */
  var RUHE = { "lev-11": ["2026-12-24", "2026-12-25", "2026-12-26"], "op-04": ["2026-12-24", "2026-12-25", "2026-12-26"] };
  function ruht(t) { return !!(t && RUHE[t.id] && RUHE[t.id].indexOf(TODAY) >= 0); }
  function wiederAb(t) { var r = RUHE[t.id] || [], d = TODAY; for (var k = 0; k < 14; k++) { d = addDays(d, 1); if (d > t.e) return ""; if (r.indexOf(d) < 0) return lang(d); } return ""; }
  function status(s, e, t) { return (e < TODAY || heuteVorbei(t)) ? "vorbei" : (s <= TODAY ? "laeuft" : "kommt"); }
  function weekend() {
    var w = D(TODAY).getDay(), off = w === 0 ? -1 : 6 - w, sa = addDays(TODAY, off);
    return [sa, addDays(sa, 1)];
  }
  function range(z) {
    if (z === "heute") return [TODAY, TODAY];
    if (z === "morgen") { var m = addDays(TODAY, 1); return [m, m]; }
    if (z === "uebermorgen") { var u = addDays(TODAY, 2); return [u, u]; }
    if (/^\d{4}-\d\d-\d\d$/.test(z || "")) return [z, z];   /* Tagesleiste (Portal-Vergleich Punkt 6) */
    if (z === "we") return weekend();
    if (z === "7") return [TODAY, addDays(TODAY, 7)];
    return null;
  }
  function lang(s) { var d = D(s); return WT[d.getDay()] + ", " + d.getDate() + ". " + MON[d.getMonth()]; }

  var toastEl, toastT;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status"); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.hidden = true; }, 2600);
  }
  function ico(n) { return '<svg class="ico" aria-hidden="true"><use href="#' + n + '"/></svg>'; }

  /* ---------- Karte (gleicher Aufbau wie im Seitengenerator) ---------- */
  var WTK = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"], MONK = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  function uhr(t) { if (!t) return ""; var h = +t.slice(0, 2), m = t.slice(3, 5); return h + (m === "00" ? "" : ":" + m) + " Uhr"; }
  function wzeile(t) {
    var d = D(t.s);
    if (t.d) return t.d.map(function (x) { var q = D(x[0]); return WTK[q.getDay()] + " " + q.getDate() + ". " + MONK[q.getMonth()]; }).join(", ").replace(/, ([^,]*)$/, " und $1");
    if (t.e !== t.s) { var dd = D(t.e); return WTK[d.getDay()] + " " + d.getDate() + ". " + MONK[d.getMonth()] + " bis " + WTK[dd.getDay()] + " " + dd.getDate() + ". " + MONK[dd.getMonth()]; }
    return WT[d.getDay()] + ", " + d.getDate() + ". " + MON[d.getMonth()] + (t.time ? " · " + uhr(t.time) : "");
  }
  /* D3 27.12.2026: Wochenende und gesetzliche Feiertage NRW (Plakette grün gefüllt) */
  var FT_CACHE = {};
  function feiertageNRW(y) {
    if (FT_CACHE[y]) return FT_CACHE[y];
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
        h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
        mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1, o = new Date(y, mo - 1, da), set = {};
    ["01-01", "05-01", "10-03", "11-01", "12-25", "12-26"].forEach(function (x) { set[y + "-" + x] = 1; });
    [-2, 1, 39, 50, 60].forEach(function (n) { var q = new Date(o.getFullYear(), o.getMonth(), o.getDate() + n); set[q.getFullYear() + "-" + ("0" + (q.getMonth() + 1)).slice(-2) + "-" + ("0" + q.getDate()).slice(-2)] = 1; });
    return (FT_CACHE[y] = set);
  }
  function freierTag(d) { var w = d.getDay(); if (w === 0 || w === 6) return true; return !!feiertageNRW(d.getFullYear())[d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2)]; }
  function kachel(t) {
    var d = D(t.s), bis = "";
    if (t.d) { var dl = D(t.e); bis = t.d.length === 2 ? "<small>+ " + dl.getDate() + "." + (dl.getMonth() + 1) + ".</small>" : "<small>+ " + (t.d.length - 1) + " Termine</small>"; }
    else if (t.e !== t.s) { var dd = D(t.e); bis = "<small>bis " + dd.getDate() + "." + (dd.getMonth() + 1) + ".</small>"; }
    return '<div class="datum-kachel' + (freierTag(d) ? " frei" : "") + '" aria-hidden="true"><i>' + WTK[d.getDay()] + "</i><b>" + d.getDate() + "</b><span>" + MONK[d.getMonth()] + "</span><em>" + d.getFullYear() + "</em>" + bis + "</div>";
  }
  function cardHTML(t) {
    var org = DATA.orgs[t.org], cls = "card", thumb;
    var ki = "";
    if (t.img) thumb = '<div class="thumb"><picture><source srcset="' + A(t.img).replace(/\.(jpe?g|png)$/i, ".webp") + '" type="image/webp"><img src="' + A(t.img) + '" alt="' + esc(t.alt) + '" width="480" height="480" loading="lazy"></picture>' + kachel(t) + ki + "</div>";
    else { thumb = '<div class="thumb leer">' + kachel(t) + ico(DATA.katicon[t.kat]) + "</div>"; cls += " ohne-bild"; }
    var q = norm([t.t, t.where, t.when, t.st.join(" "), org ? org.n : "", DATA.kat[t.kat]].join(" "));
    var ven = t.where.indexOf(", ") > 0 && t.where.indexOf("Start:") !== 0 ? t.where.slice(0, t.where.indexOf(", ")) : t.where;
    var stl = t.st.slice(0, 2).filter(function (x) { return ven.indexOf(x) < 0; }).map(esc).join(" · ");
    return '<li class="' + cls + '" data-id="' + t.id + '" data-start="' + t.s + '" data-end="' + t.e + '" data-st="' + esc(t.st.join("|")) + '" data-kat="' + t.kat + '" data-q="' + esc(q) + '" style="--c:' + t.c + '">' + thumb +
      '<div class="body"><p class="wz">' + esc(wzeile(t)) + "</p>" +
      '<h3><a href="' + U("termin/" + t.slug + "/") + '">' + esc(t.t) + "</a></h3>" +
      '<p class="ort">' + ico("i-pin") + "<span><b>" + esc(ven) + "</b>" + (stl ? " · " + stl : "") + "</span></p>" +
      '<p class="sub"><span class="kat">' + ico(DATA.katicon[t.kat]) + esc(DATA.kat[t.kat]) + '</span>' + (t.p ? '<span class="preis' + (/frei/i.test(t.p) ? " frei" : "") + '">' + esc(t.p) + "</span>" : "") + '<span class="badge" data-badge hidden></span></p></div>' +
      '<button type="button" class="merk herz" data-merk="' + t.id + '" aria-pressed="false">' + ico("i-heart") + '<span class="sr">Merken</span></button></li>';
  }

  /* Reihenfolge in Listen (B 23.12.): erst was heute gerade begonnen hat, dann heute und morgen nach Uhrzeit,
     dann Märkte/Ausstellungen, die schon länger laufen, dann die übrigen Tage, Vergangenes ganz unten */
  function zeitKey(t) { return t && /^\d{1,2}:\d{2}$/.test(t.time || "") ? (t.time.length < 5 ? "0" + t.time : t.time) : "99"; }
  function rang(li) {
    var s = li.getAttribute("data-start"), e = li.getAttribute("data-end"), t = BYID[li.getAttribute("data-id")], z = zeitKey(t);
    if (e < TODAY || li.classList.contains("vorbei")) return [9, "9" + e + z];
    if (s === TODAY && heuteBegonnen(t)) return [0, "0" + z];
    if (s === TODAY) return [1, "1" + z];
    var morgen = addDays(TODAY, 1);
    if (s === morgen) return [2, "2" + z];
    if (s < TODAY) return [3, "3" + (laengerNeben(li) ? "1" : "0") + e];
    return [4, "4" + s + z];
  }
  /* Portal-Vergleich 27.12.: Sammel-Eintraege (Gottesdienste, Telefon-Hilfen) laufen lang, sind aber selten das Ziel: hinten im Block "Läuft noch länger" */
  function laengerNeben(li) { var id = li.getAttribute("data-id") || ""; return li.getAttribute("data-kat") === "kirche" || /^(hf|gd)-/.test(id); }
  var LAENGER_MAX = 4;
  function sortier(ul) {
    var karten = $$(":scope > li.card", ul), pos = {};
    karten.forEach(function (li, i) { pos[li.getAttribute("data-id")] = i; li.__rang = rang(li); });
    karten.sort(function (a, b) { return a.__rang[1].localeCompare(b.__rang[1]) || pos[a.getAttribute("data-id")] - pos[b.getAttribute("data-id")]; });
    karten.forEach(function (li) { ul.appendChild(li); });
  }
  /* Tagesueberschriften in Listen (Läuft gerade, Heute, Morgen, Läuft noch länger, je Tag, Vorbei) */
  function gruppen(ul) {
    $$(":scope > li.tagkopf", ul).forEach(function (x) { x.remove(); });
    sortier(ul);
    var last = "", lg = [], kompakt = ul.__kompakt !== false;
    $$(":scope > li.card", ul).forEach(function (li) {
      li.classList.remove("eingeklappt");
      if (li.hidden) return;
      var s = li.getAttribute("data-start"), r = li.__rang[0], key, label;
      if (r === 3) lg.push(li);
      if (r === 9) { key = "vorbei"; label = "Schon vorbei"; }
      else if (r === 0) { key = "jetzt"; label = "Läuft gerade"; }
      else if (r === 3) { key = "laenger"; label = "Läuft noch länger"; }
      else { key = s; label = (s === TODAY ? "Heute · " : s === addDays(TODAY, 1) ? "Morgen · " : "") + lang(s); }
      if (key !== last) {
        var h = document.createElement("li"); h.className = "tagkopf"; h.innerHTML = "<h2>" + esc(label) + "</h2>";
        ul.insertBefore(h, li); last = key;
      }
    });
    /* "Läuft noch länger" kurz halten (Portal-Vergleich 27.12.): die ersten 4 zeigen, Rest per Knopf; alle Karten bleiben im HTML */
    if (kompakt && lg.length > LAENGER_MAX + 1) {
      var offen = !!ul.__laengerOffen;
      lg.forEach(function (li, i) { if (i >= LAENGER_MAX && !offen) li.classList.add("eingeklappt"); });
      var m = document.createElement("li"); m.className = "tagkopf laenger-mehr";
      m.innerHTML = '<button type="button" class="laenger-knopf" aria-expanded="' + (offen ? "true" : "false") + '">' +
        (offen ? "Weniger laufende Angebote zeigen" : "Alle " + lg.length + " laufenden Angebote anzeigen") + "</button>";
      $("button", m).addEventListener("click", function () { ul.__laengerOffen = !offen; gruppen(ul); });
      lg[lg.length - 1].after(m);
    }
  }

  /* ---------- Status und Ausblenden ---------- */
  function applyStatus(rootEl) {
    $$("li.card[data-start]", rootEl).forEach(function (li) {
      var tt = BYID[li.getAttribute("data-id")], st = status(li.getAttribute("data-start"), li.getAttribute("data-end"), tt);
      li.classList.toggle("vorbei", st === "vorbei");
      var b = $("[data-badge]", li);
      if (b) {
        var one = li.getAttribute("data-start") === li.getAttribute("data-end");
        if (st === "vorbei") { b.textContent = "vorbei"; b.className = "badge vorbeitag"; b.hidden = false; }
        else if (st === "laeuft" && ruht(tt)) { b.textContent = "Ruhetag"; b.className = "badge"; b.hidden = false; }
        else if (st === "laeuft" && !one) { b.textContent = "läuft gerade"; b.className = "badge laeuft"; b.hidden = false; }
        else if (st === "laeuft" && one) { b.textContent = heuteBegonnen(tt) ? "läuft gerade" : "heute"; b.className = "badge laeuft"; b.hidden = false; }
        else b.hidden = true;
      }
    });
    /* Vergangene Termine nie oben: in festen Listen grau ans Ende, mit Hinweis „vorbei“ (B 23.12.) */
    $$("ul.list", rootEl).forEach(function (ul) {
      if (ul.hasAttribute("data-feed") || ul.hasAttribute("data-filterlist") || ul.hasAttribute("data-hide-past")) return;
      $$(":scope > li.card.vorbei", ul).forEach(function (li) { ul.appendChild(li); });
    });
    $$("ul.list.reihen", rootEl).forEach(function (ul) { if (!ul.hasAttribute("data-filterlist") && !ul.hasAttribute("data-hide-past")) gruppen(ul); });
    $$("ul.list[data-hide-past]", rootEl).forEach(function (ul) {
      if (ul.hasAttribute("data-filterlist")) return;
      var show = ul.hasAttribute("data-show-past"), limit = +ul.getAttribute("data-limit") || 0, n = 0, hiddenPast = 0;
      var karten = $$(":scope > li.card", ul), kommend = karten.filter(function (li) { return !li.classList.contains("vorbei"); }).length;
      var nurVorbei = !kommend && !limit;   /* keine kommenden Termine: die vergangenen bleiben grau sichtbar */
      sortier(ul); karten = $$(":scope > li.card", ul);
      $$(":scope > li.card", ul).forEach(function (li) {
        var past = li.classList.contains("vorbei");
        if (past && !show && !nurVorbei) { li.hidden = true; hiddenPast++; return; }
        if (limit && n >= limit) { li.hidden = true; return; }
        li.hidden = false; n++;
      });
      if (ul.closest("[data-mehr-org]")) ul.closest("[data-mehr-org]").hidden = !n;   /* Mehr vom Veranstalter: nichts Kommendes -> Block weg */
      var leer = ul.parentNode && $("[data-leer-seite]", ul.parentNode);
      if (leer) leer.hidden = kommend > 0;
      if (leer && nurVorbei && karten.length && leer.nextElementSibling !== ul) ul.parentNode.insertBefore(leer, ul);
      if (ul.classList.contains("reihen")) gruppen(ul);
      var pg = ul.nextElementSibling;
      if (pg && pg.hasAttribute("data-pager")) pg.remove();
      if (hiddenPast && !limit) {
        var p = document.createElement("p"); p.className = "pager"; p.setAttribute("data-pager", "");
        p.innerHTML = '<button type="button" class="btn zweit klein">Vergangene Termine anzeigen (' + hiddenPast + ")</button>";
        $("button", p).addEventListener("click", function () { ul.setAttribute("data-show-past", ""); applyStatus(rootEl); });
        ul.parentNode.insertBefore(p, ul.nextSibling);
      }
    });
  }

  /* ---------- Zahlen ---------- */
  function counts(rootEl) {
    var up = T.filter(function (t) { return t.e >= TODAY && !heuteVorbei(t); });
    $$("[data-count-st]", rootEl).forEach(function (el) {
      var n = up.filter(function (t) { return t.st.indexOf(el.getAttribute("data-count-st")) >= 0; }).length;
      el.textContent = "";
      var chip = el.closest(".chip"); if (chip) chip.classList.toggle("leer0", !n);
    });
    $$("[data-count-kat]", rootEl).forEach(function (el) { var n = up.filter(function (t) { return t.kat === el.getAttribute("data-count-kat"); }).length; el.textContent = n ? "Termine ansehen" : "gerade keine Termine"; });
    $$("[data-count-all]", rootEl).forEach(function (el) { el.textContent = up.length; });
  }

  /* ---------- Feeds (Startseite) ---------- */
  function feeds(rootEl) {
    $$("[data-feed]", rootEl).forEach(function (ul) {
      var kind = ul.getAttribute("data-feed"), limit = +ul.getAttribute("data-limit") || 6;
      var nurSt = (ul.getAttribute("data-st") || "").split(",").filter(Boolean);
      var list = T.filter(function (t) { return kind === "laeuft" ? (!ruht(t) && ((t.s < TODAY && t.e >= TODAY) || (heuteBegonnen(t) && !heuteVorbei(t)))) : (t.s >= TODAY && !heuteBegonnen(t)); });
      if (nurSt.length) list = list.filter(function (t) { return (t.st || []).some(function (x) { return nurSt.indexOf(x) >= 0; }); });
      var ohneSt = (ul.getAttribute("data-ohne-st") || "").split(",").filter(Boolean);
      if (ohneSt.length) list = list.filter(function (t) { return !(t.st || []).some(function (x) { return ohneSt.indexOf(x) >= 0; }); });
      var zt = function (x) { return /^\d{1,2}:\d{2}$/.test(x.time || "") ? (x.time.length < 5 ? "0" + x.time : x.time) : "99"; };
      list = list.slice().sort(function (a, b) {
        if (kind === "laeuft") { var ha = a.s === TODAY ? 0 : 1, hb = b.s === TODAY ? 0 : 1; if (ha !== hb) return ha - hb; }   /* was heute gerade begonnen hat, zuerst */
        return a.s.localeCompare(b.s) || zt(a).localeCompare(zt(b)) || a.t.localeCompare(b.t);
      }).slice(0, limit);
      var w = window.innerWidth || 0, cols = w >= 900 ? 3 : (w >= 640 ? 2 : 1);   // keine einzelne Karte in der letzten Reihe
      if (cols > 1 && list.length > cols && list.length % cols) list = list.slice(0, list.length - list.length % cols);
      ul.innerHTML = list.map(cardHTML).join("");
      if (!list.length && kind === "kommt") ul.innerHTML = '<li class="leer"><b>Gerade nichts Neues.</b>Schau bald wieder vorbei oder melde einen Termin.</li>';
      var sec = ul.closest("[data-feed-sec]"); if (sec) sec.hidden = !list.length;
    });
  }

  /* ---------- Merkliste ---------- */
  function merkIds() { try { var v = JSON.parse(lsGet("ml_merk", "[]")); return Array.isArray(v) ? v.filter(function (i) { return BYID[i]; }) : []; } catch (e) { return []; } }
  function merkSave(ids) { lsSet("ml_merk", JSON.stringify(ids)); }
  function merkRefresh(rootEl) {
    var ids = merkIds();
    $$("[data-merk]", rootEl).forEach(function (b) {
      var on = ids.indexOf(b.getAttribute("data-merk")) >= 0;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      var s = $("span", b); if (s) s.textContent = on ? "Gemerkt" : "Merken";
    });
    $$("[data-merk-count]").forEach(function (el) { el.textContent = ids.length; el.hidden = !ids.length; });
  }
  function merkliste(rootEl) {
    var ul = $("[data-merkliste]", rootEl); if (!ul) return;
    var ids = merkIds(), list = ids.map(function (i) { return BYID[i]; }).sort(function (a, b) { return a.s.localeCompare(b.s); });
    ul.innerHTML = list.map(cardHTML).join("");
    applyStatus(rootEl); merkRefresh(rootEl);
    $("[data-merk-leer]", rootEl).hidden = list.length > 0;
    var akt = $("[data-merk-aktionen]", rootEl); akt.hidden = !list.length;
    var lines = list.slice(0, 12).map(function (t) { return "• " + t.t + ", " + lang(t.s) + ", " + t.where + "\n" + (DATA.kurz || "www.meinlev.de/") + "termin/" + t.slug + "/"; });
    var wa = $("[data-merk-wa]", rootEl);
    if (wa) wa.href = "https://wa.me/?text=" + encodeURIComponent("Meine Termine in Leverkusen:\n\n" + lines.join("\n\n"));
  }
  function icsOne(t) {
    if (t.d) return [].concat.apply([], t.d.map(function (x, n) { return [].concat.apply([], (x[1] ? x[1].split(",") : [""]).map(function (tm, k) { return icsOne({ id: t.id + "-" + (n + 1) + "-" + (k + 1), s: x[0], e: x[0], time: tm, t: t.t, where: t.where, when: t.when, slug: t.slug }); })); }));
    var s = t.s.replace(/-/g, ""), dt;
    if (t.time) dt = ["DTSTART:" + s + "T" + t.time.replace(":", "") + "00"];
    else dt = ["DTSTART;VALUE=DATE:" + s, "DTEND;VALUE=DATE:" + addDays(t.e, 1).replace(/-/g, "")];
    var e = function (x) { return String(x).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n"); };
    return ["BEGIN:VEVENT", "UID:" + t.id + "@meinlev.de", "DTSTAMP:" + DATA.build.replace(/-/g, "") + "T080000Z"].concat(dt, ["SUMMARY:" + e(t.t), "LOCATION:" + e(t.where), "DESCRIPTION:" + e(t.when + "\nMehr Infos: " + (DATA.kurz || "www.meinlev.de/") + "termin/" + t.slug + "/"), "URL:https://" + (DATA.kurz || "www.meinlev.de/") + "termin/" + t.slug + "/", "END:VEVENT"]);
  }
  function download(name, text) {
    if (PREVIEW) { toast("Kalenderdateien gibt es nur auf der echten Seite, in der Vorschau sind Downloads gesperrt."); return; }
    try {
      var blob = new Blob([text], { type: "text/calendar;charset=utf-8" }), a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { toast("Der Download hat nicht geklappt."); }
  }
  function copyText(txt, msg) {
    function fb() { var ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) { } ta.remove(); toast(ok ? msg : "Kopieren nicht möglich, bitte von Hand markieren."); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast(msg); }, fb); else fb();
  }

  /* ---------- Filter (Termine) ---------- */
  function parseSearch(search) {
    var o = {}; String(search || "").replace(/^\?/, "").split("&").forEach(function (kv) { if (!kv) return; var i = kv.indexOf("="); var k = decodeURIComponent(kv.slice(0, i < 0 ? kv.length : i)); o[k] = i < 0 ? "" : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " ")); });
    return o;
  }
  function filterbar(rootEl, search) {
    var form = $("[data-filterbar]", rootEl), ul = $("[data-filterlist]", rootEl); if (!form || !ul) return;
    var S = { q: "", zeit: "alle", st: "", kat: "", ab: "", vorbei: false };
    var p = parseSearch(search); ["q", "zeit", "st", "kat", "ab"].forEach(function (k) { if (p[k]) S[k] = p[k]; });
    if (p.vorbei) S.vorbei = true;
    form.addEventListener("submit", function (ev) { ev.preventDefault(); });
    var el = form.elements;
    var mf = $("[data-mehrfilter]", form);
    function mfSet(on) { form.classList.toggle("offen", on); if (mf) mf.setAttribute("aria-expanded", on ? "true" : "false"); }
    if (mf && !mf.__bound) { mf.__bound = true; mf.addEventListener("click", function () { mfSet(!form.classList.contains("offen")); }); }
    mfSet(!!(S.st || S.kat || S.ab || S.vorbei));
    /* Portal-Vergleich 27.12., Punkt 6: Tagesleiste mit Wochentagen (14 Tage ab heute) */
    var zc = $(".zeitchips", form);
    if (zc && !$("[data-tagesleiste]", form)) {
      var KW = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"], tl = document.createElement("div"), h = "";
      tl.className = "tagesleiste"; tl.setAttribute("data-tagesleiste", ""); tl.setAttribute("role", "group"); tl.setAttribute("aria-label", "Tag wählen");
      for (var i = 0; i < 14; i++) { var d = addDays(TODAY, i), dd = D(d); h += '<button type="button" class="chip tagchip" data-zeit="' + d + '" aria-pressed="false" aria-label="' + lang(d) + '"><i>' + KW[dd.getDay()] + "</i><b>" + dd.getDate() + "." + (dd.getMonth() + 1) + ".</b></button>"; }
      tl.innerHTML = h; zc.parentNode.insertBefore(tl, zc.nextSibling);
    }
    function sync() {
      el.q.value = S.q; el.st.value = S.st; el.kat.value = S.kat; el.ab.value = S.ab; el.vorbei.checked = S.vorbei;
      $$("[data-zeit]", form).forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-zeit") === S.zeit ? "true" : "false"); });
    }
    function ueberschrift() {
      var was = S.kat && DATA.kat[S.kat] ? DATA.kat[S.kat] : (S.q ? "Passende Veranstaltungen" : "Veranstaltungen");
      var wo = S.st ? " in Leverkusen-" + S.st : " in Leverkusen";
      var wann = { heute: " heute", morgen: " morgen", uebermorgen: " übermorgen", we: " am Wochenende", "7": " in den nächsten 7 Tagen" }[S.zeit] || (/^\d{4}-/.test(S.zeit) ? " am " + lang(S.zeit) : "");
      return was + wo + wann;
    }
    /* Portal-Vergleich 27.12.: angeheftete Leiste mit aktiven Filtern (ohne Zahlen) und Monats-Sprungleiste; die Karten bleiben im HTML */
    var MON = ["Jan", "Feb", "März", "Apr", "Mai", "Juni", "Juli", "Aug", "Sep", "Okt", "Nov", "Dez"];
    var leiste = form.nextElementSibling && form.nextElementSibling.classList.contains("listen-leiste") ? form.nextElementSibling : null;
    if (!leiste) {
      leiste = document.createElement("div"); leiste.className = "listen-leiste"; leiste.hidden = true;
      leiste.innerHTML = '<div class="aktiv" data-aktiv></div><nav class="monate" aria-label="Zu Monat springen" data-monate></nav>' +
        '<button type="button" class="nach-oben" data-zumfilter>Filter ändern</button>';
      form.after(leiste);
      leiste.addEventListener("click", function (ev) {
        var w = ev.target.closest("[data-weg]");
        if (w) {
          var k = w.getAttribute("data-weg");
          if (k === "zeit") S.zeit = "alle"; else if (k === "vorbei") S.vorbei = false; else S[k] = "";
          sync(); run(true); return;
        }
        var m = ev.target.closest("[data-monat]");
        if (m) {
          ev.preventDefault();
          var ziel = document.getElementById("monat-" + m.getAttribute("data-monat"));
          if (ziel) ziel.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        if (ev.target.closest("[data-zumfilter]")) form.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    function aktivChips() {
      var c = [];
      if (S.q) c.push(["q", "„" + S.q + "“"]);
      if (S.zeit && S.zeit !== "alle") c.push(["zeit", { heute: "Heute", morgen: "Morgen", uebermorgen: "Übermorgen", we: "Wochenende", "7": "Nächste 7 Tage" }[S.zeit] || (/^\d{4}-/.test(S.zeit) ? lang(S.zeit) : S.zeit)]);
      if (S.st) c.push(["st", S.st]);
      if (S.kat) c.push(["kat", DATA.kat[S.kat] || S.kat]);
      if (S.ab) c.push(["ab", "ab " + S.ab.split("-").reverse().join(".")]);
      if (S.vorbei) c.push(["vorbei", "mit vergangenen"]);
      return c.map(function (x) { return '<button type="button" class="chip aktiv-chip" data-weg="' + x[0] + '"><span>' + esc(x[1]) + '</span><span class="weg" aria-hidden="true">×</span><span class="sr">entfernen</span></button>'; }).join("");
    }
    function monate() {
      var seen = {}, list = [], curM = TODAY.slice(0, 7);
      $$(":scope > li.tagkopf", ul).forEach(function (h) { h.removeAttribute("id"); });
      $$(":scope > li", ul).forEach(function (li, i, all) {
        if (!li.classList.contains("tagkopf") || li.classList.contains("laenger-mehr")) return;
        var nx = li.nextElementSibling; while (nx && (nx.hidden || nx.classList.contains("tagkopf"))) nx = nx.nextElementSibling;
        if (!nx || !nx.classList.contains("card") || nx.__rang[0] === 9) return;
        var m = nx.__rang[0] === 4 ? nx.getAttribute("data-start").slice(0, 7) : curM;
        if (seen[m]) return; seen[m] = 1; li.id = "monat-" + m; list.push(m);
      });
      if (list.length < 2) return "";
      var jahr = TODAY.slice(0, 4);
      return list.map(function (m) { var y = m.slice(0, 4), mo = +m.slice(5, 7) - 1; return '<a href="#monat-' + m + '" data-monat="' + m + '">' + MON[mo] + (y !== jahr && mo === 0 ? " " + y : "") + "</a>"; }).join("");
    }
    function run(push) {
      var words = norm(S.q).split(" ").filter(Boolean), rg = range(S.zeit), n = 0;
      $$("li.card", ul).forEach(function (li) {
        var s = li.getAttribute("data-start"), e = li.getAttribute("data-end"), ok = true;
        if ((e < TODAY || heuteVorbei(BYID[li.getAttribute("data-id")])) && !S.vorbei) ok = false;
        if (ok && S.st && li.getAttribute("data-st").split("|").indexOf(S.st) < 0) ok = false;
        if (ok && S.kat && li.getAttribute("data-kat") !== S.kat) ok = false;
        if (ok && rg && !(s <= rg[1] && e >= rg[0])) ok = false;
        if (ok && S.ab && e < S.ab) ok = false;
        if (ok && words.length) { var hay = li.getAttribute("data-q"); ok = words.every(function (w) { return hay.indexOf(w) >= 0; }); }
        li.hidden = !ok; if (ok) n++;
      });
      $("[data-zaehler]", form).textContent = n ? ueberschrift() : "";
      var leer = $("[data-leer]", rootEl); if (leer) leer.hidden = n > 0;
      ul.__kompakt = !S.q && !S.kat;
      gruppen(ul);
      var ak = aktivChips(), mo = n ? monate() : "";
      $("[data-aktiv]", leiste).innerHTML = ak; $("[data-monate]", leiste).innerHTML = mo;
      $("[data-aktiv]", leiste).hidden = !ak; $("[data-monate]", leiste).hidden = !mo;
      leiste.hidden = !ak && !mo;
      if (push && !PREVIEW) {
        var qs = []; ["q", "zeit", "st", "kat", "ab"].forEach(function (k) { if (S[k] && S[k] !== "alle") qs.push(k + "=" + encodeURIComponent(S[k])); });
        try { history.replaceState(null, "", location.pathname + (qs.length ? "?" + qs.join("&") : "")); } catch (e) { }
      }
    }
    form.addEventListener("input", function (ev) { var t = ev.target; if (t.name === "q") S.q = t.value; else if (t.name === "st") S.st = t.value; else if (t.name === "kat") S.kat = t.value; else if (t.name === "ab") S.ab = t.value; else if (t.name === "vorbei") S.vorbei = t.checked; run(true); });
    form.addEventListener("change", function (ev) { var t = ev.target; if (t.name === "st") S.st = t.value; if (t.name === "kat") S.kat = t.value; if (t.name === "ab") S.ab = t.value; if (t.name === "vorbei") S.vorbei = t.checked; run(true); });
    form.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-zeit]"); if (b) { S.zeit = b.getAttribute("data-zeit"); sync(); run(true); return; }
      if (ev.target.closest("[data-reset]")) { S = { q: "", zeit: "alle", st: "", kat: "", ab: "", vorbei: false }; sync(); run(true); }
    });
    sync(); applyStatus(rootEl); run(false);
  }

  /* ---------- Slider ---------- */
  function slider(rootEl) {
    var sl = $("[data-slider]", rootEl); if (!sl) return;
    var alle = $$(".slide", sl), end7 = addDays(TODAY, 7);
    /* Sonderseiten (data-fest, z. B. Weihnachten) stehen in ihrem Zeitraum immer als erste Folie fest im Slider (B 23.12.) */
    var fest = alle.filter(function (s) { return s.hasAttribute("data-fest") && s.getAttribute("data-start") <= TODAY && s.getAttribute("data-end") >= TODAY; });
    var slides = alle.filter(function (s) { return !s.hasAttribute("data-fest"); });
    /* Termine mit echtem Foto (data-echt) kommen 2 Tage vorher fest in den Slider (B 13.12.), die übrigen Highlights 7 Tage vorher, zusammen höchstens 10; data-vorab = früher zeigen (B 26.12.) */
    var slVorbei = function (s) { var a = $("h2 a", s), m = a && /termin\/([^\/]+)\//.exec(a.getAttribute("href") || ""); return !!(m && heuteVorbei(BYSLUG[m[1]])); };
    slides = slides.filter(function (s) { return !slVorbei(s); });
    var end2 = addDays(TODAY, 2), nachStart = function (a, b) { return a.getAttribute("data-start").localeCompare(b.getAttribute("data-start")); };
    var echt = slides.filter(function (s) { return s.hasAttribute("data-echt") && s.getAttribute("data-end") >= TODAY && (s.getAttribute("data-start") <= end2 || (s.getAttribute("data-vorab") || "9") <= TODAY); }).sort(nachStart);
    var rest = slides.filter(function (s) { return !s.hasAttribute("data-echt") && s.getAttribute("data-end") >= TODAY && s.getAttribute("data-start") <= end7; }).sort(nachStart);
    var frei = 10 - fest.length, pick = echt.slice(0, frei); pick = pick.concat(rest.slice(0, frei - pick.length));
    if (!pick.length) pick = slides.filter(function (s) { return s.getAttribute("data-end") >= TODAY; }).sort(nachStart).slice(0, 4);
    pick.sort(nachStart);
    if (pick.length > 1) { /* bei jedem Aufruf mit einer anderen Folie beginnen, Reihenfolge bleibt im Kreis */
      var st = Math.floor(Math.random() * pick.length), letzte = null;
      try { letzte = localStorage.getItem("ml_slstart"); } catch (e) {}
      if (letzte !== null && pick[st].getAttribute("data-start") + pick[st].textContent.length === letzte) st = (st + 1) % pick.length;
      try { localStorage.setItem("ml_slstart", pick[st].getAttribute("data-start") + pick[st].textContent.length); } catch (e) {}
      pick = pick.slice(st).concat(pick.slice(0, st));
    }
    pick = fest.concat(pick);
    alle.forEach(function (s) { if (pick.indexOf(s) < 0) s.remove(); });
    if (!pick.length) { sl.hidden = true; return; }
    sl.hidden = false;
    var track = $(".track", sl);
    pick.forEach(function (s, i) {
      s.hidden = false; s.setAttribute("aria-label", (i + 1) + " von " + pick.length);
      track.appendChild(s);
      var a = s.getAttribute("data-start"), b = s.getAttribute("data-end"), ey = $("[data-eyebrow]", s);
      /* data-zu = Ruhetage (z. B. Weihnachtsmärkte 24.–26.12.): dann nicht „Läuft gerade“, sondern „Wieder offen ab …“ (B 26.12.) */
      var zu = (s.getAttribute("data-zu") || "").split(",").filter(Boolean), wo = "";
      if (a <= TODAY && zu.indexOf(TODAY) >= 0) { var dd = D(TODAY); for (var k = 0; k < 14; k++) { dd.setDate(dd.getDate() + 1); var ks = dd.getFullYear() + "-" + ("0" + (dd.getMonth() + 1)).slice(-2) + "-" + ("0" + dd.getDate()).slice(-2); if (ks > b) break; if (zu.indexOf(ks) < 0) { wo = "Wieder offen ab " + lang(ks); break; } } }
      if (ey) ey.textContent = wo || (a <= TODAY ? "Läuft gerade" : lang(a));
    });
    var cur = 0, timer = null, DAUER = 6000, klon = null;
    if (pick.length > 1) { klon = pick[0].cloneNode(true); klon.classList.add("klon"); klon.setAttribute("aria-hidden", "true"); klon.removeAttribute("id"); $$("a,button", klon).forEach(function (x) { x.setAttribute("tabindex", "-1"); }); track.appendChild(klon); }
    function posOf(el) { return el.offsetLeft - track.offsetLeft; }
    var reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    function mark() { pick.forEach(function (s, i) { s.classList.toggle("aktiv", i === cur); s.setAttribute("aria-hidden", i === cur ? "false" : "true"); $$("a,button", s).forEach(function (x) { if (i === cur) x.removeAttribute("tabindex"); else x.setAttribute("tabindex", "-1"); }); }); }
    var anim = 0;
    function scrollTo2(x, fertig) {
      if (reduce) { track.scrollLeft = x; if (fertig) fertig(); return; }
      var from = track.scrollLeft, t0 = null, dur = 700, id = ++anim;
      track.style.scrollSnapType = "none";
      function step(ts) {
        if (id !== anim) return;
        if (t0 === null) t0 = ts;
        var k = Math.min(1, (ts - t0) / dur), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        track.scrollLeft = from + (x - from) * e;
        if (k < 1) requestAnimationFrame(step); else { if (fertig) fertig(); track.style.scrollSnapType = ""; }
      }
      requestAnimationFrame(step);
    }
    function springe(x) { var st = track.style.scrollSnapType; track.style.scrollSnapType = "none"; track.style.scrollBehavior = "auto"; track.scrollLeft = x; track.style.scrollSnapType = st; }
    function go(i) {
      if (klon && i >= pick.length) { cur = 0; scrollTo2(posOf(klon), function () { springe(0); }); }
      else if (klon && i < 0) { springe(posOf(klon)); cur = pick.length - 1; scrollTo2(posOf(pick[cur])); }
      else { cur = (i + pick.length) % pick.length; scrollTo2(posOf(pick[cur])); }
      tick();
    }
    var ruhe = null;
    function stopT() { clearTimeout(timer); timer = null; }
    function tick() { clearTimeout(timer); timer = null; if (!(reduce || pick.length < 2)) { timer = setTimeout(function () { if (!document.hidden && document.body.contains(sl)) go(cur + 1); else tick(); }, DAUER); } mark(); }
    track.addEventListener("touchstart", function () { anim++; track.style.scrollSnapType = ""; stopT(); mark(); }, { passive: true });
    track.addEventListener("scroll", function () {
      var w = track.clientWidth || 1, i = Math.round(track.scrollLeft / w);
      if (i >= pick.length) i = 0;
      if (i !== cur && i >= 0 && i < pick.length) { cur = i; mark(); }
      clearTimeout(ruhe); ruhe = setTimeout(function () { if (klon && Math.round(track.scrollLeft / w) >= pick.length && track.style.scrollSnapType !== "none") springe(0); }, 180);
    }, { passive: true });
    track.addEventListener("keydown", function (ev) { if (ev.key === "ArrowRight") { ev.preventDefault(); go(cur + 1); } else if (ev.key === "ArrowLeft") { ev.preventDefault(); go(cur - 1); } });
    var pv = $("[data-sl-prev]", sl), nx = $("[data-sl-next]", sl);
    if (pv) pv.addEventListener("click", function () { go(cur - 1); });
    if (nx) nx.addEventListener("click", function () { go(cur + 1); });
    track.addEventListener("touchend", function () { setTimeout(tick, 2500); }, { passive: true });
    if (pick.length < 2) sl.classList.add("einzeln");
    tick();
  }

  /* ---------- Link-Seiten: Beiträge sortieren (Link in Bio, weitere, schon vorbei) ---------- */
  function linkliste(rootEl) {
    var ul = $("[data-linkliste]", rootEl); if (!ul) return;
    var alt = $("[data-linkliste-alt]", rootEl), altSec = $("[data-lk-alt]", rootEl), sec = $("[data-lk-sec]", rootEl);
    var d = new Date(), hm = berlinMin(), jetzt = TODAY + "T" + ("0" + Math.floor(hm / 60)).slice(-2) + ":" + ("0" + hm % 60).slice(-2), _alt = TODAY + "T" + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
    var li = $$("li", ul), bio = [], weiter = [], vorbei = [];
    li.forEach(function (x) {
      var seit = x.getAttribute("data-seit") || "", bis = x.getAttribute("data-bis") || "";
      if (seit && (seit.length > 10 ? seit : seit + "T00:00") > jetzt) { x.remove(); return; }
      if (bis && bis < TODAY) vorbei.push(x); else if (x.hasAttribute("data-bio")) bio.push(x); else weiter.push(x);
    });
    function nachSeit(a, b) { return (b.getAttribute("data-seit") || "").localeCompare(a.getAttribute("data-seit") || ""); }
    bio.sort(nachSeit); weiter.sort(nachSeit); vorbei.sort(nachSeit);
    bio.concat(weiter).forEach(function (x) { ul.appendChild(x); });
    vorbei.forEach(function (x) { alt.appendChild(x); });
    if (altSec) altSec.hidden = !vorbei.length;
    if (sec) sec.hidden = !(bio.length + weiter.length);
  }

  /* ---------- Straßensuche ---------- */
  function strassensuche(rootEl) {
    var box = $("[data-strassensuche]", rootEl); if (!box) return;
    var inp = $("input", box), out = $("[data-treffer]", box), ST = window.MEINLEV_STRASSEN || [];
    var idx = []; ST.forEach(function (s) { s[2].forEach(function (r) { idx.push({ n: r[0], k: norm(r[0]), st: s[0], slug: s[1], plz: r[1] }); }); });
    inp.addEventListener("input", function () {
      var q = norm(inp.value); out.innerHTML = ""; if (q.length < 2) return;
      var hits = idx.filter(function (r) { return r.k.indexOf(q) >= 0; }).slice(0, 30);
      if (!hits.length) { out.innerHTML = "<li>Keine Straße gefunden. Prüfe die Schreibweise.</li>"; return; }
      out.innerHTML = hits.map(function (r) { return "<li><b>" + esc(r.n) + '</b> <span><a href="' + U("stadtteil/" + r.slug + "/") + '">' + esc(r.st) + "</a> · PLZ " + esc(r.plz) + "</span></li>"; }).join("");
    });
  }

  /* ---------- Termin melden ---------- */
  var T0 = Date.now();
  function senden(data, done) {
    var body = new FormData(); Object.keys(data).forEach(function (k) { if (k !== "foto") body.append(k, data[k]); });
    if (data.foto) body.append("foto", data.foto, data.foto.name);
    body.append("t", String(T0));
    if (PREVIEW) { setTimeout(function () { done(true, "", true); }, 300); return; }
    try {
      fetch(A("formular.php"), { method: "POST", body: body, headers: { Accept: "application/json" } }).then(function (r) { return r.json(); }).then(function (j) { done(!!j.ok, j.fehler || ""); }, function () { done(false, ""); });
    } catch (e) { done(false, ""); }
  }
  function einreichen(rootEl, search) {
    var form = $("[data-einreichen]", rootEl); if (!form) return;
    var p = parseSearch(search), el = form.elements, vorab = {};
    var FELD = ["titel", "von", "bis", "zeit", "kat", "ort", "stadtteil", "org", "link", "text"];
    var map = { datum: "von", ende: "bis", verein: "org" };
    Object.keys(p).forEach(function (k) { var n = map[k] || k; if (FELD.indexOf(n) >= 0 && el[n] && p[k]) { el[n].value = p[k]; } });
    if (p.aendern && BYSLUG[p.aendern]) { var t = BYSLUG[p.aendern]; el.titel.value = "Korrektur: " + t.t; el.von.value = t.s; el.text.value = "Bitte prüfen, was nicht stimmt (Datum, Uhrzeit, Ort, Absage):\n"; }
    var ref = (p.ref || "").slice(0, 60), istVorab = !!ref;
    FELD.forEach(function (n) { vorab[n] = el[n] ? el[n].value : ""; });
    var banner = $("[data-vorab]", rootEl);
    if (istVorab && banner) {
      banner.hidden = false;
      var vn = $("[data-vorab-verein]", banner); if (vn) vn.textContent = el.org.value || "euer Verein";
      var go = $("[data-go]", form); if (go) go.lastChild.textContent = "Angaben bestätigen und senden";
    }
    var res = $("[data-ergebnis]", rootEl), danke = $("[data-danke]", rootEl), err = $("[data-fehler]", form);
    var fi = $("[data-foto]", form), fiInfo = $("[data-foto-info]", form);
    if (fi && fiInfo) fi.addEventListener("change", function () {
      var f = fi.files && fi.files[0]; if (!f) { fiInfo.hidden = true; return; }
      var mb = (f.size / 1048576).toFixed(1).replace(".", ",");
      fiInfo.textContent = f.size > 10485760 ? "Das Bild ist " + mb + " MB groß. Bitte höchstens 10 MB." : "Ausgewählt: " + f.name + " (" + mb + " MB)";
      fiInfo.hidden = false;
    });
    var LABEL = { titel: "Name", von: "Datum", bis: "Enddatum", zeit: "Uhrzeit", kat: "Thema", ort: "Ort", stadtteil: "Stadtteil", org: "Veranstalter", link: "Link", text: "Beschreibung" };
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); err.hidden = true;
      $$("[aria-invalid]", form).forEach(function (x) { x.removeAttribute("aria-invalid"); });
      var miss = [];
      function req(n, label) { if (!String(el[n].value).trim()) { miss.push([el[n], label]); } }
      req("titel", "Name der Veranstaltung"); req("von", "Datum"); req("ort", "Ort und Adresse"); req("org", "Veranstalter"); req("mail", "E-Mail für Rückfragen");
      if (el.mail.value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.mail.value.trim())) miss.push([el.mail, "gültige E-Mail-Adresse"]);
      if (el.link.value && !/^https?:\/\//i.test(el.link.value.trim())) miss.push([el.link, "Link mit https://"]);
      if (el.bis.value && el.von.value && el.bis.value < el.von.value) miss.push([el.bis, "Enddatum nach dem Startdatum"]);
      var foto = el.foto && el.foto.files && el.foto.files[0] ? el.foto.files[0] : null;
      if (foto && !/^image\/(jpeg|png)$/.test(foto.type) && !/\.(jpe?g|png)$/i.test(foto.name)) miss.push([el.foto, "Bild als JPG oder PNG"]);
      if (foto && foto.size > 10 * 1024 * 1024) miss.push([el.foto, "Bild höchstens 10 MB"]);
      if (foto && !el.bild.checked) miss.push([el.bild, "Bestätigung der Bildrechte"]);
      if (!el.ok.checked) miss.push([el.ok, "Einverständnis"]);
      if (miss.length) {
        miss.forEach(function (m) { m[0].setAttribute("aria-invalid", "true"); });
        err.textContent = "Bitte prüfen: " + miss.map(function (m) { return m[1]; }).join(", ") + "."; err.hidden = false; miss[0][0].focus(); return;
      }
      if (el.website.value) { form.hidden = true; danke.hidden = false; return; } /* Honeypot */
      function dt(s) { return s ? (WT[D(s).getDay()] + ", " + pad(D(s).getDate()) + "." + pad(D(s).getMonth() + 1) + "." + D(s).getFullYear()) : ""; }
      var geaendert = istVorab ? FELD.filter(function (n) { return el[n] && el[n].value.trim() !== vorab[n].trim(); }).map(function (n) { return LABEL[n]; }) : [];
      var vtext = istVorab ? ("Von uns vorausgefüllt (Kennung " + ref + "). " + (geaendert.length ? "Vom Veranstalter geändert: " + geaendert.join(", ") + "." : "Vom Veranstalter unverändert bestätigt.")) : "";
      var lines = ["Terminmeldung für meinlev.de", "", "Veranstaltung: " + el.titel.value.trim(), "Datum: " + dt(el.von.value) + (el.bis.value && el.bis.value !== el.von.value ? " bis " + dt(el.bis.value) : ""),
        "Uhrzeit: " + el.zeit.value.trim(), "Ort: " + el.ort.value.trim(), "Stadtteil: " + el.stadtteil.value, "Thema: " + (el.kat.value ? DATA.kat[el.kat.value] : ""),
        "Veranstalter: " + el.org.value.trim(), "Link: " + el.link.value.trim(), "Beschreibung: " + el.text.value.trim(), "Kontakt für Rückfragen: " + el.mail.value.trim(),
        "Bildrechte bestätigt: " + (el.bild.checked ? "ja" : "kein Bild / nicht bestätigt"), "Bildnachweis: " + (el.nachweis.value.trim() || "-")].concat(foto ? ["Bild: bitte als Anhang an diese E-Mail hängen (" + foto.name + ")"] : []);
      if (vtext) lines.push("", vtext);
      var text = lines.join("\n");
      var href = "mailto:" + DATA.mail + "?subject=" + encodeURIComponent("Terminmeldung: " + el.titel.value.trim()) + "&body=" + encodeURIComponent(text.replace(/\n/g, "\r\n"));
      var btn = $("[data-go]", form); if (btn) btn.disabled = true;
      senden({ typ: "termin", titel: el.titel.value.trim(), von: el.von.value, bis: el.bis.value, zeit: el.zeit.value.trim(), kat: el.kat.value ? (DATA.kat[el.kat.value] || "Sonstiges") : "", ort: el.ort.value.trim(), stadtteil: el.stadtteil.value, org: el.org.value.trim(), link: el.link.value.trim(), text: el.text.value.trim(), mail: el.mail.value.trim(), bild: el.bild.checked ? "1" : "", foto: foto, nachweis: el.nachweis.value.trim(), ref: ref, vorab: vtext, ok: "1", website: "" }, function (ok, fehler, vorschau) {
        if (btn) btn.disabled = false;
        form.hidden = true;
        if (ok) { danke.hidden = false; var vh = $("[data-vorschau-hinweis]", danke); if (vh) vh.hidden = !vorschau; danke.scrollIntoView({ block: "start" }); return; }
        form.hidden = false;
        if (fehler) { err.textContent = fehler; err.hidden = false; return; }
        form.hidden = true; $("[data-text]", res).value = text; $("[data-mailto]", res).href = href; res.hidden = false; res.scrollIntoView({ block: "start" });
      });
    });
    $("[data-copy-text]", rootEl).addEventListener("click", function () { copyText($("[data-text]", res).value, "Text kopiert"); });
  }

  /* ---------- Kontaktformular ---------- */
  function kontakt(rootEl) {
    var form = $("[data-kontakt]", rootEl); if (!form) return;
    var el = form.elements, err = $("[data-fehler]", form), danke = $("[data-danke]", rootEl), res = $("[data-ergebnis]", rootEl);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); err.hidden = true;
      var miss = [];
      if (!el.name.value.trim()) miss.push("Name");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.mail.value.trim())) miss.push("gültige E-Mail-Adresse");
      if (!el.nachricht.value.trim()) miss.push("Nachricht");
      if (!el.ok.checked) miss.push("Einverständnis");
      if (miss.length) { err.textContent = "Bitte prüfen: " + miss.join(", ") + "."; err.hidden = false; return; }
      if (el.website.value) { form.hidden = true; danke.hidden = false; return; }
      var text = "Nachricht über das Kontaktformular auf meinlev.de\n\nThema: " + el.thema.value + "\nName: " + el.name.value.trim() + "\nE-Mail: " + el.mail.value.trim() + "\n\n" + el.nachricht.value.trim();
      var href = "mailto:" + DATA.mail + "?subject=" + encodeURIComponent("Kontakt: " + el.thema.value) + "&body=" + encodeURIComponent(text.replace(/\n/g, "\r\n"));
      var btn = $("[data-go]", form); if (btn) btn.disabled = true;
      senden({ typ: "kontakt", thema: el.thema.value, name: el.name.value.trim(), mail: el.mail.value.trim(), nachricht: el.nachricht.value.trim(), ok: "1", website: "" }, function (ok, fehler, vorschau) {
        if (btn) btn.disabled = false;
        if (ok) { form.hidden = true; danke.hidden = false; var vh = $("[data-vorschau-hinweis]", danke); if (vh) vh.hidden = !vorschau; return; }
        if (fehler) { err.textContent = fehler; err.hidden = false; return; }
        form.hidden = true; $("[data-text]", res).value = text; $("[data-mailto]", res).href = href; res.hidden = false;
      });
    });
    var cp = $("[data-copy-text]", rootEl); if (cp) cp.addEventListener("click", function () { copyText($("[data-text]", res).value, "Text kopiert"); });
  }

  /* ---------- Details ---------- */
  function details(rootEl) {
    var h = $("[data-hero]", rootEl); if (!h) return;
    var t = BYSLUG[h.getAttribute("data-slug")]; if (!t) return;
    var st = status(t.s, t.e, t), pill = $("[data-status]", rootEl), hint = $("[data-vorbei-hinweis]", rootEl);
    h.classList.toggle("vorbei", st === "vorbei");
    var bb = $("[data-bild]", rootEl); if (bb) bb.classList.toggle("vorbei", st === "vorbei");
    if (pill) { pill.hidden = st === "kommt"; pill.textContent = st === "vorbei" ? "vorbei" : (ruht(t) ? (wiederAb(t) ? "wieder offen ab " + wiederAb(t) : "Ruhetag") : t.s === t.e && !heuteBegonnen(t) ? "heute" : "läuft gerade"); }
    if (hint) { if (st === "vorbei" && !hint.textContent) hint.textContent = "Dieser Termin ist vorbei. Schau bei den ähnlichen Terminen unten oder auf der Seite des Veranstalters."; hint.hidden = st !== "vorbei"; }
    /* Deutlicher Hinweis direkt unter dem Kopf, wenn der Termin vorbei ist (B 23.12.) */
    var lst = $(".hero-leiste", rootEl), alt = $(".vorbei-banner", rootEl);
    if (lst) lst.classList.toggle("vorbei", st === "vorbei");
    if (st === "vorbei" && lst && !alt) {
      var vb = document.createElement("div"); vb.className = "vorbei-banner"; vb.setAttribute("role", "status");
      vb.innerHTML = '<div class="wrap"><b>Diese Veranstaltung ist vorbei.</b> <span>Sie war am ' + esc(lang(t.s)) + (t.e !== t.s ? " bis " + esc(lang(t.e)) : "") + ".</span></div>";
      lst.parentNode.insertBefore(vb, lst.nextSibling);
    } else if (st !== "vorbei" && alt) alt.remove();
  }

  /* ---------- Start ---------- */
  function init(rootEl, search) {
    rootEl = rootEl || document;
    TODAY = today(); JETZT = berlinMin();
    if (search === undefined) search = window.__ML_SEARCH !== undefined ? window.__ML_SEARCH : location.search;
    feeds(rootEl); counts(rootEl); applyStatus(rootEl);
    slider(rootEl); linkliste(rootEl); filterbar(rootEl, search); merkliste(rootEl); strassensuche(rootEl); einreichen(rootEl, search); kontakt(rootEl); details(rootEl);
    merkRefresh(rootEl);
    if (navigator.share) $$("[data-share-li]", rootEl).forEach(function (x) { x.hidden = false; });
    var st = $("[data-stand]"); if (st && !st.__bound) { st.__bound = true; st.value = lsGet("ml_stand", ""); st.addEventListener("change", function () { lsSet("ml_stand", st.value); if (window.__ML_RERENDER) window.__ML_RERENDER(); else location.reload(); }); }
  }
  if (!window.__ML_BOUND) {
    window.__ML_BOUND = true;
    document.addEventListener("click", function (ev) {
      var of = ev.target.closest && ev.target.closest("[data-orgfilter]");
      if (of) {
        var g = of.getAttribute("data-orgfilter"), box = of.parentNode, root = box.parentNode;
        $$("[data-orgfilter]", box).forEach(function (b) { b.classList.toggle("an", b === of); });
        $$("[data-orgliste] > li", root).forEach(function (li) { li.hidden = !!g && li.getAttribute("data-gruppe") !== g; });
        return;
      }
      var m = ev.target.closest && ev.target.closest("[data-merk]");
      if (m) {
        ev.preventDefault(); ev.stopPropagation();
        var id = m.getAttribute("data-merk"), ids = merkIds(), i = ids.indexOf(id);
        if (i >= 0) { ids.splice(i, 1); toast("Von der Merkliste entfernt"); } else { ids.push(id); toast("Gemerkt. Du findest ihn unter Merkliste."); }
        merkSave(ids);
        if ($("[data-merkliste]")) merkliste(document); else merkRefresh(document);
        return;
      }
      var c = ev.target.closest && ev.target.closest("[data-copy]"); if (c) { ev.preventDefault(); copyText(c.getAttribute("data-copy"), "Link kopiert"); var lb = $("[data-copy-label]", c); if (lb) { lb.textContent = "Kopiert ✓"; c.classList.add("ok"); setTimeout(function () { lb.textContent = "Link kopieren"; c.classList.remove("ok"); }, 2200); } return; }
      var sh = ev.target.closest && ev.target.closest("[data-share]"); if (sh && navigator.share) { ev.preventDefault(); navigator.share({ title: sh.getAttribute("data-title"), text: sh.getAttribute("data-text"), url: sh.getAttribute("data-url") }).catch(function () { }); return; }
      var ic = ev.target.closest && ev.target.closest("[data-ics]");
      if (ic && PREVIEW) { ev.preventDefault(); toast("Kalenderdateien gibt es nur auf der echten Seite, in der Vorschau sind Downloads gesperrt."); return; }
      if (ev.target.closest && ev.target.closest("[data-merk-ics]")) { ev.preventDefault(); var l = merkIds().map(function (i) { return BYID[i]; }); var out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MeinLev Termine//DE"]; l.forEach(function (t) { out = out.concat(icsOne(t)); }); out.push("END:VCALENDAR"); download("meinlev-merkliste.ics", out.join("\r\n") + "\r\n"); return; }
      if (ev.target.closest && ev.target.closest("[data-merk-clear]")) { ev.preventDefault(); merkSave([]); merkliste(document); toast("Merkliste geleert"); return; }
    }, true);
    document.addEventListener("submit", function (ev) {
      var f = ev.target.closest && ev.target.closest("[data-heroform]");
      if (f && PREVIEW) { ev.preventDefault(); var q = f.elements.q.value.trim(); window.__ML_SEARCH_NEXT = q ? "?q=" + encodeURIComponent(q) : ""; if (location.hash === "#termine") window.__ML_RERENDER(); else location.hash = "#termine"; }
    });
  }
  window.MeinLev = { init: init, cardHTML: cardHTML };
  function mitServerzeit(weiter) {
    var fertig = false, los = function () { if (!fertig) { fertig = true; weiter(); } };
    try { var c = JSON.parse(window.sessionStorage.getItem("ml_zeit") || "null"); if (c && typeof c.off === "number" && Date.now() - c.am < 600000) { OFFSET = c.off; return los(); } } catch (e) { }
    if (!window.fetch) return los();
    setTimeout(los, 1200);
    var t0 = Date.now();
    fetch(A("assets/app.js") + "?zeit=" + t0, { method: "HEAD", cache: "no-store" }).then(function (r) {
      var d = Date.parse(r.headers.get("Date") || ""), t1 = Date.now();
      if (!isNaN(d) && !fertig) { OFFSET = d + 500 - (t0 + t1) / 2; try { window.sessionStorage.setItem("ml_zeit", JSON.stringify({ off: OFFSET, am: Date.now() })); } catch (e) { } }
      los();
    }).catch(los);
  }
  function start() { mitServerzeit(function () { init(document); }); }
  if (!PREVIEW) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start(); }
})();
/* E5 Gewinnspiel-Kasten */
(function(){try{var t=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());document.querySelectorAll('.gw-kasten[data-bis]').forEach(function(b){if(t<=b.getAttribute('data-bis'))b.hidden=false;});}catch(e){}})();

/* E5 Video-Header */
(function () {
  var reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  var sd = !!(navigator.connection && navigator.connection.saveData);
  var pausiert = reduce || sd;
  var ICON_P = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2h4v12H3zM9 2h4v12H9z"/></svg>', ICON_A = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2l10 6-10 6z"/></svg>';
  function sync() {
    var vs = document.querySelectorAll("video[data-vh]");
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i], s = v.closest(".slide"), an = !pausiert && s && s.classList.contains("aktiv") && !s.classList.contains("klon") && !document.hidden;
      if (an) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else { v.pause(); }
    }
    var bs = document.querySelectorAll("[data-vh-pause]");
    for (var j = 0; j < bs.length; j++) { bs[j].innerHTML = pausiert ? ICON_A : ICON_P; bs[j].setAttribute("aria-label", pausiert ? "Video abspielen" : "Video anhalten"); bs[j].setAttribute("aria-pressed", pausiert ? "true" : "false"); }
  }
  document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-vh-pause]"); if (!b) return; pausiert = !pausiert; sync(); });
  document.addEventListener("visibilitychange", sync);
  function start() {
    var sl = document.querySelector(".slider"); if (!sl || !document.querySelector("video[data-vh]")) return;
    new MutationObserver(sync).observe(sl, { attributes: true, attributeFilter: ["class", "hidden"], subtree: true });
    sync(); setTimeout(sync, 600);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
/* E5 Aktuell-Hinweis */
(function(){try{var d=new Date(),t=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(d);document.querySelectorAll('.akt-box[data-bis]').forEach(function(b){if(t>=b.getAttribute('data-von')&&t<=b.getAttribute('data-bis'))b.hidden=false;});}catch(e){}})();
/* E5 AdSense-Einwilligung */
(function(){var w=window;w.googlefc=w.googlefc||{};w.googlefc.callbackQueue=w.googlefc.callbackQueue||[];w.googlefc.callbackQueue.push({'CONSENT_API_READY':function(){document.querySelectorAll('[data-cmp-einst]').forEach(function(a){a.hidden=false;a.addEventListener('click',function(e){e.preventDefault();if(w.googlefc&&w.googlefc.showRevocationMessage)w.googlefc.showRevocationMessage();});});}});})();
