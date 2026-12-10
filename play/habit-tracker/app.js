/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
'use strict';
const $ = s => document.querySelector(s);
const KEY = 'streaks.v1';
const COLORS = ['#ff6a3d', '#f7b500', '#34c759', '#2bb3c0', '#4b7bec', '#8b5cf6', '#ec4899', '#111827'];
const ICONS = {
  flame: 'M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3 0-6 1-9z',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  book: 'M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10',
  bolt: 'M13 2 5 14h6l-1 8 8-12h-6z',
  calm: 'M10 6.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M4 17c3 0 5-2 8-2s5 2 8 2M8 21h8M12 9v6',
  dumbbell: 'M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12',
  leaf: 'M5 19C5 10 11 5 20 4c0 9-5 15-14 15zM5 19l8-8',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  music: 'M9 18V6l10-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM19 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  sun: 'M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4',
  target: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  cup: 'M5 8h11v6a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5zM16 9h2a2.5 2.5 0 0 1 0 5h-2',
  list: 'M5 6l2 2 3-3M12 7h7M5 14l2 2 3-3M12 15h7'
};
const OLD_EMOJI = { '🔥': 'flame', '💧': 'drop', '📚': 'book', '🏃': 'bolt', '🚶': 'bolt', '🧘': 'calm', '🙏': 'calm', '💪': 'dumbbell', '🥗': 'leaf', '😴': 'moon', '🌙': 'moon', '✍️': 'pen', '🎸': 'music', '🧠': 'bulb', '💻': 'bulb', '☀️': 'sun', '🎯': 'target', '📵': 'target', '🦷': 'heart', '💊': 'heart', '🍵': 'cup', '📝': 'list', '🧹': 'list', '💰': 'list' };
// habit icons are drawn line icons; habits saved with an old emoji still show it as the matching icon
const ic = k => { k = ICONS[k] ? k : OLD_EMOJI[k]; return k ? `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}"/></svg>` : ''; };
const EMOJIS = Object.keys(ICONS);
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAYFULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let db = load();        // {habits:[], log:{habitId:{'YYYY-MM-DD':1}}}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY)) || {};
    return { habits: Array.isArray(raw.habits) ? raw.habits.map(normH).filter(Boolean) : [], log: raw.log && typeof raw.log === 'object' ? raw.log : {} };
  } catch { return { habits: [], log: {} }; }
}
function normH(h) {
  if (!h || typeof h.name !== 'string') return null;
  return {
    id: h.id || uid(), name: h.name.trim().slice(0, 60),
    emoji: typeof h.emoji === 'string' && h.emoji ? h.emoji : 'flame',
    color: COLORS.includes(h.color) ? h.color : COLORS[0],
    sched: Array.isArray(h.sched) ? h.sched.filter(d => d >= 0 && d <= 6) : 'daily',
    createdAt: h.createdAt || Date.now()
  };
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { return false; } }
function uid() { return 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
function p2(n) { return String(n).padStart(2, '0'); }
function key(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
const TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);

function scheduled(h, d) { return h.sched === 'daily' || h.sched.includes(d.getDay()); }
function done(h, d) { const l = db.log[h.id]; return !!(l && l[key(d)]); }
function toggle(h, d) {
  const k = key(d); db.log[h.id] = db.log[h.id] || {};
  if (db.log[h.id][k]) delete db.log[h.id][k]; else db.log[h.id][k] = 1;
  save();
}
function streak(h) {
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const d = addDays(TODAY, -i);
    if (!scheduled(h, d)) continue;
    if (done(h, d)) n++;
    else if (i === 0) continue;   // today not done yet doesn't break the streak
    else break;
  }
  return n;
}
function bestStreak(h) {
  const l = db.log[h.id] || {}; const dates = Object.keys(l).sort();
  if (!dates.length) return 0;
  let best = 0, run = 0, prev = null;
  // walk scheduled days across the span
  let d = new Date(dates[0]); d.setHours(0, 0, 0, 0);
  const end = new Date(dates[dates.length - 1]); end.setHours(0, 0, 0, 0);
  while (d <= end) {
    if (scheduled(h, d)) {
      if (l[key(d)]) { run++; best = Math.max(best, run); } else run = 0;
    }
    d = addDays(d, 1);
  }
  return best;
}

