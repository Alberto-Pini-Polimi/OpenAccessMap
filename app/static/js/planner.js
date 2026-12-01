// planner.js: address search (Nominatim through /api/geocode), saved places, swap, map preview.
// The form posts the same fields as before: <prefix>_mode, _favourite, _lat, _lon, save_<prefix>, <prefix>_label.
// Search runs on Enter or with the button: Nominatim does not allow search-as-you-type.
(() => {
  const form = document.querySelector('form.planner');
  if (!form) return;
  const msg = (key, n) => (form.dataset[key] || '').replace('{n}', n);
  const mapEl = document.getElementById('plan-map');
  const kit = mapEl && window.OAM?.mapkit ? window.OAM.mapkit.create(mapEl) : null;
  const kindOf = (prefix) => (prefix === 'to' ? 'to' : 'from');

  function setup(block) {
    const prefix = block.dataset.place;
    const input = block.querySelector('input[role="combobox"]');
    const list = block.querySelector('[role="listbox"]');
    const status = block.querySelector('.place__status');
    const btn = block.querySelector('[data-search]');
    const field = (name) => form.querySelector(`[name="${prefix}_${name}"]`);
    const save = block.querySelector('.place__save');
    const saveBox = save?.querySelector('input[type="checkbox"]');
    const saveName = save?.querySelector('.field');
    let items = [];
    let active = -1;
    let searchSeq = 0;

    const setStatus = (text, cls) => { status.textContent = text; status.className = 'place__status' + (cls ? ' ' + cls : ''); };
    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; };
    const unpressChips = () => block.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', 'false'));

    function choose(item, viaFavourite) {
      if (field('mode')) field('mode').value = viaFavourite ? 'favourite' : 'manual';
      if (field('favourite')) field('favourite').value = viaFavourite ? viaFavourite : '';
      field('lat').value = item.lat; field('lon').value = item.lon;
      if (field('display')) field('display').value = item.label;
      input.value = item.label;
      const short = String(item.label).split(', ').slice(0, 3).join(', ');
      setStatus(`${msg('msgSelected')}: ${short}`, 'is-selected');
      close();
      if (save) save.hidden = !!viaFavourite;
      if (kit && prefix !== 'new') kit.set(kindOf(prefix), Number(item.lat), Number(item.lon), item.label);
      block.dispatchEvent(new CustomEvent('place:chosen', { bubbles: true }));
    }

    function render() {
      list.innerHTML = '';
      items.forEach((it, i) => {
        const li = document.createElement('li');
        li.id = `${prefix}-opt-${i}`; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', String(i === active));
        const parts = it.label.split(', ');
        const b = document.createElement('b'); b.textContent = parts.slice(0, 2).join(', ');
        const s = document.createElement('span'); s.textContent = parts.slice(2).join(', ');
        li.append(b, s);
        li.addEventListener('mousedown', (e) => e.preventDefault());
        li.addEventListener('click', () => { unpressChips(); choose(it); input.focus(); });
        list.append(li);
      });
      list.hidden = items.length === 0;
      input.setAttribute('aria-expanded', String(!list.hidden));
      if (active >= 0) {
        input.setAttribute('aria-activedescendant', `${prefix}-opt-${active}`);
        document.getElementById(`${prefix}-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
      }
    }

    async function search() {
      const q = input.value.trim();
      if (!q) { input.focus(); return; }
      setStatus(msg('msgSearching'));
      const seq = ++searchSeq;
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (seq !== searchSeq) return; // a newer search is running
        if (!res.ok || !Array.isArray(data)) throw new Error('geocode');
        items = data; active = items.length ? 0 : -1;
        if (!items.length) { setStatus(msg('msgNone'), 'is-error'); close(); return; }
        setStatus(msg('msgResults', items.length));
        render();
      } catch (e) {
        if (seq !== searchSeq) return;
        setStatus(msg('msgError'), 'is-error'); close();
      }
    }

    btn?.addEventListener('click', search);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); if (!list.hidden && active >= 0) { unpressChips(); choose(items[active]); } else search(); }
      else if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); active = list.hidden ? Math.max(0, active) : Math.min(items.length - 1, active + 1); render(); }
      else if (e.key === 'ArrowUp' && !list.hidden) { e.preventDefault(); active = Math.max(0, active - 1); render(); }
      else if (e.key === 'Escape') close();
    });
    input.addEventListener('input', () => {
      // typing again invalidates the previous choice
      field('lat').value = ''; field('lon').value = '';
      if (field('mode')) field('mode').value = 'manual';
      if (field('favourite')) field('favourite').value = '';
      unpressChips(); setStatus('');
      if (kit && prefix !== 'new') kit.set(kindOf(prefix), null);
    });
    input.addEventListener('blur', () => setTimeout(close, 150));

    block.querySelectorAll('.chip').forEach((chip) => chip.addEventListener('click', () => {
      unpressChips(); chip.setAttribute('aria-pressed', 'true');
      choose({ lat: chip.dataset.lat, lon: chip.dataset.lon, label: chip.dataset.label }, chip.dataset.fav);
    }));
    saveBox?.addEventListener('change', () => { saveName.hidden = !saveBox.checked; if (saveBox.checked) saveName.querySelector('input').focus(); });

    // Restore a pre-selected saved place (from the home page) or a previous submission
    const pressed = block.querySelector('.chip[aria-pressed="true"]');
    if (pressed) choose({ lat: pressed.dataset.lat, lon: pressed.dataset.lon, label: pressed.dataset.label }, pressed.dataset.fav);
    else if (field('lat').value && kit) kit.set(kindOf(prefix), Number(field('lat').value), Number(field('lon').value), input.value);

    return {
      prefix, input,
      get value() { return { mode: field('mode')?.value, fav: field('favourite')?.value, lat: field('lat').value, lon: field('lon').value, label: input.value }; },
      set value(v) {
        if (field('mode')) field('mode').value = v.mode || 'manual';
        if (field('favourite')) field('favourite').value = v.fav || '';
        field('lat').value = v.lat; field('lon').value = v.lon; input.value = v.label;
        if (field('display')) field('display').value = v.label;
        unpressChips();
        if (v.fav) block.querySelector(`.chip[data-fav="${v.fav}"]`)?.setAttribute('aria-pressed', 'true');
        if (save) save.hidden = !(v.lat && !v.fav);
        setStatus(v.lat ? `${msg('msgSelected')}: ${v.label}` : '', v.lat ? 'is-selected' : '');
        if (kit) kit.set(kindOf(prefix), v.lat ? Number(v.lat) : null, Number(v.lon), v.label);
      },
      hasValue() { return !!field('lat').value || (field('mode')?.value === 'favourite' && !!field('favourite').value); },
      setStatus,
    };
  }

  const places = [...form.querySelectorAll('.place')].map(setup);

  document.getElementById('swap')?.addEventListener('click', () => {
    const [a, b] = places; const va = a.value, vb = b.value;
    a.value = vb; b.value = va;
  });

  form.addEventListener('submit', (e) => {
    for (const p of places) {
      if (!p.hasValue()) {
        e.preventDefault();
        const key = p.prefix === 'to' ? 'msgPickTo' : p.prefix === 'from' ? 'msgPickFrom' : 'msgPick';
        p.setStatus(msg(key) || msg('msgNone'), 'is-error');
        p.input.focus();
        return;
      }
    }
    const submit = form.querySelector('button[type="submit"]');
    if (submit) { submit.disabled = true; submit.setAttribute('aria-busy', 'true'); }
    if (form.hasAttribute('data-loading-form')) window.OAM?.showLoading?.();
  });
  window.addEventListener('pageshow', () => {
    const submit = form.querySelector('button[type="submit"]');
    if (submit) { submit.disabled = false; submit.removeAttribute('aria-busy'); }
  });
})();
