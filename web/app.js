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
  var einst = laden("einst", { umkreis: 20, laeden: 2, ort: "" });
  if (!einst.v2) { einst.umkreis = 20; einst.v2 = 1; speichern("einst", einst); } // Version 2: bis 20 km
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
          liste.push({ id: neueId(), name: s.name, menge: s.menge, einheit: s.einheit, erledigt: false });
          namen.push((mengeText(s) ? mengeText(s) + " " : "") + s.name);
        }
        var g = SKParser.grund(s.name); verlauf[g] = verlauf[g] || { n: 0, name: s.name }; verlauf[g].n++; verlauf[g].name = s.name;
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
    if (offen.length) h += '<div class="gruppe"><h2>Einkaufsliste</h2>' + offen.map(zeile).join("") + "</div>";
    if (fertig.length) h += '<div class="gruppe"><h2>Erledigt <button class="weg" data-aufraeumen>Erledigte löschen</button></h2>' + fertig.map(zeile).join("") + "</div>";
    $("liste").innerHTML = h;
    // Oft gekauft (nicht schon offen auf der Liste)
    var oft = Object.keys(verlauf).map(function (k) { return verlauf[k]; }).filter(function (v) { return v.n >= 2 && !offen.some(function (x) { return SKParser.passt(x.name, v.name); }); })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 10);
    $("oft").innerHTML = oft.map(function (v) { return '<button class="chip" data-oft="' + esc(v.name) + '">+ ' + esc(v.name) + "</button>"; }).join("");
    $("oft").style.display = oft.length ? "flex" : "none";
    $("los").classList.toggle("an", offen.length > 0);
  }
  function zeile(x) {
    var m = mengeText(x);
    return '<div class="zeile' + (x.erledigt ? " fertig" : "") + '" data-id="' + x.id + '"><button class="haken" data-haken>✓</button><div class="txt" data-bearb><div class="name">' +
      (m ? '<span class="menge">' + esc(m) + "</span>" : "") + esc(x.name) + "</div></div></div>";
  }

  $("liste").addEventListener("click", function (e) {
    if (e.target.closest("[data-aufraeumen]")) return ausfuehren("erledigte löschen");
    var z = e.target.closest(".zeile"); if (!z) return;
    var x = liste.filter(function (i) { return i.id === z.dataset.id; })[0]; if (!x) return;
    if (e.target.closest("[data-haken]")) { x.erledigt = !x.erledigt; sichern(); zeichnen(); }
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
  var sucheLaeuft = false, nachSuche = null, nachFehler = null;
  function suchen(dann, fehler) {
    nachSuche = dann || null; nachFehler = fehler || null;
    if (sucheLaeuft) return; sucheLaeuft = true;
    $("suchen").innerHTML = '<span class="laedt"></span> Suche läuft …'; $("mstand").textContent = "Standort wird bestimmt …";
    if (APP) APP.standort();
    else if (navigator.geolocation) navigator.geolocation.getCurrentPosition(function (p) { window.skStandort({ lat: p.coords.latitude, lon: p.coords.longitude }); }, function () { window.skStandort(null, "Standort nicht erlaubt"); }, { timeout: 15000 });
    else window.skStandort(null, "Kein Standort");
  }
  function sucheEnde(text, gut) {
    sucheLaeuft = false; $("suchen").textContent = "📍 Märkte in meiner Nähe suchen"; $("mstand").textContent = text || "";
    if (!gut && nachFehler) { var f = nachFehler; nachFehler = null; nachSuche = null; f(text); }
  }
  window.skStandort = function (pos, fehler) {
    if (pos) return marktSuche(pos, "deinem Standort");
    if (losLaeuft) stand("Standort nicht gefunden, ich nehme deinen Ort …");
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
  // Kartendienste: jeder hat 20 Sekunden, sonst kommt der naechste dran
  function overpass(q, nr) {
    var server = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
    var ab = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ab) ab.abort(); }, 20000);
    if (nr) $("mstand").textContent = "Kartendienst " + (nr + 1) + " von " + server.length + " wird gefragt …";
    if (losLaeuft) stand(nr ? "Suche Märkte … (Kartendienst " + (nr + 1) + " von " + server.length + ")" : "Suche Märkte im Umkreis von " + einst.umkreis + " km …");
    return fetch(server[nr], { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q), signal: ab ? ab.signal : undefined })
      .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error("Server " + r.status); return r.json(); })
      .catch(function (e) { clearTimeout(t); if (nr + 1 < server.length) return overpass(q, nr + 1); throw e; });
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
      maerkte = { pos: pos, zeit: Date.now(), umkreis: einst.umkreis, liste: l.slice(0, 80) }; speichern("maerkte", maerkte);
      nachFehler = null;
      sucheEnde(l.length ? l.length + " Märkte gefunden (rund um " + wo + ")" : "Keine Märkte im Umkreis von " + einst.umkreis + " km gefunden. Stell in den Einstellungen einen größeren Umkreis ein.", true);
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
  // ---------- Los: Prospekte durchblaettern und Einkaufsplan ----------
  var AW = window.SKAngebote, PROSPEKT_KETTEN = ["Aldi", "Lidl", "Penny"];
  var QUELLE = { penny: "https://www.penny.de/angebote", lidl: "https://www.lidl.de/c/online-prospekte/s10005610", aldi: "https://www.aldi-nord.de/prospekte/aldi-aktuell.html",
    lidlApi: "https://endpoints.leaflets.schwarz/v4/flyer?region_id=0&region_code=0&flyer_identifier=" };
  var rufNr = 0, warten = {};
  window.skAntwort = function (id, r) { var f = warten[id]; delete warten[id]; if (f) f(r); };
  function bruecke(art, url, sek) {
    return new Promise(function (ok, nein) {
      var id = "r" + (++rufNr), t = setTimeout(function () { delete warten[id]; nein(new Error("Zeit abgelaufen")); }, (sek || 45) * 1000);
      warten[id] = function (r) { clearTimeout(t); if (r && r.ok) ok(r); else nein(new Error(r && r.fehler || "Fehler")); };
      APP[art](id, url);
    });
  }
  function holen(url) { return bruecke("holen", url, 30).then(function (r) { return r.text; }); }

  // Prospekte einmal am Tag neu holen
  function prospekte(erlaubt) {
    var tag = AW.heute(), c = laden("prosp", null);
    if (c && c.tag === tag && (!c.fehler.length || Date.now() - (c.zeit || 0) < 3600 * 1000)) return Promise.resolve(c);
    var e = { tag: tag, zeit: Date.now(), penny: [], lidl: { seiten: [], angebote: [] }, aldi: [], fehler: [] };
    var los = [];
    if (erlaubt.indexOf("Penny") >= 0) los.push(holen(QUELLE.penny).then(function (h) { e.penny = AW.pennyLesen(h, tag); if (!e.penny.length) throw 0; }).catch(function () { e.fehler.push("Penny"); }));
    if (erlaubt.indexOf("Aldi") >= 0) los.push(holen(QUELLE.aldi).then(function (h) {
      e.aldi = AW.aldiSeiten(h); if (!e.aldi.length) throw 0;
      // Ist der Prospekt wirklich noch da? (Aldi nimmt ihn am Wochenende vom Server, bevor der neue online ist)
      if (APP.bild) return bruecke("bild", e.aldi[0].bild, 60).catch(function () { e.aldi = []; e.fehler.push("Aldi (alter Prospekt abgelaufen, der neue ist noch nicht online)"); });
    }).catch(function () { e.fehler.push("Aldi"); }));
    if (erlaubt.indexOf("Lidl") >= 0) los.push(holen(QUELLE.lidl).then(function (h) {
      return Promise.all(AW.lidlProspekte(h, tag).slice(0, 4).map(function (p) {
        return holen(QUELLE.lidlApi + encodeURIComponent(p.id)).then(function (t) {
          var f = AW.lidlFlyer(JSON.parse(t), p); e.lidl.seiten = e.lidl.seiten.concat(f.seiten); e.lidl.angebote = e.lidl.angebote.concat(f.angebote);
        }).catch(function () {});
      }));
    }).then(function () { if (!e.lidl.seiten.length) throw 0; }).catch(function () { e.fehler.push("Lidl"); }));
    return Promise.all(los).then(function () { speichern("prosp", e); return e; });
  }

  // Texterkennung, pro Bild gemerkt (Prospekte gelten eine Woche)
  var ocrSpeicher = laden("ocr", {});
  function lesen(url) {
    if (ocrSpeicher[url]) return Promise.resolve(ocrSpeicher[url]);
    return bruecke("lesen", url, 60).then(function (r) { var o = { w: r.w, h: r.h, z: r.z }; ocrSpeicher[url] = o; return o; });
  }
  function ocrAufraeumen(p) {
    var gueltig = {}; p.aldi.concat(p.lidl.seiten).forEach(function (s) { gueltig[s.bild] = 1; });
    Object.keys(ocrSpeicher).forEach(function (k) { if (!gueltig[k]) delete ocrSpeicher[k]; });
    speichern("ocr", ocrSpeicher);
  }

  var losLaeuft = false;
  function stand(t, unten) { $("plan").innerHTML = '<div class="leer"><span class="laedt"></span><br>' + esc(t) + (unten ? '<br><small>' + esc(unten) + "</small>" : "") + "</div>"; }
  function losFehler(t) { losLaeuft = false; $("plan").innerHTML = '<div class="leer">' + esc(t) + '<br><br><button class="knopf" id="nochmal">Nochmal versuchen</button></div>'; $("nochmal").onclick = losGehen; }

  function losGehen() {
    if (losLaeuft) return zeige("plan");
    var sachen = liste.filter(function (x) { return !x.erledigt; });
    if (!sachen.length) return toast("Die Liste ist leer");
    if (!APP) return toast("Die Prospekte gibt es nur in der App");
    losLaeuft = true; zeige("plan"); stand("Bestimme deinen Standort …");
    var frisch = maerkte.zeit && Date.now() - maerkte.zeit < 3 * 3600 * 1000 && maerkte.umkreis === einst.umkreis && (maerkte.liste || []).length;
    if (frisch) losWeiter(sachen); else suchen(function () { losWeiter(sachen); }, losFehler);
  }

  function losWeiter(sachen) {
    var nah = naechsteJeKette(), erlaubt = PROSPEKT_KETTEN.filter(function (k) { return nah[k]; });
    if (!erlaubt.length) return losFehler("Im Umkreis von " + einst.umkreis + " km gibt es kein Aldi, Lidl oder Penny.");
    stand("Hole die Prospekte von " + erlaubt.join(", ") + " …");
    var p, angebote = {};
    sachen.forEach(function (s) { angebote[s.id] = []; });
    function dazu(s, a) { if (a.guete >= 2) angebote[s.id].push(a); }
    prospekte(erlaubt).then(function (x) {
      p = x;
      // Penny und Lidl-Produkte: Name vergleichen
      p.penny.concat(p.lidl.angebote).forEach(function (a) {
        if (a.kette === "Lidl" && a.seite) { var sw = p.lidl.seiten.filter(function (q) { return q.bild === a.seite.bild; })[0]; if (sw) { a.seite.w = sw.w; a.seite.h = sw.h; } }
        sachen.forEach(function (s) { var g = AW.treffer(s.name, a.name, true); if (g) dazu(s, Object.assign({}, a, { guete: g })); });
      });
      // Seiten zum Lesen: Lidl nur passende Seiten (Stichworte), Aldi alle
      var seiten = [];
      p.lidl.seiten.forEach(function (q) { if (sachen.some(function (s) { return q.worte.indexOf(SKParser.grund(s.name.split(" ").pop())) >= 0; })) seiten.push(q); });
      seiten = seiten.concat(p.aldi);
      var fehlLesen = {};
      var neu = seiten.filter(function (q) { return !ocrSpeicher[q.bild]; }).length, i = 0;
      function naechste() {
        if (i >= seiten.length) return Promise.resolve();
        var q = seiten[i++];
        if (fehlLesen[q.kette] >= 3) return naechste(); // Texterkennung klappt bei dieser Kette nicht: nicht ewig weiterprobieren
        stand("Blättere im " + q.kette + "-Prospekt: Seite " + q.nr + " (" + i + " von " + seiten.length + ")",
          neu > 5 ? "Beim ersten Mal pro Woche dauert das etwas, danach geht es schnell." : "");
        return lesen(q.bild).then(function (o) {
          sachen.forEach(function (s) {
            AW.stelleSuchen(o, s.name).forEach(function (t) {
              dazu(s, { kette: q.kette, name: t.name, preis: t.preis, guete: t.guete, bis: q.bis || "", seite: { bild: q.bild, nr: q.nr, box: t.box, w: o.w, h: o.h } });
            });
          });
          fehlLesen[q.kette] = 0;
        }).catch(function () { fehlLesen[q.kette] = (fehlLesen[q.kette] || 0) + 1; if (fehlLesen[q.kette] >= 3) p.fehler.push(q.kette + " (Seiten nicht lesbar)"); }).then(naechste);
      }
      return naechste();
    }).then(function () {
      ocrAufraeumen(p);
      losLaeuft = false;
      letzterLauf = { sachen: sachen, angebote: angebote, erlaubt: erlaubt, fehler: p.fehler, nah: nah };
      neuPlanen();
    }).catch(function (e) { losFehler("Das hat nicht geklappt: " + (e && e.message || e)); });
  }

  var letzterPlan = null, letzterLauf = null;
  // "Passt nicht": falsche Treffer eine Woche lang ausblenden
  var weg = laden("weg", {});
  (function () { var grenze = Date.now() - 8 * 24 * 3600 * 1000; Object.keys(weg).forEach(function (k) { if (weg[k] < grenze) delete weg[k]; }); speichern("weg", weg); })();
  function wegSchluessel(s, a) {
    return SKParser.grund(s.name) + "|" + a.kette + "|" + (a.seite ? a.seite.bild + "#" + Math.round(a.seite.box.x * 100) + "," + Math.round(a.seite.box.y * 100) : a.name);
  }
  function neuPlanen() {
    var L = letzterLauf, gefiltert = {};
    L.sachen.forEach(function (s) { gefiltert[s.id] = (L.angebote[s.id] || []).filter(function (a) { return !weg[wegSchluessel(s, a)]; }); });
    planZeigen(AW.plan(L.sachen, gefiltert, L.erlaubt, einst.laeden), L.fehler, L.nah);
  }
  // Prospektbilder ueber das Handy laden (dort gemerkt), sonst direkt aus dem Internet
  var lokal = {};
  function bildLaden(img) {
    var url = img.getAttribute("data-bild"); if (!url) return;
    if (lokal[url]) { img.src = lokal[url]; return; }
    if (!APP || !APP.bild) { img.src = url; return; }
    bruecke("bild", url, 60).then(function (r) { lokal[url] = r.pfad; img.src = r.pfad; })
      .catch(function () { img.src = url; img.onerror = function () { var c = img.closest(".crop,.ganz"); if (c) c.classList.add("kaputt"); }; });
  }
  function bilderLaden(wo) { wo.querySelectorAll("img[data-bild]").forEach(bildLaden); }
  function preisText(x) { return x == null ? "" : x.toFixed(2).replace(".", ",") + " €"; }
  function ausschnitt(a, nr) {
    if (!a.seite) return a.bild ? '<img class="foto" src="' + esc(a.bild) + '" alt="">' : "";
    var b = a.seite.box, W = a.seite.w || 1000, H = a.seite.h || 1400;
    return '<div class="crop" data-seite="' + nr + '" style="aspect-ratio:' + (b.w * W / (b.h * H)).toFixed(3) + '"><img data-bild="' + esc(a.seite.bild) + '" style="width:' + (100 / b.w).toFixed(2) + "%;left:" + (-b.x / b.w * 100).toFixed(2) + "%;top:" + (-b.y / b.h * 100).toFixed(2) + '%" alt=""></div>';
  }
  function reihenfolge(ketten, nah) {
    var pos = maerkte.pos, rest = ketten.slice(), out = [];
    while (rest.length) {
      rest.sort(function (a, b) { return abstand(pos, nah[a]) - abstand(pos, nah[b]); });
      var k = rest.shift(); out.push(k); pos = nah[k];
    }
    return out;
  }
  function planZeigen(r, fehler, nah) {
    var ketten = reihenfolge(Object.keys(r.laeden), nah), alle = [];
    var zuSache = [];
    letzterPlan = { ketten: ketten, nah: nah, eintraege: alle, sachen: zuSache };
    var h = '<h2 class="ptitel">Dein Einkaufsplan</h2>';
    if (ketten.length) {
      h += '<div class="psumme">' + ketten.length + (ketten.length > 1 ? " Läden" : " Laden") + (r.summe ? " · zusammen " + (r.unvollstaendig ? "mindestens " : "ca. ") + preisText(r.summe) : "") + "</div>";
      h += '<button class="knopf breit" id="route">🚗 Route starten: ' + esc(ketten.join(" → ")) + "</button>";
    }
    ketten.forEach(function (k) {
      var m = nah[k];
      h += '<div class="pladen"><div class="markt">' + logo(m) + '<div class="txt"><div class="n">' + esc(k) + '</div><div class="a">' + esc(m.adresse || m.name) + '</div><div class="d">' +
        zahlText(Math.round(m.dist * 10) / 10) + ' km</div></div><button class="knopf klein" data-phin="' + esc(k) + '">Hin</button></div>';
      r.laeden[k].forEach(function (e) {
        var a = e.angebot, nr = alle.length; alle.push(a); zuSache.push(e.sache);
        h += '<div class="pk"><div class="pkopf"><b>' + esc(e.sache.name) + '</b><span class="ppreis">' + (a.preis != null ? preisText(a.preis) : "Preis im Bild") + "</span></div>" +
          '<div class="pname"><span class="pbei">bei ' + esc(k) + "</span> " + esc(a.name) + (a.seite ? " · Seite " + a.seite.nr : "") + "</div>" + ausschnitt(a, nr) + '<button class="pweg" data-weg="' + nr + '">✕ Passt nicht</button></div>';
      });
      h += "</div>";
    });
    if (r.ohne.length) h += '<div class="pohne"><b>Kein Angebot diese Woche:</b><br>' + r.ohne.map(function (s) { return esc(s.name); }).join(", ") + "<br><small>Kauf das einfach in einem der Läden mit.</small></div>";
    if (fehler && fehler.length) h += '<div class="hinweis">Nicht erreichbar: ' + esc(fehler.join(", ")) + ". Diese Prospekte fehlen im Plan.</div>";
    h += '<div class="hinweis">Norma, Netto, Kaufland, Rewe und Edeka kommen in einer späteren Version.</div>';
    $("plan").innerHTML = h;
    bilderLaden($("plan"));
    if ($("route")) $("route").onclick = function () {
      var z = ketten.map(function (k) { return { lat: nah[k].lat, lon: nah[k].lon, name: k }; });
      if (z.length === 1) return navi(nah[ketten[0]]);
      var res = APP.navigation(JSON.stringify({ ziele: z })); if (res !== "ok") toast("Navigation ging nicht: " + res);
    };
  }
  $("plan").addEventListener("click", function (e) {
    var b = e.target.closest("[data-phin]"); if (b && letzterPlan) return navi(letzterPlan.nah[b.dataset.phin]);
    var w = e.target.closest("[data-weg]");
    if (w && letzterPlan && letzterLauf) {
      var nrW = +w.dataset.weg, sW = letzterPlan.sachen[nrW];
      weg[wegSchluessel(sW, letzterPlan.eintraege[nrW])] = Date.now(); speichern("weg", weg);
      var y = window.scrollY; neuPlanen(); window.scrollTo(0, y);
      return toast("Weg damit. Plan für " + sW.name + " neu gerechnet");
    }
    var c = e.target.closest("[data-seite]"); if (!c || !letzterPlan) return;
    var a = letzterPlan.eintraege[+c.dataset.seite], x = a.seite.box;
    blatt("<h3>" + esc(a.kette) + "-Prospekt, Seite " + a.seite.nr + '</h3><div class="ganz"><img data-bild="' + esc(a.seite.bild) + '" alt=""><div class="mark" style="left:' + x.x * 100 + "%;top:" + x.y * 100 + "%;width:" + x.w * 100 + "%;height:" + x.h * 100 + '%"></div></div><button class="knopf breit grau" id="b-zu">Schließen</button>');
    $("b-zu").onclick = zu; bilderLaden($("blatt"));
  });
  $("los").addEventListener("click", losGehen);

  // ---------- Einstellungen ----------
  function wahl(id, werte, schl, endung) {
    $(id).innerHTML = werte.map(function (w) { return '<button data-w="' + w + '"' + (einst[schl] === w ? ' class="an"' : "") + ">" + w + endung + "</button>"; }).join("");
    $(id).onclick = function (e) { var b = e.target.closest("[data-w]"); if (!b) return; einst[schl] = +b.dataset.w; speichern("einst", einst); wahl(id, werte, schl, endung); };
  }
  wahl("w-umkreis", [5, 10, 15, 20], "umkreis", " km");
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
