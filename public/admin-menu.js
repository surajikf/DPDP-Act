// The side menu folds to icons. The choice is kept in this browser. Loaded in the head without
// defer, so the menu never jumps while a page opens.
(() => {
  const root = document.documentElement;
  const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private window */ } };

  root.dataset.menu = read('admin-menu') || 'full';

  // Tells screen readers and the tooltip what the button does now.
  function label() {
    const small = root.dataset.menu === 'small';
    const fold = document.querySelector('.side .fold');
    if (!fold) return;
    fold.hidden = false;
    fold.setAttribute('aria-expanded', String(!small));
    fold.title = small ? 'Open the menu' : 'Close the menu';
    fold.setAttribute('aria-label', fold.title);
  }

  document.addEventListener('DOMContentLoaded', label);
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.side .fold')) return;
    root.dataset.menu = root.dataset.menu === 'small' ? 'full' : 'small';
    keep('admin-menu', root.dataset.menu);
    label();
  });
})();
