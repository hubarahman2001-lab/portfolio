/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// Screens and buttons. Uses the data helpers from storage.js.

const $ = (sel) => document.querySelector(sel);

let titles = loadTitles();
const ui = loadUiPrefs();
let editingId = null; // id of the title open in the form, or null when adding

// ---------- Small helpers ----------

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function loadUiPrefs() {
  const defaults = { tab: 'all', sort: 'updated', type: '', tag: '', genre: '' };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(STORE_KEY + '.ui') || '{}') }; }
  catch (e) { return defaults; }
}

function saveUiPrefs() {
  try { localStorage.setItem(STORE_KEY + '.ui', JSON.stringify({ tab: ui.tab, sort: ui.sort, type: ui.type, tag: ui.tag, genre: ui.genre })); } catch (e) {}
}

function persist() {
  if (!saveTitles(titles)) showToast('Could not save. Your browser storage may be full.');
  if (typeof renderBackupBanner === 'function') renderBackupBanner();
  if (typeof scheduleShareUpload === 'function') scheduleShareUpload();
}

function unitShort(type) {
  const u = typeInfo(type).unit;
  return u === 'chapter' ? 'Ch' : 'Ep';
}

function unitWord(type) {
  return typeInfo(type).unit === 'chapter' ? 'chapter' : 'episode';
}

function progressText(t) {
  if (t.type === 'movie') return t.status === 'completed' ? 'Watched' : t.status === 'dropped' ? 'Dropped' : 'Not watched yet';
  if (t.status === 'dropped' && !t.progress) return `Dropped (tap to set which ${unitWord(t.type)})`;
  const parts = [];
  if (t.season && typeInfo(t.type).seasons) parts.push(`S${t.season}`);
  let p = `${unitShort(t.type)} ${t.progress}`;
  if (t.total) p += ` / ${t.total}`;
  else if (t.ongoing) p += ' · ongoing';
  parts.push(p);
  let text = parts.join(' · ');
  if (t.status === 'dropped') text = 'Stopped at ' + text;
  return text;
}

// Facts about the title itself: seasons, episodes or chapters, volumes, still coming out.
// `withTotal` adds the episode/chapter count (cards already show it in the progress line).
function aboutText(t, withTotal = true) {
  if (t.type === 'movie') return '';
  const comic = typeInfo(t.type).unit === 'chapter';
  const bits = [];
  if (t.seasonCount) bits.push(`${t.seasonCount} season${t.seasonCount === 1 ? '' : 's'}`);
  if (withTotal && t.total) bits.push(`${t.total} ${comic ? 'chapters' : 'episodes'}`);
  if (t.volumes) bits.push(`${t.volumes} volume${t.volumes === 1 ? '' : 's'}`);
  if (t.ongoing) bits.push(t.total ? 'still coming out' : `still coming out (${comic ? 'chapter' : 'episode'} count not known yet)`);
  else if (t.total || t.seasonCount) bits.push('finished');
  return bits.join(' · ');
}

function seasonBreakdown(t) {
  return (t.seasonEps || []).map((n, i) => `S${i + 1}: ${n} ep${n === 1 ? '' : 's'}`).join(' · ');
}

function progressPercent(t) {
  if (t.type === 'movie') return null;
  if (!t.total) return null;
  return Math.min(100, Math.round((t.progress / t.total) * 100));
}

function allTags(field = 'tags') {
  const map = new Map();
  for (const t of titles) for (const tag of t[field]) {
    const key = tag.toLowerCase();
    if (!map.has(key)) map.set(key, tag);
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b));
}

