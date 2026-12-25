// Baut alle Seiten in docs/ (Deutsch) und docs/en/ (Englisch) aus inhalt/ zusammen.
// Aufruf im Projektordner: node werkzeuge/bauen.mjs
//   inhalt/projekte.json   Reihenfolge, Titel und Kachel jedes Projekts
//   inhalt/NAME.html       Inhalt der Seite, der erste Absatz (class="einleitung") steht im farbigen Kopf
//   werkzeuge/englisch.json  Übersetzungen, null bedeutet: Text bleibt gleich
// Fehlt eine Übersetzung, wird nichts geschrieben und der Text aufgelistet.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const ADRESSE = 'https://janick-hoffmann.github.io/';
const lesen = datei => readFileSync(datei, 'utf8').replace(/\r\n/g, '\n');
const einruecken = (text, n) => text.trim().replace(/^(?=.)/gm, ' '.repeat(n));
const projekte = JSON.parse(lesen('inhalt/projekte.json'));

/* ---------- Seiten ---------- */

const kachel = (p, i) => `
      <li data-bereich="${p.bereich}"><a href="${p.name}.html">
        <span class="bild"><img src="${p.bild}" alt=""${i > 2 ? ' loading="lazy"' : ''}${p.bild.includes('/modell-') ? ' class="modellbild"' : ''}></span>
        <h2>${p.titel}</h2>
        <p>${p.kurz}</p>
      </a></li>`;

// Trennt den ersten Absatz (für den farbigen Kopf) vom Rest der Seite
const inhalt = name => lesen(`inhalt/${name}.html`).match(/^<p class="einleitung">(.*?)<\/p>\n([\s\S]*)$/).slice(1);
const [freizeitEinleitung, freizeit] = inhalt('fotos');

const seiten = [
  {
    name: 'index', beschreibung: 'Projekte, Lebenslauf und Kontakt von Janick Hoffmann.', skripte: ['kacheln.js'],
    kopf: `
    <div class="intro start">
      <div>
        <h1>Janick Hoffmann</h1>
        <p>Ich studiere Medizin-, Gesundheits- und Sporttechnologie am Management Center Innsbruck. Hier zeige ich Projekte aus dem Studium und eigene Konstruktionen.</p>
      </div>
      <img src="bilder/portraet.webp" width="480" height="600" alt="Porträt von Janick Hoffmann">
    </div>`,
    inhalt: `
  <section class="wrap" id="projekte" aria-label="Projekte">
    <div class="filter" role="group" aria-label="Projekte filtern" hidden>
      <button type="button" data-filter="" aria-pressed="true">Alle</button>
      <button type="button" data-filter="studium" aria-pressed="false">Studium</button>
      <button type="button" data-filter="privat" aria-pressed="false">Privat</button>
    </div>
    <ul class="kacheln">${projekte.map(kachel).join('')}
    </ul>
  </section>`,
  },
  ...projekte.map((p, i) => {
    const [einleitung, rest] = inhalt(p.name);
    const nachbar = (q, text, klasse) => q ? `
        <a class="${klasse}" href="${q.name}.html"><span>${text}</span> <strong>${q.titel}</strong></a>` : '';
    return {
      name: p.name, titel: p.titel, beschreibung: p.kurz, bereich: 'index',
      skripte: rest.includes('modell-ansicht') ? ['modelle/ansicht.js'] : [],
      kopf: `
    <div class="intro">
      <h1>${p.titel}</h1>
      <p>${einleitung}</p>
    </div>`,
      inhalt: `
  <article class="wrap projekt">
${einruecken(rest, 4)}
  </article>
  <nav class="wrap blaettern" aria-label="Weitere Projekte">
      <div>${nachbar(projekte[i - 1], 'Vorheriges Projekt', 'zurueck')}${nachbar(projekte[i + 1], 'Nächstes Projekt', 'weiter')}
      </div>
      <a href="index.html">Alle Projekte</a>
  </nav>`,
    };
  }),
  {
    name: 'lebenslauf', titel: 'Lebenslauf', beschreibung: 'Ausbildung, Erfahrung und Kenntnisse von Janick Hoffmann.',
    kopf: `
    <div class="intro start">
      <div>
        <h1>Lebenslauf</h1>
        <p class="links"><a href="lebenslauf/lebenslauf-janick-hoffmann.pdf" hreflang="de">Deutsch (PDF)</a> <a href="lebenslauf/cv-janick-hoffmann.pdf" hreflang="en">Englisch (PDF)</a></p>
      </div>
      <img src="bilder/portraet.webp" width="480" height="600" alt="Porträt von Janick Hoffmann">
    </div>`,
    inhalt: `
  <div class="wrap lebenslauf">
${einruecken(lesen('inhalt/lebenslauf.html'), 4)}
  </div>`,
  },
  {
    name: 'fotos', titel: 'Abseits vom Studium', beschreibung: 'Was Janick Hoffmann neben dem Studium macht: Ski, Mountainbike und Klettern.', skripte: ['fotos.js'],
    kopf: `
    <div class="intro">
      <h1>Abseits vom Studium</h1>
      <p>${freizeitEinleitung}</p>
    </div>`,
    inhalt: `
  <div class="wrap fotoseite">
${einruecken(freizeit, 4)}
  </div>`,
  },
];

/* ---------- Rahmen ---------- */

const menue = [['index', 'Projekte'], ['lebenslauf', 'Lebenslauf'], ['fotos', 'Freizeit']];
const datei = (name, en) => (en ? 'en/' : '') + name + '.html';
const adresse = (name, en) => ADRESSE + datei(name, en).replace(/index\.html$/, '');

