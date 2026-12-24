// Filter über den Projektkacheln. Die Auswahl steht in der Adresse (#studium, #privat),
// damit sie beim Zurückgehen von einer Projektseite erhalten bleibt.
(() => {
  // Adressen aus der Zeit, als alles auf einer Seite stand
  const frueher = { '#lebenslauf': 'lebenslauf.html', '#fotos': 'fotos.html', '#konstruktionen': '#privat' }[location.hash];
  if (frueher?.startsWith('#')) history.replaceState(null, '', frueher);
  else if (frueher) return location.replace(frueher);

  const leiste = document.querySelector('.filter');
  const knoepfe = [...leiste.querySelectorAll('button')];
  const kacheln = document.querySelectorAll('.kacheln li');

  function filtern(bereich) {
    for (const k of knoepfe) k.setAttribute('aria-pressed', k.dataset.filter === bereich);
    for (const k of kacheln) k.hidden = bereich !== '' && k.dataset.bereich !== bereich;
  }
  const ausAdresse = () => {
    const bereich = location.hash.slice(1);
    filtern(knoepfe.some(k => k.dataset.filter === bereich) ? bereich : '');
  };

  leiste.addEventListener('click', e => {
    const bereich = e.target.dataset.filter;
    if (bereich === undefined) return;
    history.replaceState(null, '', bereich ? '#' + bereich : location.pathname + location.search);
    filtern(bereich);
  });
  addEventListener('hashchange', ausAdresse);
  ausAdresse();
  leiste.hidden = false;
})();
