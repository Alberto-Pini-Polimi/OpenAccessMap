// core.js: behaviour shared by every page. Each block works on its own and does nothing
// if its elements are not on the page.
(() => {
  // Mobile menu
  const nav = document.querySelector('.topnav');
  const toggle = nav && nav.querySelector('.topnav__toggle');
  if (toggle) {
    const close = () => { nav.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false'); };
    toggle.addEventListener('click', () => {
      const open = !nav.classList.contains('is-open');
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { close(); toggle.focus(); } });
    document.addEventListener('click', (e) => { if (!nav.contains(e.target)) close(); });
  }

  // Flash messages: closable; success messages leave on their own after a while
  document.querySelectorAll('.flash').forEach((el) => {
    el.querySelector('.flash__close')?.addEventListener('click', () => el.remove());
    if (el.classList.contains('flash--success')) setTimeout(() => el.remove(), 7000);
  });

  // Show / hide password
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    const input = document.getElementById(btn.dataset.togglePassword);
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? btn.dataset.hide : btn.dataset.show;
      btn.setAttribute('aria-pressed', String(show));
    });
  });

  // Speed slider: live value and filled track
  document.querySelectorAll('input.range').forEach((range) => {
    const out = document.querySelector(`output[for="${range.id}"]`);
    const paint = () => {
      const pct = ((range.value - range.min) / (range.max - range.min)) * 100;
      range.style.setProperty('--fill', `${pct}%`);
      if (out) out.textContent = `${Number(range.value).toLocaleString(document.documentElement.lang)} km/h`;
      range.setAttribute('aria-valuetext', `${range.value} km/h`);
    };
    range.addEventListener('input', paint);
    paint();
  });

  // Route calculation can take seconds: show a clear waiting state
  const loading = document.getElementById('loading');
  const showLoading = () => { if (loading) { loading.hidden = false; loading.focus?.(); } };
  document.querySelectorAll('a[data-loading]').forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    showLoading();
  }));
  window.addEventListener('pageshow', () => { if (loading) loading.hidden = true; });
  window.OAM = window.OAM || {};
  window.OAM.showLoading = showLoading;
})();
