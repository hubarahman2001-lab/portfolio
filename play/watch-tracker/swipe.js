/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// Swipe deck: go through popular titles and sort them with one swipe.
//   right = watched/read it (Completed)     left = not seen (skip)
//   up    = dropped it                      down = stopped: season ended or still coming out (On hold)
// Uses titles, persist, render (app.js) and alreadyHave (next.js).

const SWIPE_STORE = STORE_KEY + '.swipe';
const SWIPE_POOLS = [
  { id: 'mix', label: 'Mix' },
  { id: 'anime', label: 'Anime' },
  { id: 'manga', label: 'Manga' },
  { id: 'manhwa', label: 'Manhwa' },
  { id: 'tv', label: 'TV shows' },
  { id: 'movie', label: 'Movies' },
];
const SWIPE_ACTIONS = {
  right: { status: 'completed', stamp: 'SEEN IT', word: 'Completed' },
  left:  { status: null,        stamp: 'NOT SEEN', word: 'Skipped' },
  up:    { status: 'dropped',   stamp: 'DROPPED', word: 'Dropped' },
  down:  { status: 'hold',      stamp: 'ON HOLD', word: 'On hold' },
};

let swipePool = 'mix';
let deck = [];
let deckBusy = false;      // fetching more cards
let flying = false;        // a card is animating away
let deckError = '';
let swipeHistory = [];
let cursor = {};           // next page to fetch, per pool, this visit
let exhausted = {};
let swipeData = loadSwipeData();

function loadSwipeData() {
  try {
    const d = JSON.parse(localStorage.getItem(SWIPE_STORE) || '{}');
    return { seen: Array.isArray(d.seen) ? d.seen : [], pages: d.pages && typeof d.pages === 'object' ? d.pages : {} };
  } catch (e) {
    return { seen: [], pages: {} };
  }
}

function saveSwipeData() {
  swipeData.seen = swipeData.seen.slice(-5000);
  try { localStorage.setItem(SWIPE_STORE, JSON.stringify(swipeData)); } catch (e) {}
}

const cardKey = it => it.source.site + ':' + it.source.id;

function isKnown(it) {
  const k = cardKey(it);
  return swipeData.seen.includes(k) || alreadyHave(it) || deck.some(d => cardKey(d) === k);
}

function activePools() {
  if (swipePool !== 'mix') return [swipePool];
  const list = ['anime', 'manhwa', 'manga', 'tv'];
  if (getTmdbKey()) list.push('movie');
  return list;
}

// ---------- Loading cards ----------

async function fillDeck() {
  if (deckBusy) return;
  if (swipePool === 'movie' && !getTmdbKey()) {
    deckError = 'Movies need your free TMDB key. Add it in Menu → Settings. The other types work without it.';
    renderDeck();
    return;
  }
  deckBusy = true;
  deckError = '';
  renderDeck();
  const poolAtStart = swipePool;
  try {
    for (let round = 0; round < 4 && deck.length < 6; round++) {
      const batches = [];
      for (const pool of activePools()) {
        if (exhausted[pool]) continue;
        const saved = swipeData.pages[pool] || 1;
        const page = cursor[pool] || saved;
        const { items, more } = await popularTitles(pool, page);
        if (poolAtStart !== swipePool) return; // the owner switched type meanwhile
        cursor[pool] = page + 1;
        if (!more) exhausted[pool] = true;
        const fresh = items.filter(it => !isKnown(it));
        // A page where everything is already sorted never needs fetching again.
        if (!fresh.length && page === saved) { swipeData.pages[pool] = page + 1; saveSwipeData(); }
        batches.push(fresh);
      }
      if (!batches.length) break;
      // Mix the types together so it isn't 20 anime in a row.
      for (let i = 0; batches.some(b => i < b.length); i++) {
        for (const b of batches) if (b[i] && !isKnown(b[i])) deck.push(b[i]);
      }
    }
  } catch (err) {
    deckError = err instanceof LookupError ? err.message : 'Could not load titles. Try again in a minute.';
  } finally {
    if (poolAtStart === swipePool) deckBusy = false;
    renderDeck();
  }
}

// ---------- Drawing ----------

function cardMeta(it) {
  const info = typeInfo(it.type);
  const bits = [info.label];
  if (it.year) bits.push(it.year);
  const about = aboutText(it);
  if (about) bits.push(about);
  return bits.join(' · ');
}

// TV lists don't include seasons, so fetch them for the card on top.
const detailsAsked = new Set();
async function loadCardDetails(it) {
  if (it.type !== 'tv' || it.seasonCount || detailsAsked.has(cardKey(it))) return;
  if (it.source.site === 'tmdb' && !getTmdbKey()) return;
  detailsAsked.add(cardKey(it));
  try {
    const d = it.source.site === 'tvmaze' ? await tvmazeDetails(it.source.id) : await tmdbDetails('tv', it.source.id);
    Object.assign(it, {
      seasonCount: d.seasonCount, seasonEps: d.seasonEps,
      total: d.total || it.total, ongoing: d.ongoing,
      genres: it.genres && it.genres.length ? it.genres : d.genres,
    });
    // Update the card if it's still showing, and the title if it was already added.
    const shown = [...document.querySelectorAll('#deck .scard')].find(c => c.dataset.key === cardKey(it));
    if (shown) shown.querySelector('.smeta').textContent = cardMeta(it);
    const added = titles.find(t => t.source && t.source.site === it.source.site && t.source.id === it.source.id);
    if (added && applyDetails(added, d)) { persist(); render(); }
  } catch (e) { /* the card just shows less info */ }
}

