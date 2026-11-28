// SparKorb: versteht gesprochene oder getippte Saetze fuer die Einkaufsliste.
// Ergebnis: {aktion: "hinzu"|"abhaken"|"entfernen"|"leeren"|"aufraeumen", sachen: [{name, menge, einheit}]}
(function (g) {
  "use strict";
  var ZAHL = { ein: 1, eine: 1, einen: 1, einer: 1, eins: 1, zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, "zwölf": 12, zwoelf: 12, halbes: 0.5, halbe: 0.5, halben: 0.5, "paar": 2 };
  var EINH = { kg: "kg", kilo: "kg", kilogramm: "kg", g: "g", gramm: "g", l: "l", liter: "l", ml: "ml", milliliter: "ml",
    packung: "Pck", packungen: "Pck", pack: "Pck", packet: "Pck", paket: "Pck", "päckchen": "Pck", flasche: "Fl", flaschen: "Fl",
    dose: "Dose", dosen: "Dose", glas: "Glas", "gläser": "Glas", becher: "Becher", "stück": "Stk", stk: "Stk", beutel: "Beutel",
    "tüte": "Beutel", "tüten": "Beutel", kiste: "Kiste", kisten: "Kiste", bund: "Bund", netz: "Netz", tafel: "Tafel", tafeln: "Tafel",
    rolle: "Rolle", rollen: "Rolle", schale: "Schale", schalen: "Schale", kasten: "Kasten" };
  var ADJ = /^(bio|frisch|rot|grün|gruen|gelb|weiß|weiss|schwarz|groß|gross|klein|gemahlen|geschnitten|gerieben|light|vegan|laktosefrei|fettarm|gefroren|tiefgekühlt|griechisch|italienisch|gekocht|geräuchert|alt|jung|mild|scharf|süß|suess|sauer|braun|natur|stilles|still|neu|lose|instant|haltbar|energy|red|vollkorn|mager)\w*$/i;

  function klein(s) { return String(s || "").toLowerCase(); }

  // "Milch, Kaffee und zwei Butter" -> ["Milch", "Kaffee", "zwei Butter"]
  function teilen(text) {
    var t = String(text || "").trim();
    if (!t) return [];
    if (/,|;|&|\s(und|sowie|plus|außerdem|ausserdem|dazu)\s/i.test(" " + t + " ")) {
      return t.split(/\s*[,;&]\s*|\s+(?:und|sowie|plus|außerdem|ausserdem|dazu)\s+/i).map(function (x) { return x.trim(); }).filter(Boolean);
    }
    // Ohne Trennzeichen (Spracherkennung setzt oft keine Kommas): an grossgeschriebenen Hauptwoertern trennen.
    var w = t.split(/\s+/), teile = [], akt = [], hatNomen = false;
    for (var i = 0; i < w.length; i++) {
      var x = w[i], lx = klein(x), istZahl = /^\d/.test(x) || ZAHL.hasOwnProperty(lx), istEinh = EINH.hasOwnProperty(lx.replace(/\.$/, ""));
      var gross = /^[A-ZÄÖÜ]/.test(x) && !istZahl && !istEinh && !ADJ.test(x);
      var rest = w.slice(i + 1).map(klein);
      var nurNachsatz = istZahl && rest.every(function (r) { return EINH.hasOwnProperty(r) || r === "x" || r === "mal"; }); // "Eier 10 Stück"
      if (hatNomen && !nurNachsatz && (gross || istZahl || ADJ.test(x))) { teile.push(akt.join(" ")); akt = []; hatNomen = false; }
      akt.push(x);
      if (gross) hatNomen = true;
    }
    if (akt.length) teile.push(akt.join(" "));
    return teile;
  }

  // "2 kg Kartoffeln" -> {name: "Kartoffeln", menge: 2, einheit: "kg"}
  function sache(teil) {
    var w = String(teil).replace(/[.!?]+$/, "").trim().split(/\s+/), menge = null, einheit = "";
    while (w.length && /^(die|der|das|den|dem|etwas|bisschen|ein bisschen|noch|bitte|mal|auch|so|ne|n)$/i.test(w[0])) w.shift();
    if (w.length > 1) {
      var z = klein(w[0]).replace(/x$/, "");
      if (/^\d+([.,]\d+)?$/.test(z)) { menge = parseFloat(z.replace(",", ".")); w.shift(); }
      else if (ZAHL.hasOwnProperty(z) && !(z === "paar" && klein(w[1]) !== "x")) { menge = ZAHL[z]; w.shift(); }
      else if (/^(ein|ne)$/i.test(w[0]) && klein(w[1]) === "paar") { menge = 2; w.splice(0, 2); }
    }
    if (w.length > 1 && EINH.hasOwnProperty(klein(w[0]).replace(/\.$/, ""))) { einheit = EINH[klein(w[0]).replace(/\.$/, "")]; w.shift(); }
    if (w.length > 1 && /^(x|mal)$/i.test(w[0])) w.shift();
    // "Butter 2 mal" / "Eier zehn Stück"
    var m = w.join(" ").match(/^(.+?)\s+(\d+|zwei|drei|vier|fünf|sechs|zehn|zwölf)\s*(x|mal|stück|stk)?$/i);
    if (m && menge === null) { w = m[1].split(" "); menge = /^\d/.test(m[2]) ? +m[2] : ZAHL[klein(m[2])]; if (m[3] && /st/i.test(m[3])) einheit = "Stk"; }
    while (w.length > 1 && /^(von|vom)$/i.test(w[0])) w.shift();
    var name = w.join(" ").trim();
    if (!name) return null;
    name = name.charAt(0).toUpperCase() + name.slice(1);
    return { name: name, menge: menge, einheit: einheit };
  }

  function sachen(text) { return teilen(text).map(sache).filter(Boolean); }

  function verstehen(satz) {
    var s = String(satz || "").trim().replace(/[.!?]+$/, "");
    var l = klein(s);
    if (!l) return { aktion: "nichts", sachen: [] };
    if (/^(die\s+)?(ganze\s+)?(einkaufs)?liste\s+(leeren|löschen|loeschen|leer machen)$|^(lösch|lösche|loesche|leere|leer)\s+(die\s+)?(ganze\s+)?(einkaufs)?liste$|^alles\s+(löschen|loeschen|weg|runter)$/.test(l)) return { aktion: "leeren", sachen: [] };
    if (/^(erledigte|abgehakte|gekaufte)(\s+sachen)?\s+(löschen|loeschen|weg|entfernen|aufräumen)$|^(aufräumen|aufraeumen)$/.test(l)) return { aktion: "aufraeumen", sachen: [] };
    var m;
    if ((m = s.match(/^(?:hake|hak|häkchen bei)\s+(.+?)(?:\s+ab)?$/i))) return { aktion: "abhaken", sachen: sachen(m[1]) };
    if ((m = s.match(/^(.+?)\s+(?:hab ich|habe ich|hab ich schon|habe ich schon|ist erledigt|erledigt|ist drin|sind drin|gekauft|abhaken|abgehakt|ist im wagen|sind im wagen|im wagen)$/i))) return { aktion: "abhaken", sachen: sachen(m[1]) };
    if ((m = s.match(/^(?:ich habe|ich hab)\s+(.+?)(?:\s+(?:gekauft|geholt|schon|im wagen))?$/i))) return { aktion: "abhaken", sachen: sachen(m[1]) };
    if ((m = s.match(/^(?:nimm|nehm|nehme|streich|streiche|lösch|lösche|loesche|entferne|entfern)\s+(.+?)(?:\s+(?:wieder\s+)?(?:runter|weg|raus|von der liste|aus der liste))?$/i))) return { aktion: "entfernen", sachen: sachen(m[1]) };
    if ((m = s.match(/^(.+?)\s+(?:brauch ich nicht|brauche ich nicht|brauchen wir nicht)(?:\s+mehr)?$/i))) return { aktion: "entfernen", sachen: sachen(m[1]) };
    // Hinzufuegen
    s = s.replace(/^(?:bitte\s+)?(?:setz|setze|schreib|schreibe|pack|packe|tu|tue|füg|füge|fueg|fuege|nimm|notier|notiere)\s+(?:mir\s+)?(?:noch\s+)?/i, "")
      .replace(/\s+(?:mit\s+)?(?:auf|zur|in|zu)\s+(?:die|der|meine|meiner|unsere)?\s*(?:einkaufs)?liste(?:\s+(?:hinzu|drauf|dazu))?(?:\s+bitte)?$/i, "")
      .replace(/\s+(?:hinzu|drauf|dazu)$/i, "")
      .replace(/^(?:auf\s+(?:die\s+)?(?:einkaufs)?liste\s*:?\s*)/i, "")
      .replace(/^(?:ich\s+brauche|ich\s+brauch|wir\s+brauchen|brauche|brauch|kauf|kaufe|noch|wir\s+haben\s+kein(?:e|en)?|es\s+fehlt|es\s+fehlen)\s+(?:noch\s+)?/i, "");
    return { aktion: "hinzu", sachen: sachen(s) };
  }

  // Vergleich fuer "Milch hab ich": ignoriert Gross/klein, Umlaute und einfache Mehrzahl
  function grund(n) {
    return klein(n).replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss").replace(/[^a-z0-9 ]/g, "").trim()
      .split(/\s+/).map(function (x) { return x.length > 4 ? x.replace(/(en|n|e|s)$/, "") : x; }).join(" ");
  }
  function passt(a, b) {
    var x = grund(a), y = grund(b);
    if (!x || !y) return false;
    return x === y || (x.length >= 3 && y.indexOf(x) >= 0) || (y.length >= 3 && x.indexOf(y) >= 0);
  }

  var api = { verstehen: verstehen, teilen: teilen, sache: sache, passt: passt, grund: grund };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.SKParser = api;
})(this);
