// The side menu: folds to icons, and each parent opens and closes. The choices are kept in this
// browser. Loaded in the head without defer, so the menu never jumps while a page opens.
(() => {
  const root = document.documentElement;
  const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private window */ } };
  const closed = () => new Set((root.dataset.shut || '').split(' ').filter(Boolean));

  // Until someone chooses, a narrow window starts with the small menu.
  root.dataset.menu = read('admin-menu') || (matchMedia('(max-width: 1060px)').matches ? 'small' : 'full');
  root.dataset.shut = read('admin-shut') || '';

  // Tells screen readers and the tooltip what each button does now.
  function label() {
    const small = root.dataset.menu === 'small';
    const fold = document.querySelector('.fold');
    if (!fold) return;
    fold.hidden = false;
    fold.setAttribute('aria-expanded', String(!small));
    fold.title = small ? 'Open the menu' : 'Close the menu';
    fold.setAttribute('aria-label', fold.title);
    for (const parent of document.querySelectorAll('.parent')) parent.setAttribute('aria-expanded', String(!small && !closed().has(parent.dataset.group)));
  }
  function size(value) { root.dataset.menu = value; keep('admin-menu', value); }

  document.addEventListener('DOMContentLoaded', label);
  document.addEventListener('click', (event) => {
    if (event.target.closest('.fold')) size(root.dataset.menu === 'small' ? 'full' : 'small');
    else {
      const parent = event.target.closest('.parent');
      if (!parent) return;
      const shut = closed();
      const id = parent.dataset.group;
      // In the small menu a parent opens the whole menu, with its pages showing.
      if (root.dataset.menu === 'small') { size('full'); shut.delete(id); } else if (!shut.delete(id)) shut.add(id);
      root.dataset.shut = [...shut].join(' ');
      keep('admin-shut', root.dataset.shut);
    }
    label();
  });
})();
