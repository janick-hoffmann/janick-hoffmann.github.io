// Hell oder dunkel. Ohne eigene Wahl gilt die Systemeinstellung.
// Wird im <head> geladen, damit die Seite nicht erst in der falschen Farbe aufblitzt.
(() => {
  const wurzel = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let wahl = null; // 'light', 'dark' oder null
  try { wahl = localStorage.getItem('darstellung'); } catch { /* Speicher gesperrt: Wahl gilt nur für diese Seite */ }

  const dunkel = () => wahl ? wahl === 'dark' : system.matches;
  function anwenden() {
    wurzel.style.colorScheme = wahl ?? '';
    document.getElementById('darstellung')?.setAttribute('aria-pressed', dunkel());
  }
  anwenden();

  document.addEventListener('DOMContentLoaded', () => {
    const knopf = document.getElementById('darstellung');
    knopf.hidden = false;
    knopf.addEventListener('click', () => {
      const neu = dunkel() ? 'light' : 'dark';
      wahl = (neu === 'dark') === system.matches ? null : neu; // entspricht dem System: wieder automatisch
      try { wahl ? localStorage.setItem('darstellung', wahl) : localStorage.removeItem('darstellung'); } catch { /* siehe oben */ }
      anwenden();
    });
    anwenden();
  });
  system.addEventListener('change', anwenden);
  addEventListener('storage', e => { if (e.key === 'darstellung' || e.key === null) { wahl = e.newValue; anwenden(); } }); // andere Tabs
})();