const rahmen = s => `<!DOCTYPE html>
<!-- Automatisch erzeugt, nicht von Hand ändern. Siehe werkzeuge/bauen.mjs -->
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${s.titel ? `<!--t-->${s.titel}<!--t--> | Janick Hoffmann` : 'Janick Hoffmann'}</title>
  <meta name="description" content="${s.beschreibung}">
  <meta property="og:title" content="${s.titel ?? 'Janick Hoffmann'}">
  <meta property="og:description" content="${s.beschreibung}">
  <meta property="og:type" content="website">
  <link rel="canonical" href="${adresse(s.name)}">
  <link rel="alternate" hreflang="de" href="${adresse(s.name)}">
  <link rel="alternate" hreflang="en" href="${adresse(s.name, true)}">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="preload" href="fonts/instrument-sans.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="style.css">
  <script src="darstellung.js"></script>
</head>
<body>

<a class="skip" href="#inhalt">Zum Inhalt springen</a>

<header class="field">
  <div class="wrap">
    <div class="leiste">
      <nav aria-label="Hauptnavigation">${s.name === 'index' ? '' : `
        <a class="name" href="index.html">Janick Hoffmann</a>`}
${menue.map(([n, t]) => `        <a href="${n}.html"${n === s.name ? ' aria-current="page"' : n === s.bereich ? ' aria-current="true"' : ''}>${t}</a>`).join('\n')}
        <a href="#kontakt">Kontakt</a>
      </nav>
      <div class="wahl">
        <a href="${s.name}.html" hreflang="de" lang="de" aria-current="true">Deutsch</a>
        <a href="en/${s.name}.html" hreflang="en" lang="en">English</a>
        <button type="button" id="darstellung" aria-label="Dunkle Darstellung" title="Hell oder dunkel" hidden>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path class="mond" d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>
            <g class="sonne"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></g>
          </svg>
        </button>
      </div>
    </div>${s.kopf}
  </div>
</header>

<main id="inhalt">${s.inhalt}
</main>

<footer id="kontakt" class="field">
  <div class="wrap">
    <h2>Kontakt</h2>
    <p><a class="mail" href="mailto:janick.hoffmann.email@gmail.com">janick.hoffmann.email@gmail.com</a></p>
    <ul>
      <li><a href="https://github.com/janick-hoffmann">GitHub</a></li>
      <li>Innsbruck, Österreich</li>
    </ul>
  </div>
</footer>
${(s.skripte ?? []).map(d => `\n<script src="${d}" defer></script>`).join('')}
</body>
</html>
`;

/* ---------- Englisch ---------- */

const texte = JSON.parse(lesen('werkzeuge/englisch.json'));
const benutzt = new Set(), fehlt = new Set();

function uebersetzen(text) {
  const kern = text.trim();
  if (!/\p{L}{2}/u.test(kern.replace(/&\w+;/g, '')) || kern.startsWith('|')) return text;
  if (!(kern in texte)) { fehlt.add(kern); return text; }
  benutzt.add(kern);
  return text.replace(kern, () => texte[kern] ?? kern);
}

const eigene = new Set(seiten.map(s => s.name + '.html'));
const pfad = p => /^(https?:|#|mailto:|data:)/.test(p) || eigene.has(p) ? p : p.startsWith('en/') ? p.slice(3) : '../' + p;

function englisch(html, name) {
  return html.replace(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g, stueck => {
    if (stueck.startsWith('<!--')) return stueck;
    if (!stueck.startsWith('<')) return uebersetzen(stueck);
    const muster = /^<meta (name="description"|property="og:)/.test(stueck) && !stueck.includes('og:type') ? /( content=")([^"]*)/g : /( (?:alt|title|aria-label)=")([^"]*)/g;
    return stueck.replace(muster, (_, a, wert) => a + uebersetzen(wert)).replace(/( (?:src|href|poster)=")([^"]*)/g, (_, a, wert) => a + pfad(wert));
  })
    .replace('<html lang="de">', '<html lang="en">')
    .replace(`<link rel="canonical" href="${adresse(name)}">`, `<link rel="canonical" href="${adresse(name, true)}">`)
    .replace(`href="${name}.html" hreflang="de" lang="de" aria-current="true"`, `href="../${name}.html" hreflang="de" lang="de"`)
    .replace('hreflang="en" lang="en"', 'hreflang="en" lang="en" aria-current="true"');
}

/* ---------- Schreiben ---------- */

const ausgabe = new Map();
for (const s of seiten) {
  const html = rahmen(s);
  ausgabe.set(datei(s.name), html.replace(/<!--t-->/g, ''));
  ausgabe.set(datei(s.name, true), englisch(html, s.name).replace(/<!--t-->/g, ''));
}
// Alte Adresse der englischen Fassung
ausgabe.set('en.html', `<!DOCTYPE html>\n<html lang="en">\n<meta charset="utf-8">\n<title>Janick Hoffmann</title>\n<link rel="canonical" href="${ADRESSE}en/">\n<meta http-equiv="refresh" content="0; url=en/index.html">\n<a href="en/index.html">Janick Hoffmann</a>\n</html>\n`);

const uebrig = Object.keys(texte).filter(t => !benutzt.has(t));
if (uebrig.length) console.log('Übersetzung nicht mehr gebraucht:\n' + uebrig.map(t => '  ' + JSON.stringify(t)).join('\n'));
if (fehlt.size) {
  console.log('Übersetzung fehlt:\n' + [...fehlt].map(t => '  ' + JSON.stringify(t)).join('\n'));
  process.exit(1);
}
mkdirSync('docs/en', { recursive: true });
for (const [name, html] of ausgabe) writeFileSync('docs/' + name, html);
console.log(`${ausgabe.size} Seiten geschrieben, ${benutzt.size} Texte übersetzt.`);
