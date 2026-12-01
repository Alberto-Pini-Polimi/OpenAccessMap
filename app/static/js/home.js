// home.js: background map with the user's saved places.
(() => {
  const el = document.getElementById('home-map');
  if (!el || !window.OAM?.mapkit) return;
  const kit = window.OAM.mapkit.create(el, { interactive: false });
  let favs = [];
  try { favs = JSON.parse(el.dataset.favourites || '[]'); } catch (e) { favs = []; }
  favs.forEach((f) => kit.addFav(f.lat, f.lon, f.label));
  if (favs.length) kit.fit(favs.map((f) => [f.lat, f.lon]));
})();
