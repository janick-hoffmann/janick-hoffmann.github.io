// Wandelt eine binäre STL-Datei in eine kleine JS-Datei für docs/modelle/ansicht.js um.
// Aufruf: node werkzeuge/stl-zu-js.mjs "material/…/Assembly 1.stl" schnalle [y]
// Mit "y" am Ende steht die y-Achse aus Onshape im Viewer senkrecht, sonst die z-Achse.
import { readFileSync, writeFileSync } from 'node:fs';

const [quelle, name, oben] = process.argv.slice(2);
if (!quelle || !/^[a-z0-9-]+$/.test(name ?? '')) throw new Error('Aufruf: node stl-zu-js.mjs DATEI.stl name [y]');
const b = readFileSync(quelle);
const n = b.length > 84 ? b.readUInt32LE(80) : 0;
if (!n || b.length !== 84 + 50 * n) throw new Error('Keine binäre STL-Datei. In Onshape beim Export "Binary" wählen.');

// Ecken in 1/100 mm, doppelte Punkte zusammenfassen
const punkte = [], index = new Map(), dreiecke = [];
for (let t = 0; t < n; t++) {
  const d = [0, 1, 2].map(e => {
    const p = [0, 1, 2].map(k => Math.round(b.readFloatLE(84 + 50 * t + 12 + 12 * e + 4 * k) * 100));
    if (oben === 'y') p.push(-p.pop(), p.splice(1, 1)[0]); // (x, y, z) wird zu (x, -z, y)
    const s = p.join();
    if (!index.has(s)) { index.set(s, punkte.length); punkte.push(p); }
    return index.get(s);
  });
  if (new Set(d).size === 3) dreiecke.push(d);
}

// Zusammenhängende Teile finden
const eltern = punkte.map((_, i) => i);
const wurzel = i => { while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]; return i; };
for (const [x, y, z] of dreiecke) { eltern[wurzel(x)] = wurzel(y); eltern[wurzel(y)] = wurzel(z); }
const gruppen = new Map();
for (const d of dreiecke) { const w = wurzel(d[0]); gruppen.has(w) ? gruppen.get(w).push(d) : gruppen.set(w, [d]); }

// Um die Mitte zentrieren und kompakt speichern
const min = [0, 1, 2].map(k => punkte.reduce((m, p) => Math.min(m, p[k]), Infinity));
const max = [0, 1, 2].map(k => punkte.reduce((m, p) => Math.max(m, p[k]), -Infinity));
const mitte = min.map((m, k) => Math.round((m + max[k]) / 2));
const b64 = a => Buffer.from(a.buffer).toString('base64');
const teile = [...gruppen.values()].map((ds, nr) => {
  const neu = new Map(), p = [], i = [];
  for (const e of ds.flat()) {
    if (!neu.has(e)) { neu.set(e, neu.size); p.push(...punkte[e].map((v, k) => v - mitte[k])); }
    i.push(neu.get(e));
  }
  if (neu.size > 65535 || p.some(v => Math.abs(v) > 32767)) throw new Error('Modell zu groß für dieses Format');
  const z = p.filter((_, k) => k % 3 === 2);
  console.log(`Teil ${nr}: ${ds.length} Dreiecke, z ${Math.min(...z) / 100} bis ${Math.max(...z) / 100} mm`);
  return { p: b64(Int16Array.from(p)), i: b64(Uint16Array.from(i)) };
});
writeFileSync(new URL(`../docs/modelle/${name}.js`, import.meta.url),
  `(window.MODELLE ??= {})[${JSON.stringify(name)}] = ${JSON.stringify(teile)};\n`);
