// mapkit.js: small helpers around Leaflet for the planner and the home map.
(() => {
  const MILAN = [45.4642, 9.19];
  // Leaflet writes string tooltips as HTML: always pass a text node (labels come from users and from OSM).
  const textNode = (s) => { const el = document.createElement('span'); el.textContent = s == null ? '' : String(s); return el; };
  const icons = {
    from: () => L.divIcon({ className: '', html: '<div class="pin pin--from"></div>', iconSize: [28, 28], iconAnchor: [14, 14] }),
    to: () => L.divIcon({ className: '', html: '<svg class="pin pin--to" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-7.1 7-12.3A7 7 0 0 0 5 9.7C5 14.9 12 22 12 22Z" fill="currentColor" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="9.6" r="2.6" fill="#fff"/></svg>', iconSize: [34, 34], iconAnchor: [17, 32] }),
    fav: () => L.divIcon({ className: '', html: '<div class="pin pin--fav"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }),
  };

  function create(el, { interactive = true } = {}) {
    const map = L.map(el, {
      zoomControl: interactive, attributionControl: true, scrollWheelZoom: interactive,
      keyboard: interactive, dragging: interactive, tap: false,
    }).setView(MILAN, 13);
    if (interactive) map.zoomControl.setPosition('bottomright');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    // The floating panel covers the left side on desktop: keep content to its right.
    const padLeft = () => (window.innerWidth > 760 ? Math.min(520, window.innerWidth * 0.45) : 24);
    const markers = {};
    return {
      map,
      set(kind, lat, lon, label) {
        if (markers[kind]) map.removeLayer(markers[kind]);
        if (lat == null) { delete markers[kind]; return; }
        markers[kind] = L.marker([lat, lon], { icon: icons[kind](), keyboard: false, title: label || '' }).addTo(map);
        if (label) markers[kind].bindTooltip(textNode(label), { permanent: false, direction: 'top', className: 'pin-label', offset: [0, -18] });
        this.fit();
      },
      addFav(lat, lon, label) {
        L.marker([lat, lon], { icon: icons.fav(), keyboard: false, title: label }).bindTooltip(textNode(label), { className: 'pin-label', direction: 'top' }).addTo(map);
      },
      fit(points) {
        const pts = points || Object.values(markers).map((m) => m.getLatLng());
        if (!pts.length) return;
        if (pts.length === 1) map.setView(pts[0], 15);
        else map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [padLeft(), 90], paddingBottomRight: [60, 60], maxZoom: 16 });
      },
    };
  }
  window.OAM = window.OAM || {};
  window.OAM.mapkit = { create };
})();
