/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// Shelves: all titles grouped by status or by genre, each shelf folds open.
// Uses titles, persist, render, openForm (app.js) and updateTitleInfo (menu.js).

let shelfGroup = 'status';
let shelfSort = 'rating';
const openShelfKeys = new Set();
let genreFetching = false;
let genreMessage = '';

function shelfSorted(list) {
  const out = [...list];
  if (shelfSort === 'name') out.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  else if (shelfSort === 'updated') out.sort((a, b) => b.updatedAt - a.updatedAt);
  else out.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name));
  return out;
}

function shelfGroups() {
  if (shelfGroup === 'status') {
    return STATUSES.map(s => ({ key: 'status:' + s.id, label: s.label, items: titles.filter(t => t.status === s.id) }));
  }
  const map = new Map();
  for (const t of titles) for (const g of t.genres) {
    const k = g.toLowerCase();
    if (!map.has(k)) map.set(k, { key: 'genre:' + k, label: g, items: [] });
    map.get(k).items.push(t);
  }
  const groups = [...map.values()].sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label));
  const none = titles.filter(t => !t.genres.length);
  if (none.length) groups.push({ key: 'genre:none', label: 'No genre yet', items: none, none: true });
  return groups;
}

function shelfRowHtml(t) {
  const bits = [typeInfo(t.type).label];
  if (shelfGroup === 'genre') bits.push(statusLabel(t.status, t.type));
  return `<button type="button" class="shelf-row" data-shelfedit="${t.id}">
    ${coverHtml(t, 'rcover')}
    <span class="rinfo">
      <b>${esc(t.name)}</b>
      <small>${esc(bits.join(' · '))}${t.rating !== null ? ` · <span class="rating">★ ${t.rating}</span>` : ''}</small>
      ${t.notes ? `<small class="shelf-note">${esc(t.notes)}</small>` : ''}
    </span>
  </button>`;
}

function avgRating(items) {
  const rated = items.filter(t => t.rating !== null);
  return rated.length ? (rated.reduce((s, t) => s + t.rating, 0) / rated.length).toFixed(1) : null;
}

function renderShelves() {
  document.querySelectorAll('[data-groupby]').forEach(b => {
    const on = b.dataset.groupby === shelfGroup;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $('#shelf-sort').value = shelfSort;

  const box = $('#shelves');
  if (!titles.length) {
    box.innerHTML = '<p class="rec-note">Your list is empty. Add or swipe some titles first.</p>';
    return;
  }
  const groups = shelfGroups().filter(g => g.items.length);
  let html = groups.map(g => {
    const avg = avgRating(g.items);
    const linkable = g.none ? g.items.filter(t => t.source).length : 0;
    const extra = g.none
      ? `<p class="muted small shelf-hint">Genres are filled in by Look up and Swipe. You can also type them when you edit a title.</p>` +
        (linkable ? `<button type="button" class="pill-btn accent" id="btn-find-genres"${genreFetching ? ' disabled' : ''}>${genreFetching ? 'Finding genres…' : `Find genres for ${linkable} title${linkable === 1 ? '' : 's'}`}</button>` : '')
      : '';
    return `<details class="shelf" data-shelfkey="${esc(g.key)}"${openShelfKeys.has(g.key) ? ' open' : ''}>
      <summary><span class="shelf-name">${esc(g.label)}</span><span class="shelf-meta">${avg ? `★ ${avg} · ` : ''}<b>${g.items.length}</b></span></summary>
      <div class="shelf-items">${extra}${shelfSorted(g.items).map(shelfRowHtml).join('')}</div>
    </details>`;
  }).join('');
  if (genreMessage) html = `<p class="rec-note">${esc(genreMessage)}</p>` + html;
  box.innerHTML = html;
}

async function findMissingGenres() {
  const list = titles.filter(t => !t.genres.length && t.source);
  if (!list.length || genreFetching) return;
  genreFetching = true;
  genreMessage = '';
  renderShelves();
  const { problems } = await updateTitleInfo(list);
  const found = list.filter(t => t.genres.length).length;
  genreFetching = false;
  genreMessage = `Found genres for ${found} of ${list.length} title${list.length === 1 ? '' : 's'}.` + (problems.length ? ' ' + problems.join(' ') : '');
  renderShelves();
}

// ---------- Wiring ----------

$('#btn-shelves').addEventListener('click', () => {
  genreMessage = '';
  renderShelves();
  $('#dlg-shelves').showModal();
});

$('#dlg-shelves').addEventListener('click', (e) => {
  const g = e.target.closest('[data-groupby]');
  if (g) { shelfGroup = g.dataset.groupby; genreMessage = ''; renderShelves(); return; }
  const row = e.target.closest('[data-shelfedit]');
  if (row) { openForm(row.dataset.shelfedit); return; }
  if (e.target.closest('#btn-find-genres')) findMissingGenres();
});

// Remember which shelves are open, so they stay open after editing a title.
$('#shelves').addEventListener('toggle', (e) => {
  const d = e.target.closest('details[data-shelfkey]');
  if (!d) return;
  if (d.open) openShelfKeys.add(d.dataset.shelfkey);
  else openShelfKeys.delete(d.dataset.shelfkey);
}, true);

$('#shelf-sort').addEventListener('change', (e) => { shelfSort = e.target.value; renderShelves(); });

// After editing a title from a shelf, show the change.
$('#dlg-edit').addEventListener('close', () => { if ($('#dlg-shelves').open) renderShelves(); });
