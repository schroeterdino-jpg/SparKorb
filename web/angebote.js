// SparKorb: Angebote der Woche aus den Prospekten holen, durchsuchen und den guenstigsten Laden finden.
// Penny: Angebotsliste mit Foto und Preis. Lidl und Aldi: Prospektseiten, gelesen mit der Texterkennung des Handys.
(function (g) {
  "use strict";
  var P = g.SKParser || (typeof require !== "undefined" ? require("./parser.js") : null);

  // ---------- Hilfen ----------
  function heute() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function ent(s) { return String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x?[0-9a-f]+;/gi, function (e) { var n = /x/i.test(e) ? parseInt(e.slice(3, -1), 16) : parseInt(e.slice(2, -1), 10); return isNaN(n) ? e : String.fromCharCode(n); }).replace(/­/g, ""); }
  function woerter(t) { return String(t || "").split(/[^A-Za-zÄÖÜäöüß0-9]+/).filter(Boolean); }

  // Wie gut passt ein Angebotstext zu einer Sache auf der Liste? 3 = genau, 2 = zusammengesetzt ("Vollmilch"), 1 = beginnt damit ("Milchreis"), 0 = nein
  var EINHEIT = /^(kg|g|gr|l|ml|cl|st|stk|stueck|je|ca|pro|pack|packung|beutel|dose|flasche|glas|becher|netz|schale|bund|x)$/;
  var TRAEGER = /(pizza|pinsa|flammkuchen|baguette|brot|broetchen|sandwich|toast|wrap|burger|snack|chip|eis|joghurt|sauce|sosse|suppe|keks|riegel|schnitte|tortellini|tortelloni|ravioli|salat|aufstrich|bonbon|schokolade|lasagne|quiche|strudel|kuchen|torte)$/;
  function treffer(sache, text, istName) {
    var ws = woerter(sache).map(P.grund).filter(function (x) { return x.length >= 2; });
    if (!ws.length) return 0;
    var roh = woerter(String(text || "").replace(/([A-Za-zÄÖÜäöüß])-(?=[A-Za-zÄÖÜäöüß])/g, "$1"));
    var haupt = ws[ws.length - 1], beste = 0, tw = roh.map(P.grund), sacheRoh = woerter(sache).pop() || "";
    tw.forEach(function (w, i) {
      if (!w) return;
      if (w === haupt) {
        var g = 3;
        if (roh[i].length - sacheRoh.length >= 2 && !/^eier$/i.test(roh[i])) g = 1; // "Reisen" ist kein "Reis"
        if (/^(mit|ohne|und|auf|aus|nach|plus)$/.test(tw[i - 1] || "") || /^(mit|ohne|aus|nach)$/.test(tw[i - 2] || "")) g = 1; // "Rama mit Butter", "aus feinster Butter"
        else if (tw[i + 1] === "oder" || tw[i - 1] === "oder" || /sorte|z ?b\b/.test(tw.join(" "))) g = 1; // "Sorten, z. B. Salami oder Drei Käse"
        else if (tw.slice(0, i).some(function (x) { return TRAEGER.test(x); })) g = 1; // "Pinsa Salami", "Pizza Salami" ist keine Salami
        else if (istName && tw.slice(i + 1).some(function (x) { return /^[a-z]{3,}$/.test(x) && !EINHEIT.test(x); })) g = 2; // "Orange Spritz", "Butter Kekse"
        beste = Math.max(beste, g);
      }
      else if (haupt.length >= 4 && w.length >= haupt.length + 3 && w.slice(-haupt.length) === haupt) beste = Math.max(beste, i > 0 && /^(mit|ohne|und|auf)$/.test(tw[i - 1]) || tw.slice(0, i).some(function (x) { return TRAEGER.test(x); }) ? 1 : 2);
      else if (haupt.length >= 4 && w.indexOf(haupt) === 0) beste = Math.max(beste, 1);
    });
    if (beste && ws.length > 1) { // "frische Milch": die anderen Woerter sollen moeglichst auch vorkommen
      var rest = ws.slice(0, -1).filter(function (x) { return tw.some(function (w) { return w.indexOf(x) >= 0; }); }).length;
      if (!rest) beste = Math.min(beste, 1); // "Instant Kaffee": normaler Kaffee zaehlt nicht
    }
    return beste;
  }

  // ---------- Penny: Angebotsliste (schema.org) ----------
  function pennyLesen(html, tag) {
    tag = tag || heute();
    var out = [], gesehen = {}, re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, m;
    while ((m = re.exec(html))) {
      var j; try { j = JSON.parse(m[1]); } catch (e) { continue; }
      (j["@graph"] || [j]).forEach(function (gr) {
        (gr.itemListElement || []).forEach(function (li) {
          var it = li.item || {}, of = it.offers || {};
          if (it["@type"] !== "Product" || !of.price) return;
          if (of.validFrom && of.validFrom > tag) return;
          if (of.validThrough && of.validThrough < tag) return;
          var key = it["@id"] || it.name; if (gesehen[key]) return; gesehen[key] = 1;
          out.push({ kette: "Penny", name: ent(it.name), info: ent(it.description || ""), preis: +of.price, bild: it.image || "", link: it.url || "",
            bis: of.validThrough || "" });
        });
      });
    }
    return out;
  }

  // ---------- Lidl: Prospekt-Uebersicht und Prospekt ----------
  function lidlProspekte(html, tag) {
    tag = tag || heute();
    var re = /\/l\/prospekte\/(aktionsprospekt-(\d\d)-(\d\d)-(\d{4})-(\d\d)-(\d\d)-(\d{4})-[a-z0-9]+)\//g, m, l = [], gesehen = {};
    while ((m = re.exec(html))) {
      if (gesehen[m[1]]) continue; gesehen[m[1]] = 1;
      l.push({ id: m[1], von: m[4] + "-" + m[3] + "-" + m[2], bis: m[7] + "-" + m[6] + "-" + m[5] });
    }
    var jetzt = l.filter(function (p) { return p.von <= tag && p.bis >= tag; });
    if (jetzt.length) return jetzt;
    var bald = l.filter(function (p) { return p.von > tag; }).sort(function (a, b) { return a.von < b.von ? -1 : 1; });
    return bald.slice(0, 1);
  }
  function lidlFlyer(j, prosp) {
    var f = j.flyer || j, prod = f.products || {}, seiten = [], angebote = [];
    (f.pages || []).forEach(function (pg) {
      var s = { kette: "Lidl", nr: pg.number, bild: pg.zoom || pg.image, klein: pg.image || pg.zoom, w: pg.width, h: pg.height, worte: P.grund(ent(pg.keyWords || "")), bis: prosp && prosp.bis || "" };
      seiten.push(s);
      (pg.links || []).forEach(function (ln) {
        if (ln.displayType !== "product" || !ln.productDetails) return;
        var p = prod[ln.id] || prod[ln.productDetails.productId] || {};
        if (!p.price) return;
        angebote.push({ kette: "Lidl", name: ent(p.title || ln.title), info: "", preis: +p.price, link: p.url || "", bis: s.bis,
          seite: { bild: s.bild, nr: s.nr, box: groesser({ x: ln.left / 100, y: ln.top / 100, w: ln.width / 100, h: ln.height / 100 }) } });
      });
    });
    return { seiten: seiten, angebote: angebote };
  }

  function groesser(b) { // Ausschnitt um eine Stelle herum, mindestens ein gutes Drittel der Seite breit
    var w = Math.max(b.w + 0.16, 0.55), h = Math.max(b.h + 0.12, 0.3), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    var x = Math.min(Math.max(0, cx - w / 2), 1 - w), y = Math.min(Math.max(0, cy - h * 0.6), 1 - h);
    return { x: Math.max(0, x), y: Math.max(0, y), w: Math.min(1, w), h: Math.min(1, h) };
  }

  // ---------- Aldi Nord: Prospektseiten (iPaper) ----------
  function aldiSeiten(html) {
    var m = html.match(/https:\/\/ipaper\.ipapercms\.dk\/aldi-nord\/aldi-aktuell\/\d+\/[^\/"'\\\s]+\//);
    if (!m) return [];
    var basis = m[0], max = 0, re = /PageNumber=(\d+)/g, n;
    while ((n = re.exec(html))) max = Math.max(max, +n[1]);
    var l = [];
    for (var i = 1; i <= max; i++) l.push({ kette: "Aldi", nr: i, bild: basis + "Image.ashx?PageNumber=" + i + "&ImageType=Zoom", klein: basis + "Image.ashx?PageNumber=" + i + "&ImageType=Normal" });
    return l;
  }

  // ---------- Texterkennung auswerten: Preis und Ausschnitt finden ----------
  // ocr = {w, h, z: [[text, x, y, w, h], ...]} (Zeilen mit Lage in Bildpunkten)
  function preisAus(text) {
    var t = String(text).replace(/\s+/g, " ").replace(/^[‘’“”'"°^*•|]+|[‘’“”'"°^*•|]+$/g, "").trim(), m;
    if ((m = t.match(/^(?:€\s*)?(\d{1,3})\s?[.,]\s?(\d{2})\s*€?$/))) return +(m[1] + "." + m[2]);
    if ((m = t.match(/^(\d{1,3}) (\d{2})$/))) return +(m[1] + "." + m[2]);
    if ((m = t.match(/^(\d{1,3})[.,]-$/))) return +m[1];
    if ((m = t.match(/^[.,-]?[.,](\d{2})$/))) return +("0." + m[1]);
    return null;
  }
  function stelleSuchen(ocr, sache) {
    var z0 = ocr.z || [], W = ocr.w || 1, H = ocr.h || 1, out = [];
    var z = z0.map(function (l) {
      if (!/[A-Za-zÄÖÜäöüß]-\s*$/.test(l[0])) return l;
      var u = z0.filter(function (v) { return v !== l && v[2] > l[2] && v[2] - (l[2] + l[4]) < l[4] * 1.2 && v[1] < l[1] + l[3] && v[1] + v[3] > l[1]; })
        .sort(function (a, b) { return a[2] - b[2]; })[0];
      var w1 = u && String(u[0]).trim().split(/\s+/)[0];
      return w1 ? [String(l[0]).replace(/-\s*$/, "") + w1].concat(l.slice(1)) : l;
    });
    var hoehen = z.map(function (l) { return l[4]; }).sort(function (a, b) { return a - b; });
    var mittel = hoehen.length ? hoehen[Math.floor(hoehen.length / 2)] : 10;
    // Preis-Kandidaten
    var preise = [];
    z.forEach(function (l) {
      if (/=|\(|kg|100 ?g|1 ?l\b|statt|UVP/i.test(l[0])) return; // Grundpreise und Streichpreise
      var p = preisAus(l[0]);
      if (p === null && l[4] > mittel * 1.6) { // grosse Preisziffern, Cent hochgestellt: "119" = 1,19 / "99" = 0,99
        var roh = String(l[0]).replace(/[‘’“”'"°^*•|\s]+/g, ""), m3;
        if ((m3 = roh.match(/^(\d)(\d{2})$/))) p = +(m3[1] + "." + m3[2]);
        else if ((m3 = roh.match(/^[-–.]*(\d{2})$/))) p = +("0." + m3[1]);
      }
      if (p !== null && p < 1 && z.some(function (o) { return o !== l && /%/.test(o[0]) && Math.abs((o[2] + o[4] / 2) - (l[2] + l[4] / 2)) < l[4] && o[1] >= l[1] && o[1] - (l[1] + l[3]) < l[4]; })) p = null; // "33 %"
      if (p !== null && /%/.test(l[0])) p = null;
      if (p !== null && p > 0 && p < 500) preise.push({ p: p, x: l[1], y: l[2], w: l[3], h: l[4] });
    });
    // Zeilen, in denen ein laengeres Wort mit der Sache beginnt ("Milchreis", "Milchschnitte")
    var anders = z.filter(function (l) { return treffer(sache, l[0]) === 1; });
    z.forEach(function (l) {
      var s = treffer(sache, l[0]);
      if (!s) return;
      var cx = l[1] + l[3] / 2, cy = l[2] + l[4] / 2, best = null, bw = 0;
      // Kleingedrucktes unter einem groesseren Produktnamen (Beschreibung, Zutaten, Sorten) zaehlt nicht
      if (s >= 2 && z.some(function (o) {
        return o !== l && o[4] >= l[4] * 1.4 && /[A-Za-zÄÖÜäöüß]{4,}/.test(o[0]) && !/%|aktion|spare|preis|stück|stueck|neu\b|xxl/i.test(o[0]) &&
          o[2] < l[2] && l[2] - o[2] < H * 0.12 && o[1] < l[1] + l[3] && o[1] + o[3] > l[1];
      })) s = 1;
      // Zeile direkt darueber nennt Sorten ("Versch. Sorten, z. B.") -> nur eine Sorte, nicht das Produkt
      if (s >= 2 && z.some(function (o) { return o !== l && o[2] < l[2] && l[2] - (o[2] + o[4]) < l[4] * 1.5 && o[1] < l[1] + l[3] && o[1] + o[3] > l[1] && /sorten|z\.\s?b\.?\s*$/i.test(o[0]); })) s = 1;
      // "Milch" auf der Packung neben "Müller Milchreis" ist keine Milch
      if (s >= 2 && anders.some(function (a) { return Math.abs((a[1] + a[3] / 2 - cx) / W) < 0.4 && Math.abs((a[2] + a[4] / 2 - cy) / H) < 0.15; })) s = 1;
      // "Milch" / "Reis" auf zwei Zeilen untereinander, und "Milchreis" steht auf der Seite
      if (s >= 2) z.forEach(function (u) {
        if (u === l || u[2] < l[2] || u[2] - (l[2] + l[4]) > l[4] * 1.5 || u[1] > l[1] + l[3] || u[1] + u[3] < l[1]) return;
        var w1 = woerter(u[0])[0]; if (!w1) return;
        var zus = P.grund(woerter(l[0]).pop() + w1);
        if (z.some(function (v) { return woerter(v[0]).some(function (w) { return P.grund(w) === zus; }); })) s = 1;
      });
      preise.forEach(function (p) {
        var dx = (p.x + p.w / 2 - cx) / W, dy = (p.y + p.h / 2 - cy) / H;
        var d = Math.sqrt(dx * dx + dy * dy * 0.6);
        if (d > 0.33) return;
        var wert = (p.h / mittel) / (d + 0.04);
        if (wert > bw) { bw = wert; best = p; }
      });
      var x1 = l[1], y1 = l[2], x2 = l[1] + l[3], y2 = l[2] + l[4];
      if (best) { x1 = Math.min(x1, best.x); y1 = Math.min(y1, best.y); x2 = Math.max(x2, best.x + best.w); y2 = Math.max(y2, best.y + best.h); }
      else { y2 = Math.min(H, y2 + H * 0.17); x2 = Math.min(W, Math.max(x2, x1 + W * 0.4)); } // Preis nicht erkannt: Ausschnitt nach unten erweitern, dort steht er meistens
      var px = W * 0.09, py = H * 0.06;
      x1 = Math.max(0, x1 - px); y1 = Math.max(0, y1 - py * 2.5); x2 = Math.min(W, x2 + px); y2 = Math.min(H, y2 + py);
      if (x2 - x1 < W * 0.55) { var c = (x1 + x2) / 2; x1 = Math.max(0, Math.min(W * 0.45, c - W * 0.275)); x2 = Math.min(W, x1 + W * 0.55); }
      if (y2 - y1 < H * 0.3) { var c2 = (y1 + y2) / 2; y1 = Math.max(0, Math.min(H * 0.7, c2 - H * 0.15)); y2 = Math.min(H, y1 + H * 0.3); }
      // Name: die Zeile plus die Zeile direkt darueber/darunter, wenn sie zum selben Block gehoert
      out.push({ guete: s, name: l[0], preis: best ? best.p : null, box: { x: x1 / W, y: y1 / H, w: (x2 - x1) / W, h: (y2 - y1) / H } });
    });
    // Doppelte (gleiche Stelle) zusammenfassen
    var rein = [];
    out.sort(function (a, b) { return b.guete - a.guete || (b.preis !== null) - (a.preis !== null); }).forEach(function (o) {
      if (!rein.some(function (r) { return Math.abs(r.box.x - o.box.x) < 0.1 && Math.abs(r.box.y - o.box.y) < 0.08; })) rein.push(o);
    });
    return rein;
  }

  // ---------- Einkaufsplan: welche Sache in welchem Laden ----------
  // sachen: [{id, name}], angebote: {id: [{kette, preis, guete, ...}]}, erlaubt: [Ketten mit Markt in der Naehe], max: hoechstens so viele Laeden
  function plan(sachen, angebote, erlaubt, max) {
    // Nur die am besten passenden Angebote zaehlen ("Haltbare Milch" schlaegt "Buttermilch")
    var stufe = {};
    sachen.forEach(function (s) { stufe[s.id] = 0; (angebote[s.id] || []).forEach(function (a) { if (erlaubt.indexOf(a.kette) >= 0) stufe[s.id] = Math.max(stufe[s.id], a.guete); }); });
    function bestes(s, auswahl) {
      var b = null, ohnePreis = null;
      (angebote[s.id] || []).forEach(function (a) {
        if (a.guete < 2 || a.guete !== stufe[s.id] || auswahl.indexOf(a.kette) < 0) return;
        if (a.preis == null) { if (!ohnePreis) ohnePreis = a; return; }
        if (!b || a.preis < b.preis) b = a;
      });
      return b || ohnePreis; // Preis nicht erkannt: trotzdem zeigen, Preis steht im Ausschnitt
    }
    var ketten = [];
    sachen.forEach(function (s) { (angebote[s.id] || []).forEach(function (a) { if (a.guete >= 2 && a.guete === stufe[s.id] && erlaubt.indexOf(a.kette) >= 0 && ketten.indexOf(a.kette) < 0) ketten.push(a.kette); }); });
    var kombis = [[]];
    ketten.forEach(function (k) { kombis = kombis.concat(kombis.map(function (c) { return c.concat([k]); })); });
    kombis = kombis.filter(function (c) { return c.length && c.length <= max; });
    var best = null;
    kombis.forEach(function (c) {
      var n = 0, summe = 0;
      sachen.forEach(function (s) { var b = bestes(s, c); if (b) { n++; summe += b.preis == null ? 0 : b.preis; } });
      if (!best || n > best.n || (n === best.n && (summe < best.summe - 0.001 || (Math.abs(summe - best.summe) < 0.001 && c.length < best.c.length)))) best = { c: c, n: n, summe: summe };
    });
    var laeden = {}, ohne = [];
    sachen.forEach(function (s) {
      var b = best ? bestes(s, best.c) : null;
      if (b) (laeden[b.kette] = laeden[b.kette] || []).push({ sache: s, angebot: b });
      else ohne.push(s);
    });
    return { laeden: laeden, ohne: ohne, summe: best ? Math.round(best.summe * 100) / 100 : 0, unvollstaendig: Object.keys(laeden).some(function (k) { return laeden[k].some(function (e) { return e.angebot.preis == null; }); }) };
  }

  var api = { treffer: treffer, pennyLesen: pennyLesen, lidlProspekte: lidlProspekte, lidlFlyer: lidlFlyer, aldiSeiten: aldiSeiten, preisAus: preisAus, stelleSuchen: stelleSuchen, plan: plan, heute: heute };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.SKAngebote = api;
})(this);
