/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// "For you": personal recommendations for whoever is using this phone.
// 1. Learn their taste from their own list: titles rated highly (or finished)
//    count for their genres; dropped or low-rated titles count against.
// 2. Gather titles they haven't got yet: similar to their favourites, the best
//    in their favourite genres, and titles friends in their groups rated 8+.
// 3. Score and rank them, and say why each one is there.
// Uses titles (app.js), alreadyHave / normName / fitType / recItems / nextType (next.js),
// groupState / startSharing / me (share.js).

const HIDDEN_RECS_KEY = STORE_KEY + '.recHidden';
const forYouCache = new Map(); // type filter -> { items, notes, taste }
let forYouPage = 1;
let forYouBusy = false;

function loadHiddenRecs() {
  try { return new Set(JSON.parse(localStorage.getItem(HIDDEN_RECS_KEY) || '[]')); } catch (e) { return new Set(); }
}
function saveHiddenRecs(set) {
  try { localStorage.setItem(HIDDEN_RECS_KEY, JSON.stringify([...set].slice(-2000))); } catch (e) {}
}

const recKey = it => (it.source && it.source.site ? it.source.site + ':' + it.source.id : 'name:' + normName(it.name));
const isComic = type => typeInfo(type).unit === 'chapter';

function typeMatches(itemType, filter) {
  if (!filter) return true;
  if (filter === 'webtoon') return itemType === 'webtoon' || itemType === 'manhwa';
  return itemType === filter;
}

// ---------- 1. Taste ----------

function tasteProfile() {
  const genre = new Map();
  const liked = [];
  for (const t of titles) {
    let w = 0;
    if (t.rating !== null) w = t.rating >= 7 ? t.rating - 6 : t.rating <= 4 ? -1 : 0; // 7→1 … 10→4
    else if (t.status === 'completed') w = 1;
    if (t.status === 'dropped') w = Math.min(w, 0) - 1.5;
    if (w > 0) liked.push({ t, w });
    for (const g of t.genres) {
      const c = canonGenre(g);
      genre.set(c, (genre.get(c) || 0) + w);
    }
  }
  liked.sort((a, b) => b.w - a.w || b.t.updatedAt - a.t.updatedAt);
  const top = [...genre.entries()].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]);
  return { liked, genre, topGenres: top.slice(0, 3).map(([g]) => g), maxGenre: top.length ? top[0][1] : 1 };
}

// ---------- 2 & 3. Gather and score ----------

async function buildForYou(filter) {
  const taste = tasteProfile();
  const notes = new Set();
  const found = new Map(); // key -> { item, score, because: [], friends: [], genreHit }
  const hidden = loadHiddenRecs();
  const hasKey = Boolean(getTmdbKey());

  const add = (item, points, why) => {
    if (!item || !item.name || !typeMatches(item.type, filter)) return;
    if (alreadyHave(item) || hidden.has(recKey(item))) return;
    const k = recKey(item);
    let e = found.get(k);
    if (!e) {
      // The same title from another site, matched by name.
      e = [...found.values()].find(x => normName(x.item.name) === normName(item.name));
      if (!e) { e = { item, score: 0, because: [], friends: [], genreHit: false }; found.set(k, e); }
    }
    e.score += points;
    if (why.because && !e.because.includes(why.because)) e.because.push(why.because);
    if (why.friend) e.friends.push(why.friend);
    if (why.genre) e.genreHit = true;
    if (!e.item.cover && item.cover) e.item.cover = item.cover;
    if ((!e.item.genres || !e.item.genres.length) && item.genres) e.item.genres = item.genres;
  };

  // Similar to favourites.
  const basis = taste.liked.filter(x => x.t.source && typeMatches(x.t.type, filter)).slice(0, 8);
  const ani = basis.filter(x => x.t.source.site === 'anilist');
  if (ani.length) {
    try {
      const map = await anilistRecs(ani.map(x => x.t.source.id));
      for (const x of ani) for (const r of map.get(x.t.source.id) || []) add(fitType(r, x.t), 2 * x.w, { because: x.t.name });
    } catch (err) { notes.add(err.message); }
  }
  const other = basis.filter(x => x.t.source.site !== 'anilist').slice(0, 4);
  if (other.length && hasKey) {
    for (const x of other) {
      try { for (const r of await tmdbRecsFor(x.t)) add(r, 2 * x.w, { because: x.t.name }); }
      catch (err) { notes.add(err.message); }
    }
  }

  // Best in favourite genres.
  if (taste.topGenres.length) {
    const have = new Set(titles.map(t => t.type));
    const want = filter ? [filter] : [...have];
    const aniPools = new Set();
    for (const ty of want) {
      if (ty === 'anime') aniPools.add('anime');
      else if (ty === 'manga') aniPools.add('manga');
      else if (ty === 'manhwa' || ty === 'webtoon') aniPools.add('manhwa');
    }
    if (!filter && !aniPools.size && !have.has('tv') && !have.has('movie')) aniPools.add('anime');
    for (const pool of aniPools) {
      try {
        for (const r of await anilistByGenres(taste.topGenres, pool, forYouPage)) {
          if (filter === 'webtoon' && r.type === 'manhwa') r.type = 'webtoon';
          add(r, 1, { genre: true });
        }
      } catch (err) { notes.add(err.message); }
    }
    for (const kind of ['tv', 'movie']) {
      if (!want.includes(kind)) continue;
      if (!hasKey) { notes.add('Add your free TMDB key (Menu → Settings) to get TV show and movie recommendations too.'); continue; }
      try { for (const r of await tmdbByGenres(taste.topGenres, kind, forYouPage)) add(r, 1, { genre: true }); }
      catch (err) { notes.add(err.message); }
    }
  }

  // Friends' favourites.
  if (typeof startSharing === 'function' && shareSettings.groups.length) {
    await Promise.race([startSharing(), new Promise(r => setTimeout(r, 4000))]);
    await new Promise(r => setTimeout(r, groupState.size ? 300 : 0));
    for (const [gid, st] of groupState) {
      for (const [uid, list] of st.lists) {
        if (uid === me) continue;
        const who = personName(gid, uid);
        for (const t of list.titles) {
          if (t.rating === null || t.rating < 8) continue;
          add({ name: t.name, type: t.type, cover: t.cover, total: t.total, ongoing: t.ongoing, genres: t.genres,
            tags: t.tags, source: t.source, volumes: t.volumes, seasonCount: t.seasonCount, year: '' },
            t.rating - 6, { friend: `${who} ★ ${t.rating}` });
        }
      }
    }
  }

  // Score genres: favourite genres add, disliked ones subtract.
  for (const e of found.values()) {
    const gs = (e.item.genres || []).map(canonGenre);
    const sum = gs.reduce((s, g) => s + Math.max(-2, taste.genre.get(g) || 0), 0) / taste.maxGenre;
    e.score += Math.max(-2, Math.min(3, sum)) * 1.5;
    e.matched = gs.filter(g => (taste.genre.get(g) || 0) > 0)
      .sort((a, b) => taste.genre.get(b) - taste.genre.get(a)).slice(0, 2);
  }
  const items = [...found.values()].filter(e => e.score > 0).sort((a, b) => b.score - a.score).slice(0, 30);
  return { items, notes: [...notes], taste };
}

