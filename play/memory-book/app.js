/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// app.js — screens and shared helpers: the bookshelf, the cover & title
// form, pop-up menus, and moving between screens.
'use strict';

const COLORS = [
  { name: 'Berry', hex: '#8c3b3b' },
  { name: 'Amber', hex: '#b5651d' },
  { name: 'Forest', hex: '#3f6b4e' },
  { name: 'Navy', hex: '#2f4f6f' },
  { name: 'Plum', hex: '#6b4c7a' },
  { name: 'Rose', hex: '#c48b9f' },
  { name: 'Graphite', hex: '#4a4a4a' },
  { name: 'Sand', hex: '#d9c7a7' }
];

// ---------- Small helpers ----------

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// Dark text on light covers, light text on dark covers.
function inkFor(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 160 ? '#2b2622' : '#fbf8f3';
}

// Fills an <img> with a stored photo once it has loaded from the device.
function setImg(img, id, size) {
  if (!id) return;
  Store.photoURL(id, size).then(url => { if (url) img.src = url; });
}

// When every photo in a group is tall (like most phone photos), the page puts
// them side by side instead of stacking them, so less of each photo is cut off.
function arrangeForTall(box) {
  const imgs = Array.from(box.querySelectorAll('img'));
  if (imgs.length < 2) return;
  let waiting = imgs.length;
  const check = () => {
    if (--waiting > 0) return;
    const tall = imgs.every(i => i.naturalWidth && i.naturalHeight > i.naturalWidth * 1.05);
    box.classList.toggle('tall', tall);
  };
  imgs.forEach(i => {
    if (i.complete && i.naturalWidth) check();
    else {
      i.addEventListener('load', check, { once: true });
      i.addEventListener('error', check, { once: true });
    }
  });
}

// A page that covers a few days: "3–7 July 2024", "28 June – 2 July 2024".
function niceDateRange(from, to) {
  if (!to || to === from) return niceDate(from);
  const a = from.split('-').map(Number), b = to.split('-').map(Number);
  if (!a[2] || !b[2]) return niceDate(from);
  const fmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  if (fmt.formatRange) return fmt.formatRange(new Date(a[0], a[1] - 1, a[2]), new Date(b[0], b[1] - 1, b[2]));
  return `${niceDate(from)} – ${niceDate(to)}`;
}

// "2024-07-03" -> "3 July 2024" (in the phone's language)
function niceDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

function toast(msg) {
  const old = document.querySelector('.toast');
  if (old) old.remove();
  const t = el(`<div class="toast" role="status">${esc(msg)}</div>`);
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}

// Opens the phone's photo picker. Resolves with the chosen files.
function pickFiles(multiple) {
  return new Promise(resolve => {
    const input = el(`<input type="file" accept="image/*" ${multiple ? 'multiple' : ''} hidden>`);
    document.body.appendChild(input);
    input.addEventListener('change', () => { resolve(Array.from(input.files || [])); input.remove(); });
    input.addEventListener('cancel', () => { resolve([]); input.remove(); });
    input.click();
  });
}

// Shows "Adding photos… 3 of 10" while photos are processed.
async function addPhotosWithProgress(files) {
  const box = el(`<div class="busy" role="alertdialog" aria-label="Adding photos">
      <div class="busy-card"><div class="spinner"></div><p>Adding photos…</p></div></div>`);
  document.body.appendChild(box);
  const label = box.querySelector('p');
  try {
    const res = await Store.addPhotoFiles(files, (i, n) => { label.textContent = `Adding photo ${i} of ${n}…`; });
    if (res.failed) toast(`${res.failed} photo${res.failed > 1 ? 's' : ''} could not be added.`);
    return res.ids;
  } finally {
    box.remove();
  }
}

// Opens the file picker for one backup file. Resolves with the file, or null.
function pickBackupFile() {
  return new Promise(resolve => {
    const input = el('<input type="file" accept=".json,.memorybook,application/json" hidden>');
    document.body.appendChild(input);
    input.addEventListener('change', () => { resolve((input.files || [])[0] || null); input.remove(); });
    input.addEventListener('cancel', () => { resolve(null); input.remove(); });
    input.click();
  });
}

// Shows a spinner with a message while something slow runs.
async function withBusy(message, work) {
  const box = el(`<div class="busy" role="alertdialog" aria-label="${esc(message)}">
      <div class="busy-card"><div class="spinner"></div><p>${esc(message)}</p></div></div>`);
  document.body.appendChild(box);
  try { return await work(); } finally { box.remove(); }
}