function renderSwipeTypes() {
  $('#swipe-types').innerHTML = SWIPE_POOLS.map(p =>
    `<button type="button" class="tab${swipePool === p.id ? ' on' : ''}" data-swipepool="${p.id}" aria-pressed="${swipePool === p.id}">${p.label}</button>`).join('');
}

function renderDeck() {
  const box = $('#deck');
  const top2 = deck.slice(0, 2);
  if (!top2.length) {
    let msg;
    if (deckError) msg = `<p>${esc(deckError)}</p><button type="button" class="pill-btn accent" id="btn-deck-retry">Try again</button>`;
    else if (deckBusy) msg = '<p>Loading titles…</p>';
    else msg = `<p>You've gone through everything here for now.</p>
      <button type="button" class="pill-btn" id="btn-deck-reset">Show skipped titles again</button>`;
    box.innerHTML = `<div class="deck-msg">${msg}</div>`;
  } else {
    box.innerHTML = top2.map((it, i) => `<div class="scard${i === 0 ? ' top' : ' under'}" data-key="${esc(cardKey(it))}" ${i === 0 ? 'tabindex="0"' : 'aria-hidden="true"'}>
      ${coverHtml(it, 'scover')}
      <div class="sinfo"><b>${esc(it.name)}</b>${it.altName ? `<small>${esc(it.altName)}</small>` : ''}<small class="smeta">${esc(cardMeta(it))}</small></div>
      <div class="stamp" aria-hidden="true"></div>
    </div>`).reverse().join('');
    const top = box.querySelector('.scard.top');
    if (top) attachDrag(top);
    top2.forEach(loadCardDetails);
  }
  document.querySelectorAll('[data-swipe]').forEach(b => { b.disabled = !deck.length || flying; });
  $('#btn-swipe-undo').disabled = !swipeHistory.length || flying;
}

function setStamp(card, dir) {
  const stamp = card.querySelector('.stamp');
  card.dataset.dir = dir || '';
  stamp.textContent = dir ? SWIPE_ACTIONS[dir].stamp : '';
}

// ---------- Gestures ----------

function dirOf(dx, dy, min) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < min) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

