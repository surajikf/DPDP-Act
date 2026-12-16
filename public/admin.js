// Small helpers for the admin. Every form also works without this file.
(() => {
  // Ask before deleting, and before saving a result. Without this script the server shows its own
  // confirm page for deleting. The safe button has the focus, so a stray Enter changes nothing.
  const box = document.createElement('dialog');
  box.innerHTML = '<form method="dialog"><h2 id="ask-title"></h2><div id="ask-text"></div><div class="actions"><button value="" class="light" autofocus></button><button value="yes"></button></div></form>';
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-labelledby', 'ask-title');
  box.setAttribute('aria-describedby', 'ask-text');
  let agreed = null;
  box.addEventListener('close', () => {
    if (box.returnValue === 'yes') agreed?.();
    agreed = null;
  });
  function ask({ title, lines, yes, no, danger = false }, then) {
    if (!box.isConnected) document.body.append(box);
    box.querySelector('h2').textContent = title;
    const list = document.createElement(lines.length > 1 ? 'ul' : 'p');
    if (lines.length > 1) list.append(...lines.map((line) => Object.assign(document.createElement('li'), { textContent: line })));
    else list.textContent = lines[0];
    box.querySelector('#ask-text').replaceChildren(...(lines.length > 1 ? [Object.assign(document.createElement('p'), { textContent: 'What will happen:' })] : []), list);
    const [keep, go] = box.querySelectorAll('button');
    keep.textContent = no;
    go.textContent = yes;
    go.className = danger ? 'danger' : '';
    agreed = then;
    box.returnValue = '';
    box.showModal();
  }
  const dayText = (day) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  let sure = null; // the result button that was agreed to

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (form.dataset.confirm && form.elements.sure && form.elements.sure.value !== '1') {
      event.preventDefault();
      ask({ title: form.dataset.title || 'Are you sure?', lines: [form.dataset.confirm], yes: form.dataset.yes || 'Delete', no: 'Keep it', danger: true }, () => {
        form.elements.sure.value = '1';
        form.submit();
      });
      return;
    }
    const button = event.submitter;
    if (button?.dataset.ask && sure !== button && !form.dataset.sent) {
      const picked = form.elements.next_call?.value;
      // A meeting without a date is refused by the server, which says what is missing.
      if (picked || button.dataset.askDate === undefined) {
        event.preventDefault();
        ask({ title: button.dataset.askTitle, lines: button.dataset.ask.replace('{day}', picked ? dayText(picked) : button.dataset.askDay).split('\n'), yes: button.dataset.askYes || 'Yes, save', no: 'Cancel' }, () => {
          sure = button;
          form.requestSubmit(button);
          sure = null;
        });
        return;
      }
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

  // A filter shows its result at once. What was typed in the search still looks through everyone.
  document.addEventListener('change', (event) => {
    const form = event.target.closest('form[data-auto]');
    if (form && event.target.matches('select')) form.requestSubmit(form.elements.q.value.trim() ? form.elements.find : undefined);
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

  // The Email replies page looks for new replies every minute while it is open. It shows them by
  // itself when nobody is in the middle of something, and with a button otherwise.
  const tail = document.querySelector('[data-fresh]');
  if (tail) {
    const show = () => { const url = new URL(location.href); url.searchParams.delete('ok'); location.replace(url); };
    let asked = Date.now();
    const look = async () => {
      if (document.hidden || document.querySelector('.fresh')) return;
      asked = Date.now();
      try {
        const answer = await fetch(tail.dataset.from, { headers: { Accept: 'application/json' } });
        if (!answer.ok || !answer.headers.get('content-type')?.includes('json')) return;
        const { mark, checked } = await answer.json();
        const when = tail.querySelector('[data-checked]');
        if (when && checked) when.textContent = checked;
        if (mark === tail.dataset.fresh) return;
        const busy = scrollY > 80 || document.querySelector('dialog[open], :popover-open') || document.activeElement?.matches('input, select, textarea') || document.querySelector('#q')?.value;
        if (!busy) { show(); return; }
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'fresh';
        button.textContent = 'This list has changed. Show the new one';
        button.addEventListener('click', show);
        const status = document.createElement('div');
        status.setAttribute('role', 'status');
        document.getElementById('main').prepend(status);
        status.append(button);
      } catch { /* no connection: the next look tries again */ }
    };
    setTimeout(look, 20_000);
    setInterval(look, 60_000);
    document.addEventListener('visibilitychange', () => { if (Date.now() - asked > 20_000) look(); });
  }

  // Numbers count up once. The page already holds the final number, so nothing depends on this.
  if (matchMedia('(prefers-reduced-motion: no-preference)').matches && !document.hidden) {
    document.querySelectorAll('[data-count]').forEach((node) => {
      const end = Number(node.dataset.count);
      const last = node.textContent;
      if (!(end > 4)) return;
      const start = performance.now();
      const step = (now) => {
        const part = Math.min(1, Math.max(0, now - start) / 1100);
        node.textContent = part < 1 ? Math.round(end * (1 - (1 - part) ** 3)).toLocaleString('en-IN') : last;
        if (part < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  // The value under the pointer in a graph. The same numbers are in the table below it.
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('aria-hidden', 'true');
  tip.append(document.createElement('b'), document.createElement('span'));
  document.addEventListener('pointerover', (event) => {
    const mark = event.target.closest?.('[data-tip]');
    if (!mark) { tip.remove(); return; }
    tip.firstChild.textContent = mark.dataset.tip;
    tip.lastChild.textContent = mark.dataset.tipLabel;
    document.body.append(tip);
    const box = mark.getBoundingClientRect();
    const left = Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, box.left + box.width / 2 - tip.offsetWidth / 2));
    tip.style.transform = `translate(${left}px, ${Math.max(8, box.top - tip.offsetHeight - 6)}px)`;
  });
  addEventListener('scroll', () => tip.remove(), { passive: true });

  // Open the section a link points to, such as #contact-3.
  const openTarget = () => {
    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (target && target.tagName === 'DETAILS') target.open = true;
  };
  openTarget();
  addEventListener('hashchange', openTarget);
})();