// Saves one book and its photos as a backup file in the phone's Files / Downloads.
async function saveBackup(bookId) {
  const book = Store.getBook(bookId);
  if (!book) return;
  try {
    const blob = await withBusy('Making the backup…', () => Store.exportBook(bookId));
    if (!blob) return;
    const safe = (book.title || 'book').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'book';
    const name = `memory-book-${safe}-${new Date().toISOString().slice(0, 10)}.json`;
    const url = URL.createObjectURL(blob);
    const a = el(`<a href="${url}" download="${esc(name)}" hidden></a>`);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    Store.markBackedUp(bookId);
    toast('Backup saved. Keep the file somewhere safe.');
  } catch (e) {
    console.warn(e);
    alert('The backup could not be made. Try again, or free up some space.');
  }
}

// Reads a backup file and adds its book to the bookshelf.
async function restoreBackup() {
  const file = await pickBackupFile();
  if (!file) return;
  try {
    const book = await withBusy('Reading the backup…', async () => Store.importBackup(await file.text()));
    Store.markBackedUp(book.id);
    toast(`"${book.title}" is back on your bookshelf.`);
    App.route();
  } catch (e) {
    console.warn(e);
    alert(e && e.message ? e.message : 'This backup could not be read.');
  }
}

// A menu that slides up from the bottom of the screen.
const Sheet = {
  open(title, actions) {
    Sheet.close();
    const box = el(`<div class="sheet-backdrop">
        <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${esc(title)}">
          <p class="sheet-title">${esc(title)}</p>
          <div class="sheet-actions"></div>
          <button class="btn btn-ghost sheet-cancel" type="button">Cancel</button>
        </div></div>`);
    const list = box.querySelector('.sheet-actions');
    for (const a of actions) {
      if (!a) continue;
      const b = el(`<button type="button" class="btn ${a.danger ? 'btn-danger-soft' : 'btn-soft'}">${esc(a.label)}</button>`);
      b.addEventListener('click', () => { Sheet.close(); a.run(); });
      list.appendChild(b);
    }
    box.addEventListener('click', e => { if (e.target === box) Sheet.close(); });
    box.querySelector('.sheet-cancel').addEventListener('click', Sheet.close);
    document.body.appendChild(box);
    requestAnimationFrame(() => box.classList.add('open'));
    const first = list.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  },
  close() {
    const box = document.querySelector('.sheet-backdrop');
    if (box) box.remove();
  }
};

// ---------- Bookshelf ----------

