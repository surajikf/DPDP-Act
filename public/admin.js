// Small helpers for the admin. Every form also works without this file.
(() => {
  // Ask before deleting, and before saving a result. Without this script the server shows its own
  // confirm page for deleting. The safe button has the focus, so a stray Enter changes nothing.
  const box = document.createElement('dialog');
  box.innerHTML = '<form method="dialog"><h2 id="ask-title"></h2><div id="ask-text"></div><div class="day" hidden><label for="ask-day"></label><div class="quick"></div><input id="ask-day" type="date"><p class="hint" role="status"></p></div><div class="note" hidden><label for="ask-note">What did they say? (optional)</label><textarea id="ask-note" rows="2" maxlength="1000"></textarea></div><div class="actions"><button value="" class="light" formnovalidate autofocus></button><button value="yes"></button></div></form>';
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-labelledby', 'ask-title');
  box.setAttribute('aria-describedby', 'ask-text');
  let agreed = null;
  let noteFor = null; // the form the note belongs to
  // Puts a value in a form, also when it has no field for it yet.
  const put = (form, name, value) => {
    const field = form.elements[name] || Object.assign(document.createElement('input'), { type: 'hidden', name });
    field.value = value;
    if (!field.form) form.append(field);
  };
  box.addEventListener('close', () => {
    // Kept after Cancel too, so nothing has to be typed twice.
    if (noteFor) put(noteFor, 'note', box.querySelector('#ask-note').value);
    if (box.returnValue === 'yes') agreed?.();
    agreed = null;
  });
  // {day} in a line becomes a date that can change while the box is open.
  function withDay(node, line) {
    const [before, after] = line.split('{day}');
    node.append(before);
    if (after === undefined) return node;
    const day = document.createElement('b');
    day.dataset.planned = '';
    node.append(day, after);
    return node;
  }
  function ask({ title, lines, yes, no, danger = false, day, must = false, note = null }, then) {
    if (!box.isConnected) document.body.append(box);
    box.querySelector('h2').textContent = title;
    const list = document.createElement(lines.length > 1 ? 'ul' : 'p');
    if (lines.length > 1) list.append(...lines.map((line) => withDay(document.createElement('li'), line)));
    else withDay(list, lines[0]);
    box.querySelector('#ask-text').replaceChildren(...(lines.length > 1 ? [Object.assign(document.createElement('p'), { textContent: 'What will happen:' })] : []), list);
    const [keep, go] = box.querySelectorAll('button');
    keep.textContent = no;
    go.textContent = yes;
    go.className = danger ? 'danger' : '';
    agreed = then;
    box.returnValue = '';
    noteFor = note;
    box.querySelector('.note').hidden = !note;
    box.querySelector('#ask-note').value = note?.elements.note?.value || '';
    const field = box.querySelector('#ask-day');
    const planned = list.querySelector('[data-planned]');
    box.querySelector('.day').hidden = !planned;
    field.disabled = !planned;
    if (planned) chooseDay(field, planned, day, must);
    box.showModal();
    if (planned && must && !day) box.querySelector('.quick button').focus();
  }
  // The day inside the box: a few quick days, or any other day. The line above it follows.
  function chooseDay(field, planned, day, must) {
    const from = (days) => new Date(Date.now() + days * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
    const quick = [['Tomorrow', from(1)], ['In 3 days', from(3)], ['Next Monday', from(((8 - weekday(from(0))) % 7) || 7)], ['In a week', from(7)]]
      .filter(([, date], i, all) => all.findIndex(([, other]) => other === date) === i);
    const show = () => {
      planned.textContent = field.value ? dayText(field.value) : 'the day you choose below';
      box.querySelectorAll('.quick button').forEach((b) => b.setAttribute('aria-pressed', String(b.value === field.value)));
      box.querySelector('.day .hint').textContent = field.value && weekday(field.value) === 0 ? 'This is a Sunday.' : '';
    };
    box.querySelector('.day label').textContent = must ? 'Which day is the meeting?' : 'Another day?';
    field.min = from(0);
    field.required = true;
    field.value = day || '';
    box.querySelector('.quick').replaceChildren(...quick.map(([label, date]) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'light', value: date });
      b.append(label, Object.assign(document.createElement('small'), { textContent: dayText(date) }));
      b.addEventListener('click', () => { field.value = date; show(); });
      return b;
    }));
    field.oninput = show;
    // Enter in the day field means yes, not the Cancel button beside it.
    field.onkeydown = (event) => { if (event.key === 'Enter') { event.preventDefault(); box.querySelector('button[value=yes]').click(); } };
    show();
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
      event.preventDefault();
      const { ask: lines, askTitle: title, askYes: yes, askDay: usual, askDate: must, askNote } = button.dataset;
      // {to} is the address as it is typed now.
      ask({ title, lines: lines.replace('{to}', form.elements.to?.value.trim() || '').split('\n'), yes: yes || 'Yes, save', no: 'Cancel', day: form.elements.next_call?.value || usual, must: must !== undefined, note: askNote === undefined ? null : form }, () => {
        if (lines.includes('{day}')) put(form, 'next_call', box.querySelector('#ask-day').value);
        sure = button;
        form.requestSubmit(button);
        sure = null;
      });
      return;
    }
    if (form.method !== 'post') return;
    // A second tap must not save twice. The pressed button stays enabled until its value is sent.
    if (form.dataset.sent) { event.preventDefault(); return; }
    form.dataset.sent = '1';
    edited.delete(form);
    if (event.submitter) {
      event.submitter.setAttribute('aria-busy', 'true');
      if (event.submitter.dataset.busy) {
        event.submitter.dataset.label = event.submitter.textContent;
        event.submitter.textContent = event.submitter.dataset.busy;
      }
    }
  });
  // Going to Google takes a moment, so show that the tap worked.
  const google = document.querySelector('.google');
  google?.addEventListener('click', (event) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey) google.setAttribute('aria-busy', 'true'); });
  addEventListener('pageshow', () => google?.removeAttribute('aria-busy'));
  // Coming back with the Back button must leave the forms usable.
  addEventListener('pageshow', () => document.querySelectorAll('form[data-sent]').forEach((f) => {
    delete f.dataset.sent;
    f.querySelectorAll('[aria-busy]').forEach((b) => {
      b.removeAttribute('aria-busy');
      if (b.dataset.label) b.textContent = b.dataset.label;
    });
  }));

  // In a list the result buttons appear under the person who was just called. They are still there
  // when the phone comes back to this page after the call.
  const CALLED = 'called';
  const keep = (value) => { try { if (value) sessionStorage.setItem(CALLED, JSON.stringify({ id: value, at: Date.now() })); else sessionStorage.removeItem(CALLED); } catch { /* storage is off */ } };
  function openResult(id) {
    document.querySelectorAll('form.after').forEach((f) => { f.hidden = f.id !== id; });
    document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
  }
  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-called]');
    if (!link) return;
    openResult(link.dataset.called);
    keep(link.dataset.called);
  });
  if (document.querySelector('form.after')) {
    if (document.querySelector('.saved')) keep('');
    else try {
      const last = JSON.parse(sessionStorage.getItem(CALLED));
      if (last && Date.now() - last.at < 3_600_000 && document.getElementById(last.id)) openResult(last.id);
    } catch { /* storage is off */ }
  }

  // The small menus close with a click beside them, or with Escape.
  const closeMenus = (except) => document.querySelectorAll('details.menu[open]').forEach((m) => { if (m !== except) m.open = false; });
  document.addEventListener('click', (event) => closeMenus(event.target.closest('details.menu')));
  document.addEventListener('keydown', (event) => {
    const open = event.key === 'Escape' && document.querySelector('details.menu[open]');
    if (!open) return;
    open.open = false;
    open.querySelector('summary').focus();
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

  document.querySelectorAll('[data-copy-text]').forEach((button) => {
    const text = document.getElementById(button.dataset.copyText);
    button.hidden = false;
    button.addEventListener('click', async () => {
      const label = button.textContent;
      try { await navigator.clipboard.writeText(text.value); button.textContent = 'Copied'; } catch { text.select(); button.textContent = 'Select the text to copy it'; }
      setTimeout(() => { button.textContent = label; }, 2000);
    });
  });

  // WhatsApp opens with the number and the words as they are now.
  document.querySelectorAll('[data-chat]').forEach((form) => {
    const { to, text } = form.elements;
    const wrong = form.querySelector('[role=alert]');
    to.addEventListener('input', () => { wrong.hidden = true; });
    form.addEventListener('submit', (event) => event.preventDefault());
    form.querySelector('[data-send]').addEventListener('click', (event) => {
      const link = event.currentTarget;
      const abroad = /^\s*(\+|00)/.test(to.value);
      const digits = to.value.replace(/\D/g, '').replace(/^0+/, '');
      if (digits.length < (abroad ? 8 : 10) || digits.length > 15) {
        event.preventDefault();
        wrong.hidden = false;
        to.focus();
        return;
      }
      link.href = `https://wa.me/${!abroad && digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(text.value.replace(/\r\n?/g, '\n'))}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    });
    const copy = form.querySelector('[data-copy]');
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(text.value); copy.textContent = 'Copied'; } catch { text.select(); copy.textContent = 'Select the text to copy it'; }
      setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
    });
  });

  // Gmail opens with the address and the words as they are now, not as the page first showed them.
  document.querySelectorAll('[data-gmail]').forEach((link) => link.addEventListener('click', () => {
    const { to, subject, body } = link.closest('form').elements;
    const url = new URL(link.href);
    const account = url.searchParams.get('authuser');
    const part = encodeURIComponent;
    link.href = `${url.origin}${url.pathname}?${account ? `authuser=${part(account)}&` : ''}view=cm&fs=1&to=${part(to.value.trim())}&su=${part(subject.value)}&body=${part(body.value.replace(/\r?\n/g, '\r\n'))}`;
  }));

  // Settings: a word such as {name} goes in where the cursor is, and the example follows the typing.
  const letter = document.querySelector('form[data-preview]');
  if (letter) {
    let field = letter.elements.body;
    letter.addEventListener('focusin', (event) => { if (event.target.matches('[name=subject], [name=title], [name=body]')) field = event.target; });
    letter.querySelectorAll('[data-word]').forEach((button) => {
      button.hidden = false;
      button.addEventListener('click', () => {
        field.setRangeText(button.dataset.word, field.selectionStart, field.selectionEnd, 'end');
        field.focus();
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
    let wait;
    let turn = 0;
    letter.addEventListener('input', () => {
      clearTimeout(wait);
      wait = setTimeout(async () => {
        const mine = turn += 1;
        const form = new FormData(letter);
        form.set('kind', 'settings-preview');
        try {
          const answer = await fetch(letter.action, { method: 'POST', body: form });
          if (!answer.ok || mine !== turn) return;
          const { subject, html } = await answer.json();
          const title = document.querySelector('[data-subject]'); // a WhatsApp message has none
          if (title) title.textContent = subject;
          document.querySelector('iframe[srcdoc]').srcdoc = html;
        } catch { /* no connection: the example stays as it was */ }
      }, 400);
    });
  }

  // Warn before leaving with something typed but not saved.
  const edited = new Set();
  document.addEventListener('input', (event) => {
    const form = event.target.form;
    if (form && form.method === 'post' && !form.matches('[data-letter]')) edited.add(form);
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
        const busy = scrollY > 80 || document.querySelector('dialog[open], :popover-open, details.menu[open], form.after:not([hidden])') || document.activeElement?.matches('input, select, textarea') || document.querySelector('#q')?.value;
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

  // The people who get the alerts: one box each, with buttons to add and remove. Nothing is kept until Save.
  document.querySelectorAll('[data-people]').forEach((group) => {
    const list = group.querySelector('.ones');
    const add = group.querySelector('[data-add]');
    const boxes = () => [...list.querySelectorAll('.one')];
    const tidy = () => {
      const all = boxes();
      add.hidden = all.length >= Number(group.dataset.people);
      all.forEach((one, i) => {
        const input = one.querySelector('input');
        const remove = one.querySelector('[data-remove]');
        input.setAttribute('aria-label', `Email address ${i + 1}`);
        remove.hidden = all.length === 1 && !input.value;
        remove.setAttribute('aria-label', `Remove ${input.value || 'this empty box'}`);
      });
    };
    add.addEventListener('click', () => {
      // An empty box is used first, so that they do not pile up.
      let one = boxes().find((x) => !x.querySelector('input').value);
      if (!one) {
        one = boxes()[0].cloneNode(true);
        one.querySelector('input').value = '';
        list.append(one);
      }
      tidy();
      one.querySelector('input').focus();
    });
    list.addEventListener('click', (event) => {
      const one = event.target.closest('[data-remove]')?.closest('.one');
      if (!one) return;
      const at = boxes().indexOf(one);
      if (boxes().length > 1) one.remove(); else one.querySelector('input').value = '';
      tidy();
      const near = (boxes()[at] || boxes().at(-1)).querySelector('input');
      near.dispatchEvent(new Event('input', { bubbles: true })); // counts as a change that is not saved yet
      near.focus();
    });
    list.addEventListener('input', tidy);
    tidy();
  });

  // Summary and Detailed on a person's page. Both are already here, so nothing typed is lost. Without
  // JavaScript the same links load the page again.
  const showView = (id) => {
    document.querySelectorAll('[data-view]').forEach((box) => { box.hidden = box.dataset.view !== id; });
    document.querySelectorAll('.switch-view a').forEach((a) => { if (a.dataset.tab === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    const url = new URL(location.href);
    if (id === 'details') url.searchParams.set('tab', id); else url.searchParams.delete('tab');
    url.searchParams.delete('ok');
    url.hash = '';
    history.replaceState(null, '', url);
  };
  document.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
    const link = event.target.closest('a[data-tab], a[href="#summary"]');
    if (!link || !document.querySelector('.switch-view')) return;
    event.preventDefault();
    showView(link.dataset.tab || 'summary');
    if (link.hash) document.querySelector(link.hash)?.scrollIntoView({ block: 'start' });
  });

  // Open the section a link points to, such as #contact-3.
  const openTarget = () => {
    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    const box = target && target.closest('details');
    if (box) { box.open = true; target.scrollIntoView({ block: 'center' }); if (target.matches('input')) target.focus(); }
  };
  openTarget();
  addEventListener('hashchange', openTarget);
})();
