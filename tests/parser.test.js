// Pruefung des Satz-Verstehens. Start: node tests/parser.test.js
"use strict";
const P = require("../web/parser.js");
let fehler = 0;
function gleich(satz, erwartet) {
  const r = P.verstehen(satz);
  const ist = r.aktion + ": " + r.sachen.map(s => (s.menge != null ? s.menge + " " : "") + (s.einheit ? s.einheit + " " : "") + s.name).join(" | ");
  if (ist !== erwartet) { fehler++; console.log("FALSCH  " + JSON.stringify(satz) + "\n   ist: " + ist + "\n   soll: " + erwartet); }
  else console.log("ok      " + satz);
}
gleich("Milch, Kaffee und zwei Butter", "hinzu: Milch | Kaffee | 2 Butter");
gleich("Setz Milch, Kaffee und Butter auf die Liste", "hinzu: Milch | Kaffee | Butter");
gleich("Schreib zwei Kilo Kartoffeln auf die Einkaufsliste", "hinzu: 2 kg Kartoffeln");
gleich("Milch Kaffee Butter", "hinzu: Milch | Kaffee | Butter");
gleich("Milch Kaffee zwei Butter", "hinzu: Milch | Kaffee | 2 Butter");
gleich("frische Milch und rote Paprika", "hinzu: Frische Milch | Rote Paprika");
gleich("Ich brauche noch Eier", "hinzu: Eier");
gleich("3 Flaschen Wasser", "hinzu: 3 Fl Wasser");
gleich("Toilettenpapier", "hinzu: Toilettenpapier");
gleich("Milch hab ich", "abhaken: Milch");
gleich("Hake Kaffee und Butter ab", "abhaken: Kaffee | Butter");
gleich("Ich habe die Eier", "abhaken: Eier");
gleich("Nimm Kaffee wieder runter", "entfernen: Kaffee");
gleich("Lösche Butter", "entfernen: Butter");
gleich("Käse brauch ich nicht mehr", "entfernen: Käse");
gleich("Liste leeren", "leeren: ");
gleich("Lösch die ganze Liste", "leeren: ");
gleich("Erledigte löschen", "aufraeumen: ");
gleich("Eier 10 Stück", "hinzu: 10 Stk Eier");
gleich("Instant Kaffee", "hinzu: Instant Kaffee");
gleich("Milch Instant Kaffee Red Bull", "hinzu: Milch | Instant Kaffee | Red Bull");
if (!P.passt("Eier", "Ei") && !P.passt("Tomaten", "Tomate")) { fehler++; console.log("FALSCH  passt Tomaten/Tomate"); }
if (!P.passt("Kaffee", "kaffee")) { fehler++; console.log("FALSCH  passt Kaffee"); }
if (P.passt("Milch", "Butter")) { fehler++; console.log("FALSCH  Milch passt zu Butter"); }
console.log(fehler ? fehler + " Fehler" : "Alles gruen");
process.exit(fehler ? 1 : 0);
