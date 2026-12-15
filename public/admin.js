// Small helpers for the admin. Every form also works without this file.
(() => {
  // Ask before deleting. Without this script the server shows its own confirm page.
  const box = document.createElement('dialog');
  box.innerHTML = '<form method="dialog"><h2></h2><p></p><div class="actions"><button value="" class="light" autofocus>Keep it</button><button value="yes" class="danger"></button></div></form>';
  let waiting = null;
  box.addEventListener('close', () => {
    if (box.returnValue === 'yes' && waiting) {
      waiting.elements.sure.value = '1';
      waiting.submit();
    }
    waiting = null;
  });

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (form.dataset.confirm && form.elements.sure && form.elements.sure.value !== '1') {
      event.preventDefault();
      if (!box.isConnected) document.body.append(box);
      box.querySelector('h2').textContent = form.dataset.title || 'Are you sure?';
      box.querySelector('p').textContent = form.dataset.confirm;
      box.querySelector('.danger').textContent = form.dataset.yes || 'Delete';
      box.setAttribute('aria-label', form.dataset.title || 'Are you sure?');
      waiting = form;
      box.returnValue = '';
      box.showModal();
      return;
    }
    if (form.method !== 'post') return;
    // A second tap must not save twice. The pressed button stays enabled until its value is sent.
    if (form.dataset.sent) { event.preventDefault(); return; }
    form.dataset.sent = '1';
    edited.delete(form);
    if (event.submitter) event.submitter.setAttribute('aria-busy', 'true');
  });
  // Going to Google takes a moment, so show that the tap worked.
  const google = document.querySelector('.google');
  google?.addEventListener('click', (event) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey) google.setAttribute('aria-busy', 'true'); });
  addEventListener('pageshow', () => google?.removeAttribute('aria-busy'));
  // Coming back with the Back button must leave the forms usable.
  addEventListener('pageshow', () => document.querySelectorAll('form[data-sent]').forEach((f) => {
    delete f.dataset.sent;
    f.querySelectorAll('[aria-busy]').forEach((b) => b.removeAttribute('aria-busy'));
  }));

  // Quick dates: <button data-day="2026-12-16" data-for="next">.
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-day]');
    if (!button) return;
    const field = document.getElementById(button.dataset.for);
    field.value = button.dataset.day;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });

  // Copy a ready-made link. The buttons stay hidden without JavaScript, because they need it.
  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.hidden = false;
    button.addEventListener('click', async () => {
      const field = document.getElementById(button.dataset.copyFrom);
      if (!field.reportValidity()) return;
      const link = new URL(button.dataset.copy + encodeURIComponent(field.value.trim()), location.href).href;
      const label = button.textContent;
      try { await navigator.clipboard.writeText(link); button.textContent = 'Copied'; } catch { prompt('Copy this link:', link); }
      setTimeout(() => { button.textContent = label; }, 2000);
    });
  });

  // Copy a ready-made message.
  document.querySelectorAll('[data-copy-text]').forEach((button) => {
    button.hidden = false;
    button.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(button.dataset.copyText); button.textContent = 'Copied'; } catch { button.textContent = 'Select the text to copy it'; }
      setTimeout(() => { button.textContent = 'Copy'; }, 2000);
    });
  });

  // Warn before leaving with something typed but not saved.
  const edited = new Set();
  document.addEventListener('input', (event) => {
    const form = event.target.form;
    if (form && form.method === 'post') edited.add(form);
  });
  addEventListener('beforeunload', (event) => { if (edited.size) event.preventDefault(); });

  // Open the section a link points to, such as #contact-3.
  const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (target && target.tagName === 'DETAILS') target.open = true;
})();