// ---------- Showing it ----------

function forYouRowHtml(e) {
  const it = e.item;
  const i = recItems.push(it) - 1;
  const meta = [typeInfo(it.type).label, it.year, aboutText(it)].filter(Boolean).join(' · ');
  const why = [];
  if (e.friends.length) why.push(e.friends.slice(0, 2).join(', '));
  if (e.because.length) why.push('Because you liked ' + e.because.slice(0, 2).join(' and '));
  else if (e.genreHit && e.matched.length) why.push('Top rated in ' + e.matched.join(' & '));
  if (e.matched.length && e.because.length) why.push(e.matched.join(', '));
  return `<div class="fy-row">
    ${coverHtml(it, 'rcover')}
    <div class="fy-info">
      <b>${esc(it.name)}</b>
      <small>${esc(meta)}</small>
      <small class="fy-why">${esc(why.join(' · '))}</small>
      <div class="fy-buttons">
        <button type="button" class="pill-btn accent" data-addrec="${i}">+ Plan to start</button>
        <button type="button" class="link-btn" data-hiderec="${esc(recKey(it))}">Not for me</button>
      </div>
    </div>
  </div>`;
}

function renderForYou(result) {
  const box = $('#recs');
  const { notes, taste } = result;
  const items = result.items.filter(e => !alreadyHave(e.item)); // added since it was loaded
  let html = '';
  if (taste.topGenres.length) {
    html += `<div class="taste"><span class="muted small">Your taste:</span>${taste.topGenres.map(g => `<span class="tag">${esc(g)}</span>`).join('')}</div>`;
  }
  if (!items.length) {
    html += taste.liked.length
      ? '<p class="rec-note">No new recommendations right now. Tap Refresh for more.</p>'
      : '<p class="rec-note">Rate a few titles you\'ve finished (or swipe some) and your recommendations will show up here. Titles added with Look up or Swipe work best.</p>';
  } else {
    html += '<div class="fy-list">' + items.map(forYouRowHtml).join('') + '</div>';
  }
  for (const n of notes) html += `<p class="rec-note small">${esc(n)}</p>`;
  box.innerHTML = html;
}

async function findForYou(refresh) {
  if (forYouBusy) return;
  const filter = nextType;
  if (!refresh && forYouCache.has(filter)) { renderForYou(forYouCache.get(filter)); return; }
  if (refresh) forYouPage++;
  forYouBusy = true;
  const btn = $('#btn-recs');
  btn.disabled = true;
  btn.textContent = 'Finding titles for you…';
  if (!refresh) $('#recs').innerHTML = '<p class="rec-note">Looking at what you love…</p>';
  try {
    const result = await buildForYou(filter);
    forYouCache.set(filter, result);
    if (filter === nextType) renderForYou(result);
  } catch (err) {
    $('#recs').innerHTML = `<p class="rec-note">${esc(err.message || 'Could not load recommendations.')}</p>`;
  } finally {
    forYouBusy = false;
    btn.disabled = false;
    btn.textContent = 'Refresh';
    if (filter !== nextType) findForYou(false); // the type was switched while loading
  }
}

function hideRec(key, btn) {
  const set = loadHiddenRecs();
  set.add(key);
  saveHiddenRecs(set);
  const row = btn.closest('.fy-row');
  if (row) row.remove();
  for (const r of forYouCache.values()) r.items = r.items.filter(e => recKey(e.item) !== key);
}

$('#recs').addEventListener('click', (e) => {
  const h = e.target.closest('[data-hiderec]');
  if (h) hideRec(h.dataset.hiderec, h);
});
