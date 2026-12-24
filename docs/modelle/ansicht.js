// Kleiner 3D-Viewer ohne externe Bibliotheken.
// Erwartet: <div class="modell-ansicht" data-modell="NAME" data-farben="#rrggbb,…" data-wege="mm,…">
//   data-farben und data-wege gelten der Reihe nach für die Teile aus NAME.js,
//   data-wege ist die Strecke, um die sich ein Teil beim Zerlegen nach oben bewegt.
//   data-dreh und data-kipp (Grad) legen optional den Blickwinkel beim Start fest, data-zoom die Größe.
// NAME.js wird erst geladen, wenn die Ansicht in die Nähe des Bildschirms kommt.
// Ohne WebGL bleibt das Standbild im Container stehen.
(() => {
  const ORDNER = document.currentScript.src.replace(/[^/]*$/, '');
  const KNICK = Math.cos(35 * Math.PI / 180); // ab diesem Winkel gilt eine Kante als scharf

  const VERTEX = `#version 300 es
    in vec3 ort; in vec3 normale;
    uniform mat3 drehung; uniform vec2 zoom; uniform float weg, abstand; uniform bool linie;
    out vec3 n;
    void main() {
      vec3 p = drehung * (ort + vec3(0, 0, weg));
      n = drehung * normale;
      float t = abstand - p.z;
      gl_Position = vec4(p.xy * zoom, 3.2143 * t - 2.9033 * abstand, t); // Tiefe von 0,69 bis 1,31 × Abstand
      if (linie) gl_Position.z -= 0.002 * t; // Kanten knapp vor die Flächen setzen
    }`;
  const FRAGMENT = `#version 300 es
    precision highp float;
    in vec3 n; uniform vec3 farbe; uniform bool linie; out vec4 aus;
    void main() {
      if (linie) { aus = vec4(farbe, 1); return; }
      vec3 m = normalize(n);
      float licht = 0.4 + 0.44 * max(m.z, 0.0) + 0.1 * m.y + 0.2 * max(dot(m, normalize(vec3(-0.45, 0.6, 0.75))), 0.0);
      float glanz = 0.16 * pow(max(dot(m, normalize(vec3(-0.25, 0.35, 1))), 0.0), 40.0);
      aus = vec4(farbe * licht + glanz, 1);
    }`;

  const lesen = (text, Typ) => new Typ(Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer);
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

  // Berechnet weiche Normalen für Rundungen und sammelt scharfe Kanten als Linien
  function aufbereiten({ p, i }) {
    const P = lesen(p, Int16Array), I = lesen(i, Uint16Array), anzahl = I.length / 3;
    const ecke = e => [P[e * 3] / 100, P[e * 3 + 1] / 100, P[e * 3 + 2] / 100];
    const flaeche = [], einheit = [], anEcke = new Map(), anKante = new Map();
    const merken = (m, k, t) => m.has(k) ? m.get(k).push(t) : m.set(k, [t]);
    for (let t = 0; t < anzahl; t++) {
      const [a, b, c] = [0, 1, 2].map(k => ecke(I[t * 3 + k]));
      const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
      const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = Math.hypot(...f) || 1;
      flaeche.push(f); einheit.push(f.map(v => v / l));
      for (let k = 0; k < 3; k++) {
        const x = I[t * 3 + k], y = I[t * 3 + (k + 1) % 3];
        merken(anEcke, x, t); merken(anKante, Math.min(x, y) * 65536 + Math.max(x, y), t);
      }
    }
    const punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const dreiecke = [], linien = [];
    for (let t = 0; t < anzahl; t++) for (let k = 0; k < 3; k++) {
      const e = I[t * 3 + k], s = [0, 0, 0];
      for (const o of anEcke.get(e)) if (punkt(einheit[t], einheit[o]) > KNICK) flaeche[o].forEach((v, j) => s[j] += v);
      const l = Math.hypot(...s) || 1;
      dreiecke.push(...ecke(e), ...s.map(v => v / l));
    }
    for (const [k, ts] of anKante) if (ts.length !== 2 || punkt(einheit[ts[0]], einheit[ts[1]]) < KNICK)
      linien.push(...ecke(Math.floor(k / 65536)), 0, 0, 1, ...ecke(k % 65536), 0, 0, 1);
    return { dreiecke: new Float32Array(dreiecke), linien: new Float32Array(linien) };
  }

  function starten(feld) {
    const daten = window.MODELLE?.[feld.dataset.modell];
    const leinwand = document.createElement('canvas');
    const gl = daten && leinwand.getContext('webgl2', { antialias: true });
    if (!gl) return;

    const programm = gl.createProgram();
    for (const [art, quelle] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const s = gl.createShader(art);
      gl.shaderSource(s, quelle); gl.compileShader(s); gl.attachShader(programm, s);
    }
    gl.bindAttribLocation(programm, 0, 'ort'); gl.bindAttribLocation(programm, 1, 'normale');
    gl.linkProgram(programm);
    if (!gl.getProgramParameter(programm, gl.LINK_STATUS)) return;
    gl.useProgram(programm);
    const U = Object.fromEntries(['drehung', 'zoom', 'weg', 'abstand', 'farbe', 'linie'].map(n => [n, gl.getUniformLocation(programm, n)]));

    const puffer = werte => {
      const v = gl.createVertexArray(); gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, werte, gl.STATIC_DRAW);
      for (const k of [0, 1]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 24, k * 12); }
      return { v, n: werte.length / 6 };
    };
    const farben = feld.dataset.farben.split(','), wege = feld.dataset.wege.split(',').map(Number);
    let radius = 0;
    const teile = daten.map((d, k) => {
      const { dreiecke, linien } = aufbereiten(d);
      for (let i = 0; i < dreiecke.length; i += 6)
        radius = Math.max(radius, Math.hypot(dreiecke[i], dreiecke[i + 1], Math.abs(dreiecke[i + 2]) + Math.abs(wege[k]) * 0.6));
      return { flaechen: puffer(dreiecke), kanten: puffer(linien), farbe: rgb(farben[k]), weg: wege[k] };
    });

    gl.enable(gl.DEPTH_TEST);

    const regler = feld.parentElement.querySelector('input[type=range]');
    const ist = { dreh: Number(feld.dataset.dreh ?? -35), kipp: Number(feld.dataset.kipp ?? 14), auf: regler ? regler.value / 100 : 0 }, soll = { ...ist };
    const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
    let bestellt = false;

    function zeichnen() {
      bestellt = false;
      let unterwegs = false;
      for (const k in ist) {
        const rest = soll[k] - ist[k];
        if (ruhig.matches || Math.abs(rest) < 0.002) ist[k] = soll[k];
        else { ist[k] += rest * 0.18; unterwegs = true; }
      }
      const a = ist.dreh * Math.PI / 180, e = (ist.kipp - 90) * Math.PI / 180;
      const [ca, sa, ce, se] = [Math.cos(a), Math.sin(a), Math.cos(e), Math.sin(e)];
      const { width: b, height: h } = leinwand, abstand = radius * 4.5, f = abstand / radius / 0.95 * (feld.dataset.zoom ?? 1);
      gl.viewport(0, 0, b, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(U.drehung, false, [ca, sa * ce, sa * se, -sa, ca * ce, ca * se, 0, -se, ce]);
      gl.uniform2f(U.zoom, f * Math.min(1, h / b), f * Math.min(1, b / h));
      gl.uniform1f(U.abstand, abstand);
      for (const t of teile) {
        gl.uniform1f(U.weg, t.weg * ist.auf);
        gl.uniform1i(U.linie, 0); gl.uniform3fv(U.farbe, t.farbe);
        gl.bindVertexArray(t.flaechen.v); gl.drawArrays(gl.TRIANGLES, 0, t.flaechen.n);
        gl.uniform1i(U.linie, 1); gl.uniform3fv(U.farbe, t.farbe.map(v => v * 0.38));
        gl.bindVertexArray(t.kanten.v); gl.drawArrays(gl.LINES, 0, t.kanten.n);
      }
      if (unterwegs) bestellen();
    }
    function bestellen() { if (!bestellt) { bestellt = true; requestAnimationFrame(zeichnen); } }
    const drehen = (d, k) => { soll.dreh += d; soll.kipp = Math.max(-90, Math.min(90, soll.kipp + k)); bestellen(); };

    // Ziehen dreht das Modell. Auf dem Handy bleibt senkrechtes Wischen fürs Scrollen frei.
    let letzter = null;
    leinwand.addEventListener('pointerdown', ev => { letzter = ev; leinwand.setPointerCapture(ev.pointerId); });
    leinwand.addEventListener('pointermove', ev => {
      if (!letzter || ev.pointerId !== letzter.pointerId) return;
      drehen((ev.clientX - letzter.clientX) * 0.5, (ev.clientY - letzter.clientY) * 0.5);
      letzter = ev;
    });
    for (const typ of ['pointerup', 'pointercancel']) leinwand.addEventListener(typ, () => { letzter = null; });
    leinwand.addEventListener('keydown', ev => {
      const w = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[ev.key];
      if (w) { ev.preventDefault(); drehen(...w); }
    });
    regler?.addEventListener('input', () => { soll.auf = regler.value / 100; bestellen(); });
    for (const knopf of feld.parentElement.querySelectorAll('button[data-kipp]'))
      knopf.addEventListener('click', () => {
        soll.dreh = -35; soll.kipp = Number(knopf.dataset.kipp);
        if (regler && knopf.dataset.zerlegen) { regler.value = knopf.dataset.zerlegen; soll.auf = regler.value / 100; }
        bestellen();
      });

    leinwand.tabIndex = 0;
    leinwand.setAttribute('role', 'img');
    leinwand.setAttribute('aria-label', `${feld.querySelector('img').alt}. ${document.documentElement.lang === 'en' ? 'Rotate with the arrow keys.' : 'Mit den Pfeiltasten drehen.'}`);
    feld.replaceChildren(leinwand);
    for (const el of feld.closest('section, article').querySelectorAll('[hidden]')) el.hidden = false;

    const groesse = new ResizeObserver(() => {
      const d = Math.min(devicePixelRatio || 1, 2);
      leinwand.width = Math.round(leinwand.clientWidth * d); leinwand.height = Math.round(leinwand.clientHeight * d);
      zeichnen();
    });
    groesse.observe(leinwand);
  }

  const naehe = new IntersectionObserver(treffer => {
    for (const { isIntersecting, target } of treffer) {
      if (!isIntersecting) continue;
      naehe.unobserve(target);
      const skript = document.createElement('script');
      skript.src = `${ORDNER}${target.dataset.modell}.js`;
      skript.onload = () => starten(target);
      document.head.append(skript);
    }
  }, { rootMargin: '800px' });
  document.querySelectorAll('.modell-ansicht').forEach(feld => naehe.observe(feld));
})();