const Shelf = {
  render(root) {
    const books = Store.getBooks();
    root.innerHTML = '';
    const screen = el(`<div class="screen">
        <header class="topbar"><h1 class="brand">Memory Book</h1></header>
        <main class="shelf-wrap"></main>
        <div class="bottom-bar"><a class="btn btn-primary btn-big" href="#/new">+ New book</a></div>
      </div>`);
    const main = screen.querySelector('main');

    if (!books.length) {
      main.appendChild(el(`<div class="empty">
          <div class="empty-book" aria-hidden="true"></div>
          <h2>Your bookshelf is empty</h2>
          <p>Make a book from your photos. Everything stays on this phone.</p>
        </div>`));
    } else {
      const memories = Shelf.memories(books);
      if (memories) main.appendChild(memories);
      const grid = el('<ul class="shelf" aria-label="Your books"></ul>');
      for (const b of books) {
        const pages = (b.pages || []).length;
        const li = el(`<li class="shelf-item">
            <a class="cover" href="#/book/${esc(b.id)}/read" style="--cover:${esc(b.color)};--cover-ink:${inkFor(b.color)}"
               aria-label="Read ${esc(b.title)}">
              ${b.coverPhotoId ? '<img class="cover-photo" alt="">' : ''}
              <span class="cover-title">${esc(b.title)}</span>
              ${b.subtitle ? `<span class="cover-sub">${esc(b.subtitle)}</span>` : ''}
            </a>
            <div class="shelf-meta">
              <span>${pages} page${pages === 1 ? '' : 's'}</span>
              <a class="btn btn-small" href="#/book/${esc(b.id)}">Edit</a>
            </div>
          </li>`);
        if (b.coverPhotoId) setImg(li.querySelector('img'), b.coverPhotoId, 'thumb');
        grid.appendChild(li);
      }
      main.appendChild(grid);
    }
    const stale = books.filter(b => Store.needsBackup(b)).length;
    const keep = el(`<section class="keep-safe">
        <p><strong>Your books live only on this device, in this browser.</strong>
        Clearing browser data or losing the phone would lose them, so save a backup file now and then.</p>
        ${stale ? `<p class="keep-safe-count">${stale} book${stale === 1 ? ' has' : 's have'} changes with no backup yet. Open a book and tap "Save a backup".</p>` : ''}
        <button type="button" class="btn btn-soft" data-act="restore">Bring back a book from a backup</button>
      </section>`);
    keep.querySelector('[data-act="restore"]').addEventListener('click', restoreBackup);
    main.appendChild(keep);
    root.appendChild(screen);
    Store.cleanUp();
  },

  // "On this day": pages from earlier years dated today. If there are none,
  // pages from this week in earlier years. Tapping one opens the book at that page.
  memories(books, today) {
    today = today || new Date();
    const year = today.getFullYear();
    const key = d => `${d.getMonth() + 1}-${d.getDate()}`;
    const parse = s => {
      const [y, m, d] = String(s || '').split('-').map(Number);
      return y && m && d ? new Date(y, m - 1, d) : null;
    };
    const find = offsets => {
      const wanted = new Set(offsets.map(o => { const d = new Date(today); d.setDate(d.getDate() + o); return key(d); }));
      const hits = [];
      for (const b of books) {
        (b.pages || []).forEach((p, i) => {
          const from = parse(p.date);
          if (!from || from.getFullYear() >= year || !p.photos.some(Boolean)) return;
          const to = parse(p.dateEnd) || from;
          for (const d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
            if (wanted.has(key(d))) { hits.push({ b, p, i, y: d.getFullYear(), exact: !p.dateEnd }); break; }
          }
        });
      }
      // Pages from a single day first, newest year first, at most one per year.
      hits.sort((x, z) => (z.exact - x.exact) || (z.y - x.y));
      const seen = new Set();
      return hits.filter(h => !seen.has(h.y) && seen.add(h.y)).slice(0, 3);
    };
    let title = 'On this day';
    let hits = find([0]);
    if (!hits.length) { title = 'This week, in years past'; hits = find([-3, -2, -1, 1, 2, 3]); }
    if (!hits.length) return null;

    const card = el(`<section class="memories" aria-label="${title}"><h2>${title}</h2><ul></ul></section>`);
    const list = card.querySelector('ul');
    for (const h of hits) {
      const ago = year - h.y;
      const li = el(`<li><a class="memory" href="#/book/${esc(h.b.id)}/read/${h.i}">
          <img alt=""><span><strong>${ago} year${ago === 1 ? '' : 's'} ago</strong>
          <span class="memory-date"></span><span class="memory-book"></span></span></a></li>`);
      li.querySelector('.memory-date').textContent = niceDateRange(h.p.date, h.p.dateEnd);
      li.querySelector('.memory-book').textContent = h.p.caption || h.b.title;
      setImg(li.querySelector('img'), h.p.photos.find(Boolean), 'thumb');
      list.appendChild(li);
    }
    return card;
  }
};

// ---------- New book / cover & title ----------