function attachDrag(card) {
  let startX = 0, startY = 0, dx = 0, dy = 0, pointer = null;
  card.addEventListener('pointerdown', (e) => {
    if (flying) return;
    pointer = e.pointerId;
    startX = e.clientX; startY = e.clientY; dx = 0; dy = 0;
    card.setPointerCapture(pointer);
    card.style.transition = 'none';
  });
  card.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    dx = e.clientX - startX; dy = e.clientY - startY;
    card.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`;
    setStamp(card, dirOf(dx, dy, 40));
  });
  const end = (e) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    const dir = dirOf(dx, dy, 90);
    if (dir) swipe(dir);
    else {
      card.style.transition = 'transform .2s ease';
      card.style.transform = '';
      setStamp(card, null);
    }
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
}

// ---------- Actions ----------

function swipe(dir) {
  const card = $('#deck .scard.top');
  if (!card || flying || !deck.length) return;
  flying = true;
  setStamp(card, dir);
  const far = { right: 'translate(150%, 0) rotate(20deg)', left: 'translate(-150%, 0) rotate(-20deg)', up: 'translate(0, -130%)', down: 'translate(0, 130%)' }[dir];
  card.style.transition = 'transform .25s ease-in, opacity .25s ease-in';
  card.style.transform = far;
  card.style.opacity = '0';
  setTimeout(() => { flying = false; applySwipe(dir); }, 230);
}

function applySwipe(dir) {
  const it = deck.shift();
  if (!it) return;
  const action = SWIPE_ACTIONS[dir];
  let addedId = null;
  if (action.status) {
    const t = normalizeTitle({
      name: it.name, type: it.type, status: action.status, tags: it.tags, genres: it.genres, cover: it.cover,
      total: it.total, ongoing: it.ongoing, source: it.source,
      seasonCount: it.seasonCount, seasonEps: it.seasonEps, volumes: it.volumes,
      // Finished, or stopped at the end of what's out: progress is the total when it is known.
      progress: action.status === 'dropped' ? 0 : (it.total || 0),
    });
    titles.push(t);
    persist();
    render();
    addedId = t.id;
    showRatePanel(t);
  }
  swipeData.seen.push(cardKey(it));
  saveSwipeData();
  swipeHistory.push({ it, addedId });
  $('#swipe-status').textContent = action.status ? `“${it.name}” added as ${action.word}.` : `Skipped “${it.name}”.`;
  renderDeck();
  if (deck.length < 4) fillDeck();
}

function undoSwipe() {
  const last = swipeHistory.pop();
  if (!last) return;
  if (last.addedId) {
    if (last.addedId === rateTargetId) { rateTargetId = null; $('#rate-panel').hidden = true; }
    titles = titles.filter(t => t.id !== last.addedId);
    persist();
    render();
  }
  const k = cardKey(last.it);
  const i = swipeData.seen.lastIndexOf(k);
  if (i >= 0) swipeData.seen.splice(i, 1);
  saveSwipeData();
  deck.unshift(last.it);
  $('#swipe-status').textContent = `Undid “${last.it.name}”.`;
  renderDeck();
}

function switchPool(pool) {
  swipePool = pool;
  deck = [];
  cursor = {};
  exhausted = {};
  deckBusy = false;
  deckError = '';
  renderSwipeTypes();
  fillDeck();
}

function resetSkipped() {
  // Forget skipped titles (ones added to the list stay hidden because they're in the list).
  swipeData = { seen: [], pages: {} };
  saveSwipeData();
  cursor = {};
  exhausted = {};
  deck = [];
  $('#swipe-status').textContent = 'Skipped titles will show again.';
  fillDeck();
}

function openSwipe() {
  swipeHistory = [];
  cursor = {};
  exhausted = {};
  deck = deck.filter(it => !isKnownExceptDeck(it));
  $('#swipe-status').textContent = '';
  renderSwipeTypes();
  $('#dlg-swipe').showModal();
  renderDeck();
  if (deck.length < 4) fillDeck();
}

function isKnownExceptDeck(it) {
  return swipeData.seen.includes(cardKey(it)) || alreadyHave(it);
}

// ---------- Rating and a short note right after a swipe ----------

let rateTargetId = null;

function rateTarget() {
  return titles.find(t => t.id === rateTargetId);
}

function renderRateRow(selected) {
  $('#rate-row').innerHTML = Array.from({ length: 10 }, (_, i) => i + 1).map(n =>
    `<button type="button" class="rate-btn${selected === n ? ' on' : ''}" data-rate="${n}" aria-pressed="${selected === n}">${n}</button>`).join('');
}

function showRatePanel(t) {
  saveRateNote(); // keep any note typed for the previous title
  rateTargetId = t.id;
  $('#rate-title').textContent = `Rate “${t.name}”?`;
  $('#rate-note').value = t.notes || '';
  renderRateRow(t.rating);
  $('#rate-panel').hidden = false;
}

function setRating(n) {
  const t = rateTarget();
  if (!t) return;
  t.rating = t.rating === n ? null : n; // tap the same number again to clear it
  t.updatedAt = Date.now();
  persist();
  render();
  renderRateRow(t.rating);
  $('#swipe-status').textContent = t.rating ? `Rated “${t.name}” ${t.rating}/10.` : `Removed the rating for “${t.name}”.`;
}

function saveRateNote() {
  const t = rateTarget();
  if (!t) return false;
  const note = $('#rate-note').value.trim();
  if (note === t.notes) return false;
  t.notes = note;
  t.updatedAt = Date.now();
  persist();
  render();
  return true;
}

function hideRatePanel() {
  saveRateNote();
  rateTargetId = null;
  $('#rate-panel').hidden = true;
}

$('#rate-row').addEventListener('click', (e) => {
  const b = e.target.closest('[data-rate]');
  if (b) setRating(Number(b.dataset.rate));
});
$('#btn-rate-save').addEventListener('click', () => {
  const t = rateTarget();
  const saved = saveRateNote();
  $('#rate-note').blur();
  if (t) $('#swipe-status').textContent = saved ? `Saved your note for “${t.name}”.` : `Saved “${t.name}”.`;
  hideRatePanel();
});
$('#rate-note').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); $('#btn-rate-save').click(); }
});
$('#btn-rate-close').addEventListener('click', hideRatePanel);
$('#dlg-swipe').addEventListener('close', hideRatePanel);

// ---------- Wiring ----------

$('#btn-swipe').addEventListener('click', openSwipe);
$('#btn-swipe-undo').addEventListener('click', undoSwipe);

$('#dlg-swipe').addEventListener('click', (e) => {
  const b = e.target.closest('[data-swipe]');
  if (b) { swipe(b.dataset.swipe); return; }
  const p = e.target.closest('[data-swipepool]');
  if (p) { if (p.dataset.swipepool !== swipePool) switchPool(p.dataset.swipepool); return; }
  if (e.target.closest('#btn-deck-retry')) { fillDeck(); return; }
  if (e.target.closest('#btn-deck-reset')) resetSkipped();
});

// Arrow keys on a laptop.
document.addEventListener('keydown', (e) => {
  if (!$('#dlg-swipe').open || e.target.matches('input, textarea, select')) return;
  const dir = { ArrowRight: 'right', ArrowLeft: 'left', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
  if (dir) { e.preventDefault(); swipe(dir); }
});
