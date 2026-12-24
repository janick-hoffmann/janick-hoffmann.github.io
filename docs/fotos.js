// Fotos beim Anklicken groß zeigen. Ohne JavaScript öffnet der Link einfach das Bild.
(() => {
  const links = [...document.querySelectorAll('.fotos a')];
  const fenster = document.getElementById('grossbild');
  const bild = fenster.querySelector('img');
  const text = fenster.querySelector('p');
  const von = document.documentElement.lang === 'en' ? 'of' : 'von';
  let nr = 0;

  const vorladen = i => { new Image().src = links.at(i % links.length).href; };

  function zeigen(i) {
    nr = (i + links.length) % links.length;
    const klein = links[nr].firstElementChild;
    bild.removeAttribute('src'); // altes Foto nicht stehen lassen, bis das neue geladen ist
    bild.width = klein.width;
    bild.height = klein.height;
    bild.style.setProperty('--v', klein.getAttribute('width') / klein.getAttribute('height'));
    bild.style.backgroundImage = `url("${klein.currentSrc || klein.src}")`;
    bild.src = links[nr].href;
    bild.alt = klein.alt;
    text.textContent = `${klein.alt} (${nr + 1} ${von} ${links.length})`;
    vorladen(nr + 1);
    vorladen(nr - 1);
  }

  links.forEach((link, i) => link.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    zeigen(i);
    fenster.showModal();
  }));

  fenster.addEventListener('click', e => {
    const schritt = e.target.dataset?.schritt;
    if (schritt) zeigen(nr + Number(schritt));
    else if (e.target !== bild && e.target !== text) fenster.close();
  });
  fenster.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') zeigen(nr + 1);
    if (e.key === 'ArrowLeft') zeigen(nr - 1);
  });
  fenster.addEventListener('close', () => links[nr].focus());

  // Wischen auf dem Handy
  let start = null;
  bild.addEventListener('touchstart', e => { start = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  bild.addEventListener('touchend', e => {
    if (start === null) return;
    const weg = e.changedTouches[0].clientX - start;
    if (Math.abs(weg) > 50) zeigen(nr + (weg < 0 ? 1 : -1));
    start = null;
  });
})();