/* ---------- Render ---------- */
function todayHabits() { return db.habits.filter(h => scheduled(h, TODAY)); }
function renderStats() {
  const th = todayHabits();
  const doneToday = th.filter(h => done(h, TODAY)).length;
  const best = db.habits.reduce((m, h) => Math.max(m, streak(h)), 0);
  const total = db.habits.reduce((s, h) => s + Object.keys(db.log[h.id] || {}).length, 0);
  $('#stats').innerHTML =
    `<div class="stat hero"><b>${th.length ? Math.round(doneToday / th.length * 100) : 0}%</b><span>done today</span></div>
     <div class="stat"><b>${best}${ic('flame')}</b><span>best streak</span></div>
     <div class="stat"><b>${total}</b><span>check-ins</span></div>`;
}
function weekStrip(h) {
  let s = '';
  for (let i = 6; i >= 0; i--) {
    const d = addDays(TODAY, -i);
    const cls = (scheduled(h, d) && done(h, d) ? 'on ' : '') + (i === 0 ? 'today' : '');
    s += `<i class="${cls.trim()}"></i>`;
  }
  return s;
}
function habitHtml(h) {
  const st = streak(h);
  const isDone = done(h, TODAY);
  const streakTxt = st > 0 ? `<span class="fire">${ic('flame')}${st}</span> day${st > 1 ? 's' : ''}` : 'Start today';
  return `<article class="habit" data-id="${h.id}" style="--hc:${h.color}">
    <button class="hemoji" data-edit aria-label="Edit ${esc(h.name)}">${ic(h.emoji)}</button>
    <div class="hmid" data-edit>
      <div class="hname">${esc(h.name)}</div>
      <div class="hstreak">${streakTxt}</div>
      <div class="week">${weekStrip(h)}</div>
    </div>
    <button class="check${isDone ? ' done' : ''}" data-check aria-label="Mark ${esc(h.name)} done">✓</button>
  </article>`;
}
function render() {
  const now = new Date();
  $('#todayLabel').textContent = DAYFULL[now.getDay()] + ', ' + MON[now.getMonth()] + ' ' + now.getDate();
  renderStats();
  const th = todayHabits();
  const empty = $('#empty');
  if (!db.habits.length) { $('#list').innerHTML = ''; $('#daydone').textContent = ''; empty.hidden = false; return; }
  empty.hidden = true;
  const doneN = th.filter(h => done(h, TODAY)).length;
  $('#daydone').textContent = th.length ? `${doneN} / ${th.length} done` : 'Nothing scheduled today';
  $('#list').innerHTML = th.length
    ? th.map(habitHtml).join('')
    : `<p class="empty" style="padding:24px">Nothing scheduled for today. Enjoy the rest.</p>`;
}