function coverHtml(t, cls) {
  const letter = esc(t.name.trim().charAt(0).toUpperCase() || '?');
  const img = t.cover ? `<img src="${esc(t.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
  return `<div class="${cls}" data-letter="${letter}">${img}<span class="cover-letter">${letter}</span></div>`;
}

// When a cover link is broken, hide the image and show the first letter.
document.addEventListener('error', (e) => {
  if (e.target.tagName === 'IMG' && e.target.parentElement) e.target.remove();
}, true);

function canPlusOne(t) {
  return t.status === 'active' || t.status === 'plan' || t.status === 'hold';
}

function plusLabel(t) {
  return t.type === 'movie' ? 'Watched' : '+1';
}

// ---------- Filtering ----------

function matchesSearchAndFilters(t) {
  const q = $('#search').value.trim().toLowerCase();
  if (q && !t.name.toLowerCase().includes(q)) return false;
  if (ui.type && t.type !== ui.type) return false;
  if (ui.tag && !t.tags.some(tag => tag.toLowerCase() === ui.tag.toLowerCase())) return false;
  if (ui.genre && !t.genres.some(g => g.toLowerCase() === ui.genre.toLowerCase())) return false;
  return true;
}

function sortTitles(list) {
  const out = [...list];
  if (ui.sort === 'name') out.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  else if (ui.sort === 'rating') out.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.updatedAt - a.updatedAt);
  else out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out;
}

function filtersActive() {
  return Boolean($('#search').value.trim() || ui.type || ui.tag || ui.genre);
}

// ---------- Rendering ----------

function heroHtml(t) {
  const pct = progressPercent(t);
  const bg = t.cover ? `style="background-image:url('${esc(t.cover)}')"` : '';
  const rating = t.rating !== null ? `<span class="hero-star">★ ${t.rating}</span>` : '';
  const cta = canPlusOne(t) ? 'Continue' : 'Open';
  return `
    <div class="hero-bg" ${bg}></div>
    <div class="hero-shade"></div>
    <div class="hero-inner">
      <div class="hero-poster">${coverHtml(t, 'hcover')}</div>
      <div class="hero-text">
        <span class="hero-kicker">✦ In the spotlight</span>
        <h2 class="hero-title">${esc(t.name)}</h2>
        <div class="hero-meta"><span>${esc(typeInfo(t.type).label)}</span>${rating}<span>${esc(progressText(t))}</span></div>
        ${pct !== null ? `<div class="hero-bar"><span style="width:${pct}%"></span></div>` : ''}
        <button type="button" class="hero-cta" data-open="${t.id}">▶ ${cta}</button>
      </div>
    </div>`;
}

function renderHero() {
  const el = $('#hero');
  const plain = ui.tab === 'all' && !filtersActive() && !($('#search').value || '').trim();
  if (!titles.length || !plain) { el.hidden = true; el.innerHTML = ''; return; }
  const score = (t) => (t.rating === null ? -1 : t.rating);
  const featured =
    titles.filter(t => t.status === 'active').sort((a, b) => score(b) - score(a) || b.updatedAt - a.updatedAt)[0] ||
    [...titles].sort((a, b) => score(b) - score(a) || b.updatedAt - a.updatedAt)[0];
  el.innerHTML = heroHtml(featured);
  el.hidden = false;
}

function render() {
  renderFilterOptions();
  renderHero();
  const visible = titles.filter(matchesSearchAndFilters);

  // Continue row: things I'm in the middle of, most recent first.
  const cont = titles.filter(t => t.status === 'active').sort((a, b) => b.updatedAt - a.updatedAt);
  const showContinue = cont.length > 0 && !filtersActive();
  $('#continue-section').hidden = !showContinue;
  $('#continue-row').innerHTML = showContinue ? cont.map(continueCardHtml).join('') : '';

  // Tabs with counts.
  const tabs = [{ id: 'all', label: 'All' }, ...STATUSES.map(s => ({ id: s.id, label: s.id === 'active' ? 'Watching / Reading' : s.label }))];
  $('#tabs').innerHTML = tabs.map(tab => {
    const n = tab.id === 'all' ? visible.length : visible.filter(t => t.status === tab.id).length;
    const on = ui.tab === tab.id;
    return `<button type="button" class="tab${on ? ' on' : ''}" data-tab="${tab.id}" aria-pressed="${on}">${esc(tab.label)} <span class="count">${n}</span></button>`;
  }).join('');

  // Main list.
  const inTab = ui.tab === 'all' ? visible : visible.filter(t => t.status === ui.tab);
  const list = sortTitles(inTab);
  $('#list').innerHTML = list.map(cardHtml).join('');

  const empty = $('#empty');
  if (!titles.length) {
    empty.innerHTML = '<p><strong>Your list is empty.</strong></p><p>Tap the <b>+</b> button to add your first anime, show, movie or manga.</p>';
    empty.hidden = false;
  } else if (!list.length) {
    empty.innerHTML = '<p>Nothing here.</p>' + (filtersActive() ? '<p>Try clearing the search or filters.</p>' : '');
    empty.hidden = false;
  } else {
    empty.hidden = true;
  }
}

function renderFilterOptions() {
  const typeSel = $('#f-type');
  typeSel.innerHTML = '<option value="">All types</option>' + TYPES.map(t => `<option value="${t.id}">${t.label}</option>`).join('');
  typeSel.value = ui.type;

  const tags = allTags();
  if (ui.tag && !tags.some(t => t.toLowerCase() === ui.tag.toLowerCase())) ui.tag = '';
  const tagSel = $('#f-tag');
  tagSel.innerHTML = '<option value="">All tags</option>' + tags.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  tagSel.value = ui.tag;

  const genres = allTags('genres');
  if (ui.genre && !genres.some(g => g.toLowerCase() === ui.genre.toLowerCase())) ui.genre = '';
  const genreSel = $('#f-genre');
  genreSel.innerHTML = '<option value="">All genres</option>' + genres.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
  genreSel.value = ui.genre;

  $('#f-sort').value = ui.sort;
  const n = (ui.type ? 1 : 0) + (ui.tag ? 1 : 0) + (ui.genre ? 1 : 0);
  $('#btn-filters').textContent = n ? `Filter (${n})` : 'Filter';
  $('#btn-filters').classList.toggle('on', n > 0);
}

function cardHtml(t, i) {
  const pct = progressPercent(t);
  const rating = t.rating !== null ? `<span class="pcard-rating">★ ${t.rating}</span>` : '';
  const plus = canPlusOne(t)
    ? `<button type="button" class="pcard-plus" data-plus="${t.id}" aria-label="${t.type === 'movie' ? 'Mark watched' : 'Add one ' + unitWord(t.type)}: ${esc(t.name)}">${t.type === 'movie' ? '✓' : '+1'}</button>`
    : '';
  const delay = ` style="--i:${Math.min(Number(i) || 0, 30)}"`;
  return `<article class="pcard"${delay}>
    <button type="button" class="pcard-main" data-open="${t.id}" aria-label="Open ${esc(t.name)}">
      <div class="pcard-poster">
        ${coverHtml(t, 'pcover')}
        <span class="pcard-type">${esc(typeInfo(t.type).label)}</span>
        ${rating}
        <span class="pcard-scrim"></span>
        ${pct !== null ? `<span class="pcard-bar"><span style="width:${pct}%"></span></span>` : ''}
      </div>
      <div class="pcard-info">
        <h3>${esc(t.name)}</h3>
        <div class="pcard-sub"><span class="status s-${t.status}">${esc(statusLabel(t.status, t.type))}</span><span class="pcard-prog">${esc(progressText(t))}</span></div>
      </div>
    </button>
    ${plus}
  </article>`;
}

function continueCardHtml(t) {
  const pct = progressPercent(t);
  const ring = pct !== null ? `<span class="cc-ring" style="--p:${pct}"><b>${pct}%</b></span>` : '';
  return `<article class="ccard">
    <button type="button" class="ccard-main" data-open="${t.id}" aria-label="Open ${esc(t.name)}">
      <div class="cc-poster">${coverHtml(t, 'cccover')}${ring}</div>
      <h3>${esc(t.name)}</h3>
      <div class="prog">${esc(progressText(t))}</div>
    </button>
    <button type="button" class="plus" data-plus="${t.id}" aria-label="${t.type === 'movie' ? 'Mark watched' : 'Add one ' + unitWord(t.type)}: ${esc(t.name)}">${plusLabel(t)}</button>
  </article>`;
}

// ---------- +1 ----------

function plusOne(id) {
  const t = titles.find(x => x.id === id);
  if (!t) return;
  const before = { ...t, tags: [...t.tags] };

  if (t.type === 'movie') {
    t.status = 'completed';
    t.progress = 1;
    if (!t.finishDate) t.finishDate = todayStr();
    if (!t.startDate) t.startDate = todayStr();
  } else {
    t.progress += 1;
    if (t.status !== 'active') t.status = 'active';
    if (!t.startDate) t.startDate = todayStr();
  }
  t.updatedAt = Date.now();
  persist();
  render();

  const undo = () => {
    const i = titles.findIndex(x => x.id === id);
    if (i >= 0) { titles[i] = before; persist(); render(); showToast('Undone.'); }
  };

  if (t.type === 'movie') {
    showToast(`Marked “${t.name}” as watched.`, 'Undo', undo);
  } else if (t.total && t.progress >= t.total && !t.ongoing) {
    showToast(`That was the last ${unitWord(t.type)} of “${t.name}”.`, 'Mark completed', () => {
      t.status = 'completed';
      if (!t.finishDate) t.finishDate = todayStr();
      t.updatedAt = Date.now();
      persist(); render();
      showToast(`“${t.name}” moved to Completed.`);
    }, 8000);
  } else {
    showToast(`${t.name}: ${unitWord(t.type)} ${t.progress}`, 'Undo', undo);
  }
}

// ---------- Toast ----------

let toastTimer = null;
function showToast(text, actionLabel, action, ms = 5000) {
  const toast = $('#toast');
  const btn = $('#toast-action');
  // Open screens sit on top of the page, so show the message inside the top one.
  const openDialogs = [...document.querySelectorAll('dialog[open]')];
  const host = openDialogs[openDialogs.length - 1] || document.body;
  if (toast.parentElement !== host) host.appendChild(toast);
  $('#toast-text').textContent = text;
  if (actionLabel) {
    btn.textContent = actionLabel;
    btn.hidden = false;
    btn.onclick = () => { hideToast(); action(); };
  } else {
    btn.hidden = true;
    btn.onclick = null;
  }
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms);
}

function hideToast() {
  $('#toast').hidden = true;
}

// ---------- Yes / no dialog ----------

function ask(title, text, buttons) {
  return new Promise(resolve => {
    const dlg = $('#dlg-confirm');
    $('#confirm-title').textContent = title;
    $('#confirm-text').textContent = text;
    const box = $('#confirm-buttons');
    box.innerHTML = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = b.label;
      el.className = b.style || '';
      el.onclick = () => { dlg.close(); resolve(b.value); };
      box.appendChild(el);
    }
    dlg.oncancel = () => resolve(null);
    dlg.showModal();
  });
}

// ---------- Add / edit form ----------

const form = $('#edit-form');

function fillStaticFormOptions() {
  $('#type-seg').innerHTML = TYPES.map(t =>
    `<label class="seg-item"><input type="radio" name="type" value="${t.id}"><span>${t.label}</span></label>`).join('');
  $('#status-select').innerHTML = STATUSES.map(s => `<option value="${s.id}">${s.label}</option>`).join('');
  let r = '<option value="">No rating</option>';
  for (let i = 10; i >= 1; i -= 0.5) r += `<option value="${i}">${i}</option>`;
  $('#rating-select').innerHTML = r;
}

function openForm(id) {
  editingId = id || null;
  const t = id ? titles.find(x => x.id === id) : null;
  form.reset();
  $('#name-error').hidden = true;
  $('#edit-title').textContent = t ? 'Edit title' : 'Add title';
  $('#btn-delete').hidden = !t;

  const v = t || { name: '', type: ui.type || 'anime', status: 'plan', tags: [], genres: [], cover: '', total: null, ongoing: false, season: null, progress: 0, dropReason: '', rating: null, notes: '', startDate: '', finishDate: '' };
  form.name.value = v.name;
  form.querySelector(`input[name="type"][value="${v.type}"]`).checked = true;
  form.status.value = v.status;
  form.season.value = v.season ?? '';
  form.progress.value = v.progress || '';
  form.total.value = v.total ?? '';
  form.ongoing.checked = v.ongoing;
  form.dropReason.value = v.dropReason;
  form.tags.value = v.tags.join(', ');
  form.genres.value = v.genres.join(', ');
  form.cover.value = v.cover;
  form.rating.value = v.rating !== null ? String(v.rating) : '';
  form.startDate.value = v.startDate;
  form.finishDate.value = v.finishDate;
  form.notes.value = v.notes;
  form.source.value = v.source ? JSON.stringify(v.source) : '';
  form.details.value = JSON.stringify({ seasonCount: v.seasonCount || null, seasonEps: v.seasonEps || [], volumes: v.volumes || null, synopsis: v.synopsis || '' });
  if (typeof resetLookup === 'function') resetLookup();

  updateFormForType();
  if (typeof renderFormAbout === 'function') renderFormAbout();
  renderTagSuggestions();
  $('#dlg-edit').showModal();
  $('#dlg-edit .sheet-body').scrollTop = 0;
  if (!t) setTimeout(() => form.name.focus(), 50);
}

function currentFormType() {
  const checked = form.querySelector('input[name="type"]:checked');
  return checked ? checked.value : 'anime';
}

// Changes labels and hides fields that don't apply to the chosen type/status.
function updateFormForType() {
  const type = currentFormType();
  const info = typeInfo(type);
  const isMovie = type === 'movie';
  const dropped = form.status.value === 'dropped';
  const word = unitWord(type);

  $('#season-field').hidden = !info.seasons;
  $('#progress-label').textContent = dropped ? `Stopped at ${word}` : `Current ${word}`;
  $('#total-label').textContent = `Total ${word}s`;
  form.progress.closest('.row2').hidden = isMovie;
  form.ongoing.closest('.switch').hidden = isMovie;
  $('#drop-field').hidden = !dropped;

  // Show "Reading" or "Watching" in the status list.
  form.status.options[0].textContent = info.unit === 'chapter' ? 'Reading' : 'Watching';
}

function renderTagSuggestions() {
  const typed = form.tags.value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const suggestions = allTags().filter(tag => !typed.includes(tag.toLowerCase()));
  $('#tag-suggest').innerHTML = suggestions.slice(0, 20).map(tag =>
    `<button type="button" class="tag add" data-addtag="${esc(tag)}">+ ${esc(tag)}</button>`).join('');
}

function readSourceField() {
  try { return JSON.parse(form.source.value || 'null'); } catch (e) { return null; }
}

function readDetailsField() {
  try { return JSON.parse(form.details.value || '{}') || {}; } catch (e) { return {}; }
}

function readForm() {
  const prevStatus = editingId ? titles.find(x => x.id === editingId).status : null;
  const existing = editingId ? titles.find(x => x.id === editingId) : null;
  const status = form.status.value;
  const data = normalizeTitle({
    id: editingId || undefined,
    name: form.name.value,
    type: currentFormType(),
    status,
    tags: form.tags.value,
    genres: form.genres.value,
    cover: form.cover.value,
    total: form.total.value,
    ongoing: form.ongoing.checked,
    season: form.season.value,
    progress: form.progress.value,
    dropReason: form.dropReason.value.trim(),
    rating: form.rating.value,
    notes: form.notes.value.trim(),
    startDate: form.startDate.value,
    finishDate: form.finishDate.value,
    source: readSourceField(),
    synopsis: readDetailsField().synopsis || (existing && existing.synopsis) || '',
    ...(({ seasonCount, seasonEps, volumes }) => ({ seasonCount, seasonEps, volumes }))(readDetailsField()),
    createdAt: existing ? existing.createdAt : Date.now(),
    updatedAt: Date.now(),
  });
  if (!data) return null;
  if (!typeInfo(data.type).seasons) data.season = null;
  if (data.type === 'movie') { data.total = null; data.ongoing = false; data.progress = data.status === 'completed' ? 1 : 0; }

  // Fill in dates automatically the first time a status is reached.
  if (status !== prevStatus) {
    if ((status === 'active' || status === 'completed') && !data.startDate) data.startDate = todayStr();
    if (status === 'completed' && !data.finishDate) data.finishDate = todayStr();
    if (status === 'completed' && data.total && data.progress < data.total) data.progress = data.total;
  }
  return data;
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!form.name.value.trim()) {
    $('#name-error').hidden = false;
    form.name.focus();
    return;
  }
  const coverVal = form.cover.value.trim();
  const badCover = coverVal && !/^https?:\/\//i.test(coverVal);
  const data = readForm();
  if (!data) return;
  if (editingId) {
    const i = titles.findIndex(x => x.id === editingId);
    titles[i] = data;
  } else {
    titles.push(data);
  }
  persist();
  $('#dlg-edit').close();
  render();
  if (badCover) showToast('Saved, but the cover link was left out: it must start with http:// or https://');
  else showToast(editingId ? 'Saved.' : `Added “${data.name}”.`);
});

form.addEventListener('change', (e) => {
  if (e.target.name === 'type' || e.target.name === 'status') updateFormForType();
});
form.tags.addEventListener('input', renderTagSuggestions);

$('#tag-suggest').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-addtag]');
  if (!btn) return;
  const current = form.tags.value.split(',').map(s => s.trim()).filter(Boolean);
  current.push(btn.dataset.addtag);
  form.tags.value = current.join(', ');
  renderTagSuggestions();
});

$('#btn-delete').addEventListener('click', async () => {
  const t = titles.find(x => x.id === editingId);
  if (!t) return;
  const answer = await ask('Delete this title?', `“${t.name}” will be removed from your list. This can't be undone.`, [
    { label: 'Cancel', value: false },
    { label: 'Delete', value: true, style: 'danger' },
  ]);
  if (!answer) return;
  titles = titles.filter(x => x.id !== t.id);
  persist();
  $('#dlg-edit').close();
  render();
  showToast(`Deleted “${t.name}”.`);
});

