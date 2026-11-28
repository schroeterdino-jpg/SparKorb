// SparKorb: Einkaufsliste mit Sprache, Maerkten in der Naehe und Navigation.
(function () {
  "use strict";
  var REPO = "schroeterdino-jpg/SparKorb";
  var APP = window.SK || null; // Verbindung zum Handy (nur in der App)
  var $ = function (id) { return document.getElementById(id); };

  // Ketten: Erkennung im Kartennamen, Farbe und Kurzname fuer das Logo
  var KETTEN = [
    { n: "Aldi", re: /aldi/i, f: "#00539f" }, { n: "Lidl", re: /lidl/i, f: "#0050aa" },
    { n: "Penny", re: /penny/i, f: "#cd1414" }, { n: "Netto", re: /netto/i, f: "#ffd400", t: "#d7001d" },
    { n: "Edeka", re: /edeka|e center|e-center|marktkauf/i, f: "#fce300", t: "#1b3d8f" }, { n: "Rewe", re: /rewe/i, f: "#cc071e" },
    { n: "Kaufland", re: /kaufland/i, f: "#e10915" }, { n: "Norma", re: /norma/i, f: "#e2001a" },
    { n: "Famila", re: /famila/i, f: "#e30613" }, { n: "Combi", re: /combi/i, f: "#0067b1" },
    { n: "Globus", re: /globus/i, f: "#ffcc00", t: "#004b8d" }, { n: "Hit", re: /^hit\b/i, f: "#e30613" },
    { n: "Konsum", re: /konsum/i, f: "#00843d" }, { n: "Nah & Gut", re: /nah ?& ?gut|nah und gut/i, f: "#e30613" },
    { n: "dm", re: /^dm\b|dm-drogerie/i, f: "#002878" }, { n: "Rossmann", re: /rossmann/i, f: "#c3002d" }
  ];
  var LADEN_WAHL = ["Aldi", "Lidl", "Penny", "Netto", "Edeka", "Rewe", "Kaufland", "Norma"];

  // ---------- Speichern ----------
  function laden(k, std) {
    try { var v = APP ? APP.laden(k) : localStorage.getItem(k); return v ? JSON.parse(v) : std; } catch (e) { return std; }
  }
  function speichern(k, v) {
    var s = JSON.stringify(v);
    try { if (APP) APP.speichern(k, s); else localStorage.setItem(k, s); } catch (e) { }
  }
  var liste = laden("liste", []);
  var verlauf = laden("verlauf", {}); // name -> {n: Anzahl, laden}
  var einst = laden("einst", { umkreis: 5, laeden: 2, ort: "" });
  var maerkte = laden("maerkte", { pos: null, zeit: 0, liste: [] });
  function sichern() { speichern("liste", liste); speichern("verlauf", verlauf); }

  // ---------- Hilfen ----------
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function zahlText(m) { return m == null ? "" : String(Math.round(m * 100) / 100).replace(".", ","); }
  function mengeText(s) { if (s.menge == null && !s.einheit) return ""; return (s.menge != null ? zahlText(s.menge) : "") + (s.einheit ? " " + s.einheit : (s.menge != null ? "×" : "")); }
  function kette(name) { for (var i = 0; i < KETTEN.length; i++) if (KETTEN[i].re.test(name || "")) return KETTEN[i]; return null; }
  var toastT;
  function toast(t) { var el = $("toast"); el.textContent = t; el.classList.add("an"); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove("an"); }, 3200); }
  function finden(name) { for (var i = 0; i < liste.length; i++) if (SKParser.passt(liste[i].name, name)) return liste[i]; return null; }
  function neueId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // ---------- Befehle ausfuehren ----------
  function ausfuehren(satz) {
    var r = SKParser.verstehen(satz), namen = [], fehlt = [];
    if (r.aktion === "leeren") { if (!liste.length) return toast("Die Liste ist schon leer"); return fragen("Ganze Liste löschen?", "Alle " + liste.length + " Sachen werden gelöscht.", "Löschen", function () { liste = []; sichern(); zeichnen(); toast("Liste ist leer"); }); }
    if (r.aktion === "aufraeumen") { var vor = liste.length; liste = liste.filter(function (x) { return !x.erledigt; }); sichern(); zeichnen(); return toast((vor - liste.length) + " erledigte Sachen gelöscht"); }
    if (!r.sachen.length) return toast("Das habe ich nicht verstanden");
    r.sachen.forEach(function (s) {
      var da = finden(s.name);
      if (r.aktion === "abhaken") { if (da) { da.erledigt = true; namen.push(da.name); } else fehlt.push(s.name); }
      else if (r.aktion === "entfernen") { if (da) { liste.splice(liste.indexOf(da), 1); namen.push(da.name); } else fehlt.push(s.name); }
      else {
        if (da && !da.erledigt) {
          if (s.menge != null) { da.menge = (da.menge || (da.einheit ? 0 : 1)) + s.menge; if (s.einheit) da.einheit = s.einheit; }
          namen.push(da.name + " (schon drauf)");
        } else {
          if (da) liste.splice(liste.indexOf(da), 1);
          var v = verlauf[SKParser.grund(s.name)];
          liste.push({ id: neueId(), name: s.name, menge: s.menge, einheit: s.einheit, laden: v && v.laden || "", erledigt: false });
          namen.push((mengeText(s) ? mengeText(s) + " " : "") + s.name);
        }
        var g = SKParser.grund(s.name); verlauf[g] = verlauf[g] || { n: 0, name: s.name, laden: "" }; verlauf[g].n++; verlauf[g].name = s.name;
      }
    });
    sichern(); zeichnen();
    var wort = { hinzu: "Drauf", abhaken: "Abgehakt", entfernen: "Gelöscht" }[r.aktion];
    toast((namen.length ? wort + ": " + namen.join(", ") : "") + (fehlt.length ? (namen.length ? " · " : "") + "Nicht auf der Liste: " + fehlt.join(", ") : ""));
  }

  // ---------- Liste zeichnen ----------
  function zeichnen() {
    var offen = liste.filter(function (x) { return !x.erledigt; }), fertig = liste.filter(function (x) { return x.erledigt; });
    $("zahl").textContent = liste.length ? offen.length + " offen" : "";
    var h = "";
    if (!liste.length) h = '<div class="leer">Die Liste ist leer.<br>Tippe oben etwas ein oder tippe auf das <b>Mikrofon</b> und sag zum Beispiel<br><b>„Milch, Kaffee und zwei Butter“</b>.</div>';
    var gruppen = {}, folge = [];
    offen.forEach(function (x) { var k = x.laden || ""; if (!gruppen[k]) { gruppen[k] = []; folge.push(k); } gruppen[k].push(x); });
    folge.sort(function (a, b) { return (a === "") - (b === "") || a.localeCompare(b); });
    folge.forEach(function (k) {
      h += '<div class="gruppe"><h2>' + (k ? esc(k) : (folge.length > 1 ? "Noch kein Laden" : "Einkaufsliste")) + "</h2>" + gruppen[k].map(zeile).join("") + "</div>";
    });
    if (fertig.length) h += '<div class="gruppe"><h2>Erledigt <button class="weg" data-aufraeumen>Erledigte löschen</button></h2>' + fertig.map(zeile).join("") + "</div>";
    $("liste").innerHTML = h;
    // Oft gekauft (nicht schon offen auf der Liste)
    var oft = Object.keys(verlauf).map(function (k) { return verlauf[k]; }).filter(function (v) { return v.n >= 2 && !offen.some(function (x) { return SKParser.passt(x.name, v.name); }); })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 10);
    $("oft").innerHTML = oft.map(function (v) { return '<button class="chip" data-oft="' + esc(v.name) + '">+ ' + esc(v.name) + "</button>"; }).join("");
    $("oft").style.display = oft.length ? "flex" : "none";
    var laeden = folge.filter(Boolean);
    $("los").classList.toggle("an", laeden.length > 0);
    $("los").textContent = laeden.length > 1 ? "🚗 Losfahren: " + laeden.join(" → ") : laeden.length ? "🚗 Zu " + laeden[0] + " fahren" : "";
  }
  function zeile(x) {
    var m = mengeText(x);
    return '<div class="zeile' + (x.erledigt ? " fertig" : "") + '" data-id="' + x.id + '"><button class="haken" data-haken>✓</button><div class="txt" data-bearb><div class="name">' +
      (m ? '<span class="menge">' + esc(m) + "</span>" : "") + esc(x.name) + '</div></div><button class="laden" data-ladenwahl>' + esc(x.laden || "Laden?") + "</button></div>";
  }

  $("liste").addEventListener("click", function (e) {
    if (e.target.closest("[data-aufraeumen]")) return ausfuehren("erledigte löschen");
    var z = e.target.closest(".zeile"); if (!z) return;
    var x = liste.filter(function (i) { return i.id === z.dataset.id; })[0]; if (!x) return;
    if (e.target.closest("[data-haken]")) { x.erledigt = !x.erledigt; sichern(); zeichnen(); }
    else if (e.target.closest("[data-ladenwahl]")) ladenWaehlen(x);
    else if (e.target.closest("[data-bearb]")) bearbeiten(x);
  });
  $("oft").addEventListener("click", function (e) { var b = e.target.closest("[data-oft]"); if (b) ausfuehren(b.dataset.oft); });

  function eingeben() { var v = $("neu").value.trim(); if (!v) return; $("neu").value = ""; ausfuehren(v); }
  $("plus").addEventListener("click", eingeben);
  $("neu").addEventListener("keydown", function (e) { if (e.key === "Enter") { eingeben(); $("neu").blur(); } });

  // ---------- Blatt (unten aufklappendes Fenster) ----------
  var blattZu = null;
  function blatt(html, nachher) { $("blatt").innerHTML = html; $("schleier").classList.add("an"); blattZu = nachher || null; }
  function zu() { $("schleier").classList.remove("an"); $("blatt").innerHTML = ""; var f = blattZu; blattZu = null; if (f) f(); }
  $("schleier").addEventListener("click", function (e) { if (e.target === $("schleier")) zu(); });
  function fragen(titel, text, ja, wennJa) {
    blatt("<h3>" + esc(titel) + '</h3><div class="hinweis">' + esc(text) + '</div><div class="reihe"><button class="knopf grau" id="b-nein">Abbrechen</button><button class="knopf" id="b-ja" style="background:var(--rot)">' + esc(ja) + "</button></div>");
    $("b-nein").onclick = zu; $("b-ja").onclick = function () { zu(); wennJa(); };
  }
  function ladenWaehlen(x) {
    var nah = naechsteJeKette(), alle = LADEN_WAHL.slice();
    Object.keys(nah).forEach(function (k) { if (alle.indexOf(k) < 0) alle.push(k); });
    blatt("<h3>Wo kaufst du " + esc(x.name) + '?</h3><div class="wahl" id="b-laeden">' + alle.map(function (n) {
      return '<button data-l="' + esc(n) + '"' + (x.laden === n ? ' class="an"' : "") + ">" + esc(n) + (nah[n] ? " · " + zahlText(Math.round(nah[n].dist * 10) / 10) + " km" : "") + "</button>";
    }).join("") + '<button data-l="">Egal</button></div>');
    $("b-laeden").onclick = function (e) {
      var b = e.target.closest("[data-l]"); if (!b) return;
      x.laden = b.dataset.l; var g = SKParser.grund(x.name); if (verlauf[g]) verlauf[g].laden = x.laden;
      sichern(); zu(); zeichnen();
      var zahl = {}; liste.forEach(function (i) { if (!i.erledigt && i.laden) zahl[i.laden] = 1; });
      if (Object.keys(zahl).length > einst.laeden) toast("Achtung: Das sind jetzt " + Object.keys(zahl).length + " Läden (eingestellt: höchstens " + einst.laeden + ")");
    };
  }
  function bearbeiten(x) {
    blatt("<h3>Ändern</h3>" +
      '<div class="feld" style="background:var(--karte2)"><label>Was</label><input id="b-name" value="' + esc(x.name) + '"></div>' +
      '<div class="reihe" style="margin-top:0"><div class="feld" style="flex:1;background:var(--karte2)"><label>Menge</label><input id="b-menge" inputmode="decimal" value="' + esc(zahlText(x.menge)) + '"></div>' +
      '<div class="feld" style="flex:1;background:var(--karte2)"><label>Einheit</label><input id="b-einh" value="' + esc(x.einheit || "") + '" placeholder="kg, Pck …"></div></div>' +
      '<div class="reihe"><button class="knopf grau" id="b-weg" style="color:var(--rot)">Löschen</button><button class="knopf" id="b-ok">Speichern</button></div>');
    $("b-weg").onclick = function () { liste.splice(liste.indexOf(x), 1); sichern(); zu(); zeichnen(); toast("Gelöscht: " + x.name); };
    $("b-ok").onclick = function () {
      var n = $("b-name").value.trim(); if (n) x.name = n;
      var m = parseFloat($("b-menge").value.replace(",", ".")); x.menge = isNaN(m) ? null : m;
      x.einheit = $("b-einh").value.trim(); sichern(); zu(); zeichnen();
    };
  }

  // ---------- Sprache ----------
  $("mic").addEventListener("click", function () {
    if (APP) return APP.sprechen();
    var R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return toast("Spracheingabe geht nur in der App");
    var r = new R(); r.lang = "de-DE"; r.onresult = function (e) { window.skSprache(e.results[0][0].transcript); }; r.onerror = function () { toast("Nicht verstanden"); }; r.start();
  });
  window.skSprache = function (text, fehler) {
    if (fehler) return toast(fehler);
    if (!text) return;
    ausfuehren(text);
  };

  // ---------- Maerkte in der Naehe ----------
  function abstand(a, b) {
    var R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r;
    var x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function naechsteJeKette() {
    var m = {}; (maerkte.liste || []).forEach(function (x) { if (x.kette && (!m[x.kette] || x.dist < m[x.kette].dist)) m[x.kette] = x; }); return m;
  }
  var sucheLaeuft = false, nachSuche = null;
  function suchen(dann) {
    if (sucheLaeuft) return; sucheLaeuft = true; nachSuche = dann || null;
    $("suchen").innerHTML = '<span class="laedt"></span> Suche läuft …'; $("mstand").textContent = "Standort wird bestimmt …";
    if (APP) APP.standort();
    else if (navigator.geolocation) navigator.geolocation.getCurrentPosition(function (p) { window.skStandort({ lat: p.coords.latitude, lon: p.coords.longitude }); }, function () { window.skStandort(null, "Standort nicht erlaubt"); }, { timeout: 15000 });
    else window.skStandort(null, "Kein Standort");
  }
  function sucheEnde(text) { sucheLaeuft = false; $("suchen").textContent = "📍 Märkte in meiner Nähe suchen"; $("mstand").textContent = text || ""; }
  window.skStandort = function (pos, fehler) {
    if (pos) return marktSuche(pos, "deinem Standort");
    if (einst.ort) {
      $("mstand").textContent = fehler + ". Ich nehme deinen Ort " + einst.ort + " …";
      fetch("https://nominatim.openstreetmap.org/search?format=json&countrycodes=de&limit=1&q=" + encodeURIComponent(einst.ort))
        .then(function (r) { return r.json(); })
        .then(function (j) { if (!j || !j[0]) throw new Error("Ort nicht gefunden"); marktSuche({ lat: +j[0].lat, lon: +j[0].lon }, einst.ort); })
        .catch(function (e) { sucheEnde("Ort nicht gefunden: " + einst.ort); });
      return;
    }
    sucheEnde((fehler || "Standort nicht gefunden") + ". Schalte den Standort ein oder trag in den Einstellungen deinen Ort ein.");
  };
  function overpass(q, nr) {
    var server = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
    return fetch(server[nr], { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) })
      .then(function (r) { if (!r.ok) throw new Error("Server " + r.status); return r.json(); })
      .catch(function (e) { if (nr + 1 < server.length) return overpass(q, nr + 1); throw e; });
  }
  function marktSuche(pos, wo) {
    $("mstand").textContent = "Suche Märkte im Umkreis von " + einst.umkreis + " km …";
    var q = '[out:json][timeout:25];nwr["shop"~"^(supermarket|discount|convenience|chemist)$"](around:' + (einst.umkreis * 1000) + "," + pos.lat + "," + pos.lon + ");out center tags;";
    overpass(q, 0).then(function (j) {
      var l = (j.elements || []).map(function (e) {
        var t = e.tags || {}, lat = e.lat || (e.center && e.center.lat), lon = e.lon || (e.center && e.center.lon);
        var name = t.brand || t.name || "", k = kette(t.brand) || kette(t.name);
        if (!lat || !k && t.shop !== "supermarket" && t.shop !== "discount") return null; // Kioske und Drogerien ohne bekannte Kette weglassen
        return { kette: k ? k.n : "", name: t.name || name || "Supermarkt", lat: lat, lon: lon,
          adresse: [((t["addr:street"] || "") + " " + (t["addr:housenumber"] || "")).trim(), t["addr:city"] || ""].filter(Boolean).join(", "),
          dist: abstand(pos, { lat: lat, lon: lon }) };
      }).filter(Boolean).sort(function (a, b) { return a.dist - b.dist; });
      maerkte = { pos: pos, zeit: Date.now(), liste: l.slice(0, 60) }; speichern("maerkte", maerkte);
      sucheEnde(l.length ? l.length + " Märkte gefunden (rund um " + wo + ")" : "Keine Märkte im Umkreis von " + einst.umkreis + " km gefunden. Stell in den Einstellungen einen größeren Umkreis ein.");
      maerkteZeichnen();
      var f = nachSuche; nachSuche = null; if (f) f();
    }).catch(function (e) { sucheEnde("Die Kartendaten sind gerade nicht erreichbar. Bitte gleich noch einmal versuchen."); nachSuche = null; });
  }
  function logo(x) {
    var k = kette(x.kette || x.name), t = k ? k.n : (x.name || "?");
    return '<div class="logo" style="background:' + (k ? k.f : "#3b4a42") + ";color:" + (k && k.t || "#fff") + '">' + esc(t.length > 7 ? t.slice(0, 6) + "." : t) + "</div>";
  }
  function maerkteZeichnen() {
    var l = maerkte.liste || [];
    if (!l.length) { $("maerkte").innerHTML = '<div class="leer">Noch keine Märkte gesucht.<br>Tippe oben auf <b>Märkte in meiner Nähe suchen</b>.</div>'; return; }
    if (!$("mstand").textContent && maerkte.zeit) $("mstand").textContent = "Gesucht am " + new Date(maerkte.zeit).toLocaleDateString("de-DE") + ". Tippe oben, um neu zu suchen.";
    $("maerkte").innerHTML = l.map(function (x, i) {
      return '<div class="markt">' + logo(x) + '<div class="txt"><div class="n">' + esc(x.name) + '</div><div class="a">' + esc(x.adresse || "Adresse unbekannt") + '</div><div class="d">' +
        zahlText(Math.round(x.dist * 10) / 10) + ' km</div></div><button class="knopf klein" data-hin="' + i + '">Hin</button></div>';
    }).join("");
  }
  $("maerkte").addEventListener("click", function (e) { var b = e.target.closest("[data-hin]"); if (b) navi(maerkte.liste[+b.dataset.hin]); });
  $("suchen").addEventListener("click", function () { suchen(); });

  function navi(x) {
    if (APP) { var r = APP.navigation(JSON.stringify({ lat: x.lat, lon: x.lon, name: x.name })); if (r !== "ok") toast("Navigation ging nicht: " + r); }
    else window.open("https://www.google.com/maps/dir/?api=1&destination=" + x.lat + "," + x.lon, "_blank");
  }
  // Losfahren: Route ueber den naechsten Markt jeder Kette, die auf der Liste vorkommt
  $("los").addEventListener("click", function () {
    var namen = []; liste.forEach(function (x) { if (!x.erledigt && x.laden && namen.indexOf(x.laden) < 0) namen.push(x.laden); });
    if (!namen.length) return;
    var frisch = maerkte.zeit && Date.now() - maerkte.zeit < 6 * 3600 * 1000;
    if (!frisch) { toast("Ich suche erst die Märkte in deiner Nähe …"); return suchen(starten); }
    starten();
    function starten() {
      var nah = naechsteJeKette(), ziele = [], fehlt = [];
      namen.forEach(function (n) { if (nah[n]) ziele.push(nah[n]); else fehlt.push(n); });
      if (!ziele.length) return toast("Kein " + namen.join(" oder ") + " im Umkreis von " + einst.umkreis + " km gefunden");
      // Reihenfolge: immer zum naechstgelegenen noch offenen Markt
      var pos = maerkte.pos, route = [];
      while (ziele.length) { ziele.sort(function (a, b) { return abstand(pos, a) - abstand(pos, b); }); var z = ziele.shift(); route.push(z); pos = z; }
      if (fehlt.length) toast("Nicht in der Nähe gefunden: " + fehlt.join(", "));
      if (route.length === 1) return navi(route[0]);
      if (APP) { var r = APP.navigation(JSON.stringify({ ziele: route.map(function (z) { return { lat: z.lat, lon: z.lon }; }) })); if (r !== "ok") toast("Navigation ging nicht: " + r); }
      else window.open("https://www.google.com/maps/dir/?api=1&destination=" + route[route.length - 1].lat + "," + route[route.length - 1].lon, "_blank");
    }
  });

  // ---------- Einstellungen ----------
  function wahl(id, werte, schl, endung) {
    $(id).innerHTML = werte.map(function (w) { return '<button data-w="' + w + '"' + (einst[schl] === w ? ' class="an"' : "") + ">" + w + endung + "</button>"; }).join("");
    $(id).onclick = function (e) { var b = e.target.closest("[data-w]"); if (!b) return; einst[schl] = +b.dataset.w; speichern("einst", einst); wahl(id, werte, schl, endung); };
  }
  wahl("w-umkreis", [2, 5, 10, 20], "umkreis", " km");
  wahl("w-laeden", [1, 2, 3], "laeden", "");
  $("ort").value = einst.ort || "";
  $("ort").addEventListener("change", function () { einst.ort = $("ort").value.trim(); speichern("einst", einst); });

  // ---------- Seiten ----------
  var seite = "liste";
  function zeige(s) {
    seite = s;
    document.querySelectorAll(".seite").forEach(function (el) { el.classList.toggle("an", el.id === "s-" + s); });
    document.querySelectorAll("nav button").forEach(function (b) { b.classList.toggle("an", b.dataset.s === s); });
    $("mic").style.display = s === "liste" ? "flex" : "none";
    if (s === "maerkte") maerkteZeichnen();
    window.scrollTo(0, 0);
  }
  document.querySelector("nav").addEventListener("click", function (e) { var b = e.target.closest("[data-s]"); if (b) zeige(b.dataset.s); });
  window.skZurueck = function () {
    if ($("schleier").classList.contains("an")) return zu();
    if (seite !== "liste") return zeige("liste");
    if (APP) APP.beenden();
  };

  // ---------- Update ----------
  var meineVersion = APP ? APP.version() : 0, updUrl = "";
  $("ver").textContent = APP ? "SparKorb, Version " + meineVersion : "SparKorb (Browser)";
  function updatePruefen(laut) {
    if (!APP) return laut && toast("Updates gibt es nur in der App");
    fetch("https://api.github.com/repos/" + REPO + "/releases/latest", { headers: { Accept: "application/vnd.github+json" } })
      .then(function (r) { if (!r.ok) throw new Error("GitHub " + r.status); return r.json(); })
      .then(function (j) {
        var n = +String(j.tag_name || "").replace(/\D/g, ""), a = (j.assets || []).filter(function (x) { return /\.apk$/i.test(x.name); })[0];
        if (n && a && n > meineVersion) { updUrl = a.browser_download_url; $("updtext").textContent = "Neue Version " + n + " ist da."; $("upd").classList.add("an"); }
        else if (laut) toast("Du hast die neueste Version");
      }).catch(function () { if (laut) toast("Update-Prüfung ging gerade nicht"); });
  }
  $("updgo").addEventListener("click", function () { if (updUrl) { APP.updateLaden(updUrl); } });
  $("updnein").addEventListener("click", function () { $("upd").classList.remove("an"); });
  $("updsuchen").addEventListener("click", function () { updatePruefen(true); });
  window.skUpdateStand = function (s) {
    if (s === "erlauben") toast("Bitte „Installieren erlauben“ einschalten, zurückkommen und nochmal auf Laden tippen");
    else if (s === "laedt") { $("updtext").textContent = "Update wird geladen …"; }
    else if (s === "installieren") { $("upd").classList.remove("an"); }
    else if (s === "fehler") toast("Update konnte nicht geladen werden");
  };

  zeichnen();
  setTimeout(function () { updatePruefen(false); }, 1500);
})();