const BookForm = {
  render(root, book) {
    const isNew = !book;
    const draft = book
      ? { title: book.title, subtitle: book.subtitle, color: book.color, coverPhotoId: book.coverPhotoId, theme: Sheets.theme(book) }
      : { title: '', subtitle: '', color: COLORS[0].hex, coverPhotoId: null, theme: 'plain' };
    const back = isNew ? '#/' : `#/book/${book.id}`;

    root.innerHTML = '';
    const screen = el(`<div class="screen">
        <header class="topbar">
          <a class="btn btn-ghost btn-back" href="${back}">← ${isNew ? 'Bookshelf' : 'Back'}</a>
          <h1>${isNew ? 'New book' : 'Cover & title'}</h1>
        </header>
        <main class="form-wrap">
          <div class="cover cover-preview"><img class="cover-photo" alt="" hidden>
            <span class="cover-title"></span><span class="cover-sub"></span></div>
          <form class="form" novalidate>
            <label class="field"><span>Title</span>
              <input name="title" type="text" maxlength="80" required placeholder="Summer at the lake" autocomplete="off"></label>
            <label class="field"><span>Subtitle <em>(optional)</em></span>
              <input name="subtitle" type="text" maxlength="120" placeholder="July 2024" autocomplete="off"></label>
            <fieldset class="field"><legend>Cover colour</legend><div class="swatches"></div></fieldset>
            <fieldset class="field"><legend>Page style</legend><div class="themes">
              ${[['plain', 'Plain'], ['scrapbook', 'Scrapbook'], ['polaroid', 'Polaroid']].map(([v, n]) => `
                <label class="theme-opt"><input type="radio" name="theme" value="${v}" ${draft.theme === v ? 'checked' : ''}>
                  <span class="theme-mini theme-${v}" aria-hidden="true"><i></i><i></i></span><b>${n}</b></label>`).join('')}
            </div></fieldset>
            <div class="field"><span class="label">Cover photo <em>(optional)</em></span>
              <div class="row">
                <button type="button" class="btn btn-soft" data-act="cover">Choose photo</button>
                <button type="button" class="btn btn-ghost" data-act="nocover" hidden>Remove</button>
              </div></div>
            <p class="form-error" hidden>Please give your book a title.</p>
            <button class="btn btn-primary btn-big" type="submit">${isNew ? 'Create book' : 'Save'}</button>
          </form>
        </main></div>`);

    const form = screen.querySelector('form');
    const preview = screen.querySelector('.cover-preview');
    const pImg = preview.querySelector('img');
    const swatches = screen.querySelector('.swatches');
    form.title.value = draft.title;
    form.subtitle.value = draft.subtitle;

    for (const c of COLORS) {
      swatches.appendChild(el(`<label class="swatch" style="--c:${c.hex}" title="${c.name}">
          <input type="radio" name="color" value="${c.hex}" ${c.hex === draft.color ? 'checked' : ''} aria-label="${c.name}">
          <span></span></label>`));
    }

    function refresh() {
      preview.style.setProperty('--cover', draft.color);
      preview.style.setProperty('--cover-ink', inkFor(draft.color));
      preview.querySelector('.cover-title').textContent = form.title.value.trim() || 'Your title';
      preview.querySelector('.cover-sub').textContent = form.subtitle.value.trim();
      pImg.hidden = !draft.coverPhotoId;
      if (draft.coverPhotoId) setImg(pImg, draft.coverPhotoId, 'thumb');
      form.querySelector('[data-act="nocover"]').hidden = !draft.coverPhotoId;
      form.querySelector('[data-act="cover"]').textContent = draft.coverPhotoId ? 'Change photo' : 'Choose photo';
    }

    form.addEventListener('input', e => {
      if (e.target.name === 'color') draft.color = e.target.value;
      if (e.target.name === 'theme') draft.theme = e.target.value;
      screen.querySelector('.form-error').hidden = true;
      refresh();
    });
    form.querySelector('[data-act="cover"]').addEventListener('click', async () => {
      const files = await pickFiles(false);
      if (!files.length) return;
      const ids = await addPhotosWithProgress(files);
      if (ids[0]) { draft.coverPhotoId = ids[0]; refresh(); }
    });
    form.querySelector('[data-act="nocover"]').addEventListener('click', () => {
      draft.coverPhotoId = null; refresh();
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const title = form.title.value.trim();
      if (!title) {
        screen.querySelector('.form-error').hidden = false;
        form.title.focus();
        return;
      }
      const b = book || Store.newBook({});
      Object.assign(b, { title, subtitle: form.subtitle.value.trim(), color: draft.color, coverPhotoId: draft.coverPhotoId, theme: draft.theme });
      if (Store.saveBook(b)) {
        Store.cleanUp();
        location.replace(`#/book/${b.id}`);
        if (isNew) toast('Book created. Now add some photos.');
      }
    });

    root.appendChild(screen);
    refresh();
    if (isNew) form.title.focus();
  }
};

// ---------- Moving between screens ----------

const App = {
  lastScreen: '#/',
  start() {
    window.addEventListener('hashchange', App.route);
    App.route();
  },
  route() {
    const root = document.getElementById('app');
    Sheet.close();
    Reader.close();
    Store.releaseURLs();
    const parts = (location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);

    if (parts[0] === 'new') return BookForm.render(root, null);
    if (parts[0] === 'book' && parts[1]) {
      const book = Store.getBook(parts[1]);
      if (!book) { location.replace('#/'); return; }
      if (parts[2] === 'read') return Reader.open(root, book, App.lastScreen, parts[3] === undefined ? undefined : Number(parts[3]));
      if (parts[2] === 'print') return PrintView.render(root, book);
      App.lastScreen = location.hash;
      if (parts[2] === 'cover') return BookForm.render(root, book);
      return Editor.render(root, book);
    }
    App.lastScreen = '#/';
    window.scrollTo(0, 0);
    Shelf.render(root);
  }
};

document.addEventListener('DOMContentLoaded', () => App.start());