// ---------- Wiring ----------

document.addEventListener('click', (e) => {
  const plus = e.target.closest('[data-plus]');
  if (plus) { plusOne(plus.dataset.plus); return; }
  const open = e.target.closest('[data-open]');
  if (open) { if (typeof openDetail === 'function') openDetail(open.dataset.open); else openForm(open.dataset.open); return; }
  const edit = e.target.closest('[data-edit]');
  if (edit) { openForm(edit.dataset.edit); return; }
  const tab = e.target.closest('[data-tab]');
  if (tab) { ui.tab = tab.dataset.tab; saveUiPrefs(); render(); return; }
  const close = e.target.closest('[data-close]');
  if (close) { close.closest('dialog').close(); }
});

// Tap on the dark area outside a sheet closes it.
document.querySelectorAll('dialog').forEach(dlg => {
  dlg.addEventListener('click', (e) => { if (e.target === dlg && dlg.id !== 'dlg-confirm') dlg.close(); });
});

$('#btn-add').addEventListener('click', () => openForm(null));
$('#btn-menu').addEventListener('click', () => $('#dlg-menu').showModal());

$('#search').addEventListener('input', render);

$('#btn-filters').addEventListener('click', () => {
  const box = $('#filters');
  box.hidden = !box.hidden;
  $('#btn-filters').setAttribute('aria-expanded', String(!box.hidden));
});
$('#f-type').addEventListener('change', (e) => { ui.type = e.target.value; saveUiPrefs(); render(); });
$('#f-tag').addEventListener('change', (e) => { ui.tag = e.target.value; saveUiPrefs(); render(); });
$('#f-genre').addEventListener('change', (e) => { ui.genre = e.target.value; saveUiPrefs(); render(); });
$('#f-sort').addEventListener('change', (e) => { ui.sort = e.target.value; saveUiPrefs(); render(); });
$('#btn-clear-filters').addEventListener('click', () => {
  ui.type = ''; ui.tag = ''; ui.genre = ''; $('#search').value = '';
  saveUiPrefs(); render();
});

// Keep the list in sync if the app is open in two tabs.
window.addEventListener('storage', (e) => {
  if (e.key === STORE_KEY) { titles = loadTitles(); render(); }
});

fillStaticFormOptions();
if (ui.type || ui.tag || ui.genre) { $('#filters').hidden = false; $('#btn-filters').setAttribute('aria-expanded', 'true'); }
render();
