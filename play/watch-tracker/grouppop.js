/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// "Popular in this group": everyone's lists in a group added together.
// For each title: how many people watched/read it, and the average rating.
// "Watched" = any status except Plan to start (so dropped counts too, with its rating).
// Uses groupState / me (share.js), personName / fview / renderFriends (friends.js).

let popSort = 'popular'; // 'popular' | 'watched' | 'rated'
let popType = '';

function popKey(t) {
  return t.source && t.source.site ? t.source.site + ':' + t.source.id : 'name:' + normName(t.name);
}

function groupPopular(gid) {
  const st = groupState.get(gid);
  if (!st) return [];
  const byKey = new Map();
  for (const [uid, list] of st.lists) {
    if (!st.members.has(uid)) continue; // removed people don't count
    const seen = new Set();
    for (const t of list.titles) {
      let k = popKey(t);
      // Same title saved differently by two people: match by name too.
      if (!byKey.has(k)) {
        const n = 'name:' + normName(t.name);
        const match = [...byKey.entries()].find(([, e]) => normName(e.title.name) === normName(t.name));
        if (match) k = match[0]; else if (k !== n && byKey.has(n)) k = n;
      }
      if (seen.has(k)) continue;
      seen.add(k);
      let e = byKey.get(k);
      if (!e) { e = { key: k, title: t, watchers: [], planners: [], ratings: [] }; byKey.set(k, e); }
      if (!e.title.cover && t.cover) e.title = { ...e.title, cover: t.cover };
      const who = { uid, name: personName(gid, uid), rating: t.rating, status: t.status };
      if (t.status === 'plan') e.planners.push(who);
      else {
        e.watchers.push(who);
        if (t.rating !== null) e.ratings.push(t.rating);
      }
    }
  }
  const all = [...byKey.values()].filter(e => e.watchers.length);
  // Average of every rating in the group, used to keep a single 10 from beating many 9s.
  const allRatings = all.flatMap(e => e.ratings);
  const groupMean = allRatings.length ? allRatings.reduce((a, b) => a + b, 0) / allRatings.length : 7;
  for (const e of all) {
    e.avg = e.ratings.length ? e.ratings.reduce((a, b) => a + b, 0) / e.ratings.length : null;
    // Top rated: two "average" votes are mixed in, so one person's 10 doesn't beat several high ratings.
    e.fair = (e.ratings.reduce((a, b) => a + b, 0) + 2 * groupMean) / (e.ratings.length + 2);
    // Popular: everyone who watched it adds points for liking it (rating above 5) or loses
    // points for not liking it. Unrated: +2 if finished or watching, -1 if dropped.
    e.points = e.watchers.reduce((s, w) => s + (w.rating !== null ? w.rating - 5 : w.status === 'dropped' ? -1 : 2), 0)
      + e.planners.length * 0.5;
  }
  return all;
}

function popularHtml(gid) {
  const st = groupState.get(gid);
  if (!st) return '<p class="muted">Loading…</p>';
  let items = groupPopular(gid).filter(e => !popType || e.title.type === popType);
  if (popSort === 'rated') {
    items = items.filter(e => e.ratings.length)
      .sort((a, b) => b.fair - a.fair || b.watchers.length - a.watchers.length);
  } else if (popSort === 'popular') {
    items.sort((a, b) => b.points - a.points || b.watchers.length - a.watchers.length);
  } else {
    items.sort((a, b) => b.watchers.length - a.watchers.length || (b.avg ?? 0) - (a.avg ?? 0) || a.title.name.localeCompare(b.title.name));
  }
  items = items.slice(0, 50);

  const types = [{ id: '', label: 'All' }, ...TYPES];
  let html = `<h3>Popular in ${esc(st.group ? st.group.name : 'this group')}</h3>
    <div class="seg three" role="group" aria-label="Sort">
      <button type="button" class="seg-btn${popSort === 'popular' ? ' on' : ''}" data-popsort="popular">Popular</button>
      <button type="button" class="seg-btn${popSort === 'watched' ? ' on' : ''}" data-popsort="watched">Most watched</button>
      <button type="button" class="seg-btn${popSort === 'rated' ? ' on' : ''}" data-popsort="rated">Top rated</button>
    </div>
    <p class="muted small">${popSort === 'popular' ? 'More people watching it and higher ratings both push a title up. Low ratings push it down.'
      : popSort === 'watched' ? 'How many people in the group watched or read it.'
      : 'Average rating. Titles rated by more people count for more.'}</p>
    <div class="chips">${types.map(t => `<button type="button" class="tab${popType === t.id ? ' on' : ''}" data-poptype="${t.id}">${esc(t.label)}</button>`).join('')}</div>`;

  if (!items.length) {
    html += `<p class="rec-note">${popSort === 'rated' ? 'Nobody has rated anything here yet.' : 'Nothing watched yet in this group.'} As people add and rate titles, they'll show up here.</p>`;
    return html;
  }
  html += '<div class="pop-list">' + items.map((e, i) => {
    const t = e.title;
    const people = e.watchers
      .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1))
      .map(w => `${w.uid === me ? 'You' : w.name}${w.rating !== null ? ' ★' + w.rating : ''}${w.status === 'dropped' ? ' (dropped)' : ''}`);
    const mine = alreadyHave({ name: t.name, source: t.source });
    return `<div class="pop-row">
      <span class="pop-rank">${i + 1}</span>
      ${coverHtml(t, 'rcover')}
      <div class="fy-info">
        <b>${esc(t.name)}</b>
        <small>${esc(typeInfo(t.type).label)}</small>
        <span class="pop-stats">${e.watchers.length} watched${e.avg !== null ? ` · ★ ${e.avg.toFixed(1)} avg` : ''}${e.ratings.length > 1 ? ` (${e.ratings.length} ratings)` : ''}${e.planners.length ? ` · ${e.planners.length} want to` : ''}</span>
        <small class="pop-people">${esc(people.slice(0, 4).join(' · '))}${people.length > 4 ? ` · +${people.length - 4} more` : ''}</small>
        ${mine ? '<small class="pop-mine">✓ In your list</small>'
          : `<div class="fy-buttons"><button type="button" class="pill-btn accent" data-popadd="${esc(e.key)}">+ Plan to start</button></div>`}
      </div>
    </div>`;
  }).join('') + '</div>';
  return html;
}

function addPopularToMine(gid, key) {
  const e = groupPopular(gid).find(x => x.key === key);
  if (!e || alreadyHave({ name: e.title.name, source: e.title.source })) return;
  const t = e.title;
  titles.push(normalizeTitle({
    name: t.name, type: t.type, status: 'plan', tags: t.tags, genres: t.genres, cover: t.cover, total: t.total,
    ongoing: t.ongoing, source: t.source, seasonCount: t.seasonCount, volumes: t.volumes,
  }));
  persist();
  render();
  fmessage = `Added “${t.name}” to your Plan to start.`;
  renderFriends();
}

$('#friends-body').addEventListener('click', (e) => {
  const s = e.target.closest('[data-popsort]');
  if (s) { popSort = s.dataset.popsort; renderFriends(); return; }
  const ty = e.target.closest('[data-poptype]');
  if (ty) { popType = ty.dataset.poptype; renderFriends(); return; }
  const add = e.target.closest('[data-popadd]');
  if (add) addPopularToMine(fview.gid, add.dataset.popadd);
});
