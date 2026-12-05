/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
'use strict';
const $ = s => document.querySelector(s);
const KEY = 'workWins.v1';
const CATS = ['Time', 'People', 'Risk', 'Quality', 'Scope', 'Reputation'];
const ANGLES = [
  ['Time', 'hours saved, deadlines beaten, faster turnaround'],
  ['People', 'who uses your work, who you trained, who asks for you'],
  ['Risk', 'mistakes caught, problems prevented, escalations avoided'],
  ['Quality', 'fewer errors, fewer revisions, a clearer process'],
  ['Scope', 'volume handled, number of projects, teams supported'],
  ['Reputation', 'praise, being the go-to, getting asked back']
];
const STARTERS = [
  'Created ___, now used by ___.',
  'Caught ___ before it ___.',
  'Cut ___ from ___ to ___.',
  'Became the go-to person for ___.',
  'Was asked by ___ to lead ___.',
  'Took ___ off my manager’s plate.',
  'Turned a messy ___ into a repeatable ___.'
];

let wins = load();
let ui = { view: 'all', month: '', cat: '', q: '' };

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    const arr = Array.isArray(raw) ? raw : (raw && raw.wins) || [];
    return arr.map(norm).filter(Boolean);
  } catch { return []; }
}
function norm(w) {
  if (!w || typeof w.action !== 'string') return null;
  return {
    id: w.id || uid(),
    date: /^\d{4}-\d{2}-\d{2}$/.test(w.date) ? w.date : today(),
    action: w.action.trim(),
    impact: typeof w.impact === 'string' ? w.impact.trim() : '',
    proof: typeof w.proof === 'string' ? w.proof.trim() : '',
    cat: CATS.includes(w.cat) ? w.cat : '',
    star: w.star ? 1 : 0,
    createdAt: w.createdAt || Date.now()
  };
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(wins)); return true; } catch { return false; } }
function uid() { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function today() { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
function p2(n) { return String(n).padStart(2, '0'); }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function monthKey(d) { return d.slice(0, 7); }
function monthLabel(k) { const [y, m] = k.split('-'); return MON[+m - 1] + ' ' + y; }
function dayLabel(d) { const [, m, dd] = d.split('-'); return MON[+m - 1] + ' ' + (+dd); }

/* ---------- Stats ---------- */
function renderStats() {
  const total = wins.length;
  const thisMonth = wins.filter(w => monthKey(w.date) === today().slice(0, 7)).length;
  const starred = wins.filter(w => w.star).length;
  $('#stats').innerHTML =
    `<div class="stat hero"><b>${total}</b><span>wins logged</span></div>
     <div class="stat"><b>${thisMonth}</b><span>this month</span></div>
     <div class="stat"><b>${starred}</b><span>starred</span></div>`;
}

/* ---------- Filters ---------- */
function monthsPresent() {
  return [...new Set(wins.map(w => monthKey(w.date)))].sort().reverse();
}
function renderFilters() {
  const months = monthsPresent();
  const bits = [`<button class="fchip${ui.cat === '' && ui.month === '' ? ' on' : ''}" data-f="all">All</button>`];
  CATS.forEach(c => { if (wins.some(w => w.cat === c)) bits.push(`<button class="fchip${ui.cat === c ? ' on' : ''}" data-cat="${c}">${c}</button>`); });
  months.forEach(m => bits.push(`<button class="fchip${ui.month === m ? ' on' : ''}" data-month="${m}">${monthLabel(m)}</button>`));
  $('#filters').innerHTML = bits.join('');
}

/* ---------- List ---------- */
function visible() {
  const q = ui.q.toLowerCase();
  return wins.filter(w => {
    if (ui.view === 'top' && !w.star) return false;
    if (ui.month && monthKey(w.date) !== ui.month) return false;
    if (ui.cat && w.cat !== ui.cat) return false;
    if (q && !(w.action + ' ' + w.impact + ' ' + w.proof).toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}
function winHtml(w) {
  return `<article class="win${w.star ? ' star' : ''}" data-id="${w.id}">
    <div class="wtop"><span class="wdate">${dayLabel(w.date)}</span>${w.star ? '<span class="star-i">★</span>' : ''}</div>
    <h3>${esc(w.action)}</h3>
    ${w.impact ? `<p class="wimpact"><b>Impact</b>${esc(w.impact)}</p>` : ''}
    ${w.proof ? `<span class="wproof">Proof · ${esc(w.proof)}</span>` : ''}
    ${w.cat ? `<span class="wcat">${w.cat}</span>` : ''}
  </article>`;
}
function render() {
  renderStats();
  renderFilters();
  const list = visible();
  const empty = $('#empty');
  if (!wins.length) { $('#list').innerHTML = ''; empty.hidden = false; return; }
  empty.hidden = true;
  if (!list.length) { $('#list').innerHTML = `<p class="empty" style="padding:30px">No wins match that. Try clearing the filters.</p>`; return; }
  let html = '', curMonth = '';
  list.forEach(w => {
    const mk = monthKey(w.date);
    if (mk !== curMonth) {
      curMonth = mk;
      const n = list.filter(x => monthKey(x.date) === mk).length;
      html += `<div class="mhead"><b>${monthLabel(mk)}</b><span>${n} win${n > 1 ? 's' : ''}</span></div>`;
    }
    html += winHtml(w);
  });
  $('#list').innerHTML = html;
}

/* ---------- Form ---------- */
const form = $('#form');
function fillChips() {
  $('#starters').innerHTML = STARTERS.map(s => `<button type="button" class="schip">${esc(s)}</button>`).join('');
  $('#cats').innerHTML = CATS.map(c => `<button type="button" class="cchip" data-c="${c}">${c}</button>`).join('');
  $('#angles').innerHTML = ANGLES.map(a => `<div><b>${a[0]}</b> — ${a[1]}</div>`).join('');
}
function openForm(id) {
  const w = id ? wins.find(x => x.id === id) : null;
  $('#dlg-title').textContent = w ? 'Edit win' : 'New win';
  form.reset();
  form.id.value = w ? w.id : '';
  form.action.value = w ? w.action : '';
  form.impact.value = w ? w.impact : '';
  form.proof.value = w ? w.proof : '';
  form.date.value = w ? w.date : today();
  form.star.value = w && w.star ? '1' : '0';
  form.cat.value = w ? w.cat : '';
  setStar(form.star.value === '1');
  [...$('#cats').children].forEach(c => c.classList.toggle('on', c.dataset.c === form.cat.value));
  $('#del').hidden = !w;
  $('#dlg').showModal();
  $('#dlg .sheet-body').scrollTop = 0;
}
function setStar(on) { const b = $('#startoggle'); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.textContent = on ? '★ Top win' : '★ Star it'; form.star.value = on ? '1' : '0'; }
$('#startoggle').addEventListener('click', () => setStar(form.star.value !== '1'));
$('#cats').addEventListener('click', e => {
  const b = e.target.closest('.cchip'); if (!b) return;
  const on = b.classList.contains('on');
  [...$('#cats').children].forEach(c => c.classList.remove('on'));
  if (!on) b.classList.add('on');
  form.cat.value = on ? '' : b.dataset.c;
});
$('#starters').addEventListener('click', e => {
  const b = e.target.closest('.schip'); if (!b) return;
  const ta = form.action; const t = b.textContent;
  ta.value = ta.value.trim() ? ta.value.replace(/\s*$/, ' ') + t : t;
  ta.focus();
});
form.addEventListener('submit', e => {
  const action = form.action.value.trim();
  if (!action) { e.preventDefault(); return; }
  const data = { id: form.id.value || uid(), date: form.date.value || today(), action,
    impact: form.impact.value.trim(), proof: form.proof.value.trim(),
    cat: form.cat.value, star: form.star.value === '1' ? 1 : 0 };
  const i = wins.findIndex(x => x.id === data.id);
  if (i >= 0) data.createdAt = wins[i].createdAt, wins[i] = norm(data); else wins.push(norm(data));
  save(); render(); toast(i >= 0 ? 'Win updated' : 'Win added ★');
});
$('#del').addEventListener('click', () => {
  const id = form.id.value; if (!id) return;
  wins = wins.filter(w => w.id !== id); save(); render(); $('#dlg').close(); toast('Win deleted');
});

/* ---------- Interactions ---------- */
$('#fab').addEventListener('click', () => openForm());
$('#empty-add').addEventListener('click', () => openForm());
$('#list').addEventListener('click', e => { const c = e.target.closest('.win'); if (c) openForm(c.dataset.id); });
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('.tab'); if (!b) return;
  ui.view = b.dataset.view;
  [...$('#tabs').children].forEach(t => t.classList.toggle('on', t === b));
  render();
});
$('#filters').addEventListener('click', e => {
  const b = e.target.closest('.fchip'); if (!b) return;
  if (b.dataset.f === 'all') { ui.month = ''; ui.cat = ''; }
  else if (b.dataset.month) { ui.month = ui.month === b.dataset.month ? '' : b.dataset.month; ui.cat = ''; }
  else if (b.dataset.cat) { ui.cat = ui.cat === b.dataset.cat ? '' : b.dataset.cat; ui.month = ''; }
  render();
});
$('#search').addEventListener('input', e => { ui.q = e.target.value; render(); });
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
document.querySelectorAll('dialog.sheet').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

/* ---------- Menu / export / backup ---------- */
$('#btn-menu').addEventListener('click', () => $('#menu').showModal());
$('#m-export').addEventListener('click', () => {
  if (!wins.length) { toast('No wins yet'); return; }
  const by = {};
  [...wins].sort((a, b) => b.date.localeCompare(a.date)).forEach(w => { const k = monthLabel(monthKey(w.date)); (by[k] = by[k] || []).push(w); });
  let t = 'MY WINS\n';
  for (const k in by) {
    t += '\n' + k.toUpperCase() + '\n';
    by[k].forEach(w => { t += '\n• ' + w.action + (w.impact ? '\n  Impact: ' + w.impact : '') + (w.proof ? '\n  Proof: ' + w.proof : '') + '\n'; });
  }
  $('#outtext').value = t.trim();
  $('#menu').close(); $('#out').showModal();
});
$('#copybtn').addEventListener('click', async () => {
  const ta = $('#outtext');
  try { await navigator.clipboard.writeText(ta.value); toast('Copied'); }
  catch { ta.select(); document.execCommand('copy'); toast('Copied'); }
});
$('#m-backup').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(wins, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'work-wins-backup.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $('#menu').close();
});
$('#m-import').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(r.result);
      const arr = (Array.isArray(data) ? data : data.wins || []).map(norm).filter(Boolean);
      const seen = new Set(wins.map(w => w.id));
      let added = 0;
      arr.forEach(w => { if (!seen.has(w.id)) { wins.push(w); seen.add(w.id); added++; } });
      save(); render(); $('#menu').close(); toast(added + ' win' + (added === 1 ? '' : 's') + ' imported');
    } catch { toast('That file could not be read'); }
  };
  r.readAsText(f); e.target.value = '';
});

/* ---------- Toast ---------- */
let toastT;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 1900); }

fillChips();
render();
