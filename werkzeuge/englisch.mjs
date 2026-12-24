// Erzeugt docs/en.html aus docs/index.html und den Übersetzungen in werkzeuge/englisch.json.
// Aufruf im Projektordner: node werkzeuge/englisch.mjs
// Fehlt eine Übersetzung, wird nichts geschrieben und der Text aufgelistet.
// In englisch.json bedeutet null: Text bleibt gleich.
import { readFileSync, writeFileSync } from 'node:fs';

const texte = JSON.parse(readFileSync('werkzeuge/englisch.json', 'utf8'));
const benutzt = new Set(), fehlt = new Set();
const hatText = t => /\p{L}{2}/u.test(t.replace(/&\w+;/g, ''));

function uebersetzen(text) {
  const kern = text.trim();
  if (!hatText(kern)) return text;
  if (!(kern in texte)) { fehlt.add(kern); return text; }
  benutzt.add(kern);
  return text.replace(kern, () => texte[kern] ?? kern);
}

const quelle = readFileSync('docs/index.html', 'utf8').replace(/\r\n/g, '\n');
const seite = quelle
  .replace(/[ \t]*<!--[\s\S]*?-->\n?/g, '')
  .replace(/<[^>]+>|[^<]+/g, stueck => {
    if (!stueck.startsWith('<')) return uebersetzen(stueck);

    const uebersetzbar = /^<meta (name="description"|property="og:description")/.test(stueck) ? /( content=")([^"]*)/g : /( (?:alt|title|aria-label)=")([^"]*)/g;
    return stueck.replace(uebersetzbar, (_, anfang, wert) => anfang + uebersetzen(wert));
  })
  .replace('<html lang="de">', '<html lang="en">')
  .replace('<link rel="canonical" href="https://janick-hoffmann.github.io/">', '<link rel="canonical" href="https://janick-hoffmann.github.io/en.html">')
  .replace('hreflang="de" lang="de" aria-current="true"', 'hreflang="de" lang="de"')
  .replace('hreflang="en" lang="en"', 'hreflang="en" lang="en" aria-current="true"')
  .replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Automatisch erzeugt aus index.html, nicht von Hand ändern. Siehe werkzeuge/englisch.mjs -->');

const uebrig = Object.keys(texte).filter(k => !benutzt.has(k));
if (uebrig.length) console.log('Nicht mehr gebraucht:\n' + uebrig.map(t => '  ' + JSON.stringify(t)).join('\n'));
if (fehlt.size) {
  console.log('Übersetzung fehlt:\n' + [...fehlt].map(t => '  ' + JSON.stringify(t)).join('\n'));
  process.exit(1);
}
writeFileSync('docs/en.html', seite);
console.log(`docs/en.html geschrieben, ${benutzt.size} Texte übersetzt.`);
