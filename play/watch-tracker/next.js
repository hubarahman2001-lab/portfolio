/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// "For you" screen: personal recommendations (foryou.js) and a random pick
// from Plan to start. Uses titles, persist, render from app.js.

let nextType = '';         // '' = all types
let lastPickId = null;

function renderNextTypes() {
  const chips = [{ id: '', label: 'All' }, ...TYPES];
  $('#next-types').innerHTML = chips.map(c =>
    `<button type="button" class="tab${nextType === c.id ? ' on' : ''}" data-nexttype="${c.id}" aria-pressed="${nextType === c.id}">${esc(c.label)}</button>`).join('');
}

function openNext() {
  renderNextTypes();
  $('#random-result').innerHTML = '';
  $('#recs').innerHTML = '';
  $('#btn-random').textContent = 'Pick one for me';
  $('#dlg-next').showModal();
  findForYou(false);
}

// ---------- Random pick ----------

function randomPick() {
  const pool = titles.filter(t => t.status === 'plan' && (!nextType || t.type === nextType));
  const box = $('#random-result');
  if (!pool.length) {
    box.innerHTML = `<p class="rec-note">Your Plan to start list${nextType ? ` has no ${esc(typeInfo(nextType).label)} titles` : ' is empty'}. Add some titles with the status “Plan to start” first.</p>`;
    return;
  }
  const choices = pool.length > 1 ? pool.filter(t => t.id !== lastPickId) : pool;
  const t = choices[Math.floor(Math.random() * choices.length)];
  lastPickId = t.id;
  box.innerHTML = `<div class="pick">
    ${coverHtml(t, 'cover')}
    <div class="pick-info">
      <b>${esc(t.name)}</b>
      <span class="muted small">${esc(typeInfo(t.type).label)}${t.total ? ` · ${t.total} ${typeInfo(t.type).unit === 'chapter' ? 'chapters' : 'episodes'}` : ''}</span>
      <button type="button" class="pill-btn accent" data-start="${t.id}">Start it now</button>
    </div>
  </div>`;
  $('#btn-random').textContent = pool.length > 1 ? 'Pick again' : 'Pick one for me';
}

function startTitle(id) {
  const t = titles.find(x => x.id === id);
  if (!t) return;
  t.status = 'active';
  if (!t.startDate) t.startDate = todayStr();
  t.updatedAt = Date.now();
  persist();
  render();
  $('#dlg-next').close();
  showToast(`Started “${t.name}”. It's in your Continue row.`);
}

// ---------- Suggestions ----------

function normName(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function alreadyHave(item) {
  const src = item.source;
  return titles.some(t =>
    (src && src.site && t.source && t.source.site === src.site && t.source.id === src.id) ||
    normName(t.name) === normName(item.name));
}

// Keeps suggestions in the same comic type (e.g. Webtoon) as the title they came from.
function fitType(rec, basis) {
  const comic = id => typeInfo(id).unit === 'chapter';
  if (comic(rec.type) && comic(basis.type) && basis.type === 'webtoon') rec.type = 'webtoon';
  return rec;
}

let recItems = [];
function recCardHtml(r) {
  const i = recItems.push(r) - 1;
  const meta = [typeInfo(r.type).label, r.year].filter(Boolean).join(' · ');
  return `<div class="rec">
    ${coverHtml(r, 'ccover')}
    <b>${esc(r.name)}</b>
    <small>${esc(meta)}</small>
    <button type="button" data-addrec="${i}">+ Plan to start</button>
  </div>`;
}

function addSuggestion(i, btn) {
  const r = recItems[i];
  if (!r || alreadyHave(r)) { btn.disabled = true; btn.textContent = 'In your list'; return; }
  const t = normalizeTitle({
    name: r.name, type: r.type, status: 'plan', tags: r.tags, genres: r.genres, cover: r.cover,
    total: r.total, ongoing: r.ongoing, source: r.source, volumes: r.volumes,
  });
  titles.push(t);
  persist();
  render();
  btn.disabled = true;
  btn.textContent = 'Added ✓';
  showToast(`Added “${t.name}” to Plan to start.`);
}

// ---------- Wiring ----------

$('#btn-next').addEventListener('click', openNext);
$('#btn-random').addEventListener('click', randomPick);
$('#btn-recs').addEventListener('click', () => findForYou(true));

$('#dlg-next').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-nexttype]');
  if (chip) {
    nextType = chip.dataset.nexttype;
    renderNextTypes();
    $('#random-result').innerHTML = '';
    $('#btn-random').textContent = 'Pick one for me';
    findForYou(false);
    return;
  }
  const start = e.target.closest('[data-start]');
  if (start) { startTitle(start.dataset.start); return; }
  const add = e.target.closest('[data-addrec]');
  if (add) addSuggestion(Number(add.dataset.addrec), add);
});