/* ---------- Form ---------- */
const form = $('#form');
function fillPickers() {
  $('#colors').innerHTML = COLORS.map(c => `<button type="button" data-color="${c}" style="--d:${c}"></button>`).join('');
  $('#emojigrid').innerHTML = EMOJIS.map(e => `<button type="button" data-emoji="${e}" aria-label="${e}">${ic(e)}</button>`).join('');
  $('#daychips').innerHTML = DAYS.map((d, i) => `<button type="button" data-day="${i}">${d}</button>`).join('');
}
function openForm(id) {
  const h = id ? db.habits.find(x => x.id === id) : null;
  $('#dlg-title').textContent = h ? 'Edit habit' : 'New habit';
  form.reset();
  $('#emojigrid').hidden = true;
  form.id.value = h ? h.id : '';
  form.name.value = h ? h.name : '';
  const emoji = h ? h.emoji : 'flame'; form.emoji.value = emoji; $('#emojibtn').innerHTML = ic(emoji);
  const color = h ? h.color : COLORS[0]; form.color.value = color;
  [...$('#colors').children].forEach(b => b.classList.toggle('on', b.dataset.color === color));
  const daily = !h || h.sched === 'daily';
  form.sched.value = daily ? 'daily' : 'days';
  document.querySelector('.schip[data-sched=daily]').classList.toggle('on', daily);
  $('#daychips').classList.toggle('dim', daily);
  const days = (h && Array.isArray(h.sched)) ? h.sched : [];
  [...$('#daychips').children].forEach(b => b.classList.toggle('on', days.includes(+b.dataset.day)));
  $('#del').hidden = !h;
  $('#dlg').showModal(); $('#dlg .sheet-body').scrollTop = 0;
}
$('#emojibtn').addEventListener('click', () => { const g = $('#emojigrid'); g.hidden = !g.hidden; });
$('#emojigrid').addEventListener('click', e => { const b = e.target.closest('[data-emoji]'); if (!b) return; form.emoji.value = b.dataset.emoji; $('#emojibtn').innerHTML = ic(b.dataset.emoji); $('#emojigrid').hidden = true; });
$('#colors').addEventListener('click', e => { const b = e.target.closest('[data-color]'); if (!b) return; form.color.value = b.dataset.color; [...$('#colors').children].forEach(c => c.classList.toggle('on', c === b)); });
$('#daychips').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (!b) return; b.classList.toggle('on'); setDaily(false); });
const dailyChip = document.querySelector('.schip[data-sched=daily]');
function setDaily(on) { form.sched.value = on ? 'daily' : 'days'; dailyChip.classList.toggle('on', on); $('#daychips').classList.toggle('dim', on); if (on) [...$('#daychips').children].forEach(b => b.classList.remove('on')); }
dailyChip.addEventListener('click', () => setDaily(true));

form.addEventListener('submit', e => {
  const name = form.name.value.trim();
  if (!name) { e.preventDefault(); return; }
  let sched = 'daily';
  if (form.sched.value === 'days') {
    const days = [...$('#daychips').children].filter(b => b.classList.contains('on')).map(b => +b.dataset.day);
    sched = days.length ? days : 'daily';
  }
  const data = normH({ id: form.id.value || uid(), name, emoji: form.emoji.value, color: form.color.value, sched });
  const i = db.habits.findIndex(x => x.id === data.id);
  if (i >= 0) { data.createdAt = db.habits[i].createdAt; db.habits[i] = data; } else db.habits.push(data);
  save(); render(); toast(i >= 0 ? 'Habit updated' : 'Habit added');
});
$('#del').addEventListener('click', () => {
  const id = form.id.value; if (!id) return;
  db.habits = db.habits.filter(h => h.id !== id); delete db.log[id];
  save(); render(); $('#dlg').close(); toast('Habit deleted');
});

/* ---------- Interactions ---------- */
$('#fab').addEventListener('click', () => openForm());
$('#empty-add').addEventListener('click', () => openForm());
$('#list').addEventListener('click', e => {
  const card = e.target.closest('.habit'); if (!card) return;
  const h = db.habits.find(x => x.id === card.dataset.id); if (!h) return;
  if (e.target.closest('[data-check]')) {
    toggle(h, TODAY); const was = done(h, TODAY);
    render(); if (was) toast('Nice — ' + streak(h) + ' day streak');
  } else if (e.target.closest('[data-edit]')) openForm(h.id);
});
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
document.querySelectorAll('dialog.sheet').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

/* ---------- Menu / backup ---------- */
$('#btn-menu').addEventListener('click', () => $('#menu').showModal());
$('#m-backup').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'streaks-backup.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); $('#menu').close();
});
$('#m-import').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(r.result);
      const habits = (Array.isArray(data.habits) ? data.habits : []).map(normH).filter(Boolean);
      const seen = new Set(db.habits.map(h => h.id)); let added = 0;
      habits.forEach(h => { if (!seen.has(h.id)) { db.habits.push(h); seen.add(h.id); added++; } });
      if (data.log) for (const k in data.log) db.log[k] = Object.assign(db.log[k] || {}, data.log[k]);
      save(); render(); $('#menu').close(); toast(added + ' habit' + (added === 1 ? '' : 's') + ' imported');
    } catch { toast('That file could not be read'); }
  };
  r.readAsText(f); e.target.value = '';
});

/* ---------- Toast ---------- */
let toastT;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 1900); }

fillPickers();
render();
