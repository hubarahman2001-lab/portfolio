/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// Stats and Backup screens (opened from Menu). Uses titles, persist, render from app.js.

// ---------- Stats ----------

function renderStats() {
  const body = $('#stats-body');
  if (!titles.length) {
    body.innerHTML = '<p class="muted">Add some titles first, then come back here.</p>';
    return;
  }
  const rated = titles.filter(t => t.rating !== null);
  const avg = rated.length ? (rated.reduce((s, t) => s + t.rating, 0) / rated.length).toFixed(1) : '—';
  const head = `<div class="stat-tiles">
    <div class="tile"><b>${titles.length}</b><span>titles</span></div>
    <div class="tile"><b>${titles.filter(t => t.status === 'completed').length}</b><span>completed</span></div>
    <div class="tile"><b>${avg}</b><span>avg rating</span></div>
  </div>`;

  const short = { active: 'Now', plan: 'Plan', hold: 'Hold', completed: 'Done', dropped: 'Drop' };
  let table = '<div class="table-wrap"><table class="stats"><thead><tr><th>Type</th>' +
    STATUSES.map(s => `<th title="${esc(s.label)}">${short[s.id]}</th>`).join('') + '<th>All</th></tr></thead><tbody>';
  for (const ty of TYPES) {
    const ofType = titles.filter(t => t.type === ty.id);
    if (!ofType.length) continue;
    table += `<tr><th>${ty.label}</th>` + STATUSES.map(s => {
      const n = ofType.filter(t => t.status === s.id).length;
      return `<td>${n || '·'}</td>`;
    }).join('') + `<td><b>${ofType.length}</b></td></tr>`;
  }
  table += '<tr class="total"><th>All</th>' + STATUSES.map(s => `<td>${titles.filter(t => t.status === s.id).length}</td>`).join('') +
    `<td><b>${titles.length}</b></td></tr></tbody></table></div>`;
  const legend = '<p class="muted small">Now = Watching / Reading · Plan = Plan to start · Hold = On hold · Done = Completed · Drop = Dropped</p>';
  body.innerHTML = head + table + legend;
}

// ---------- Backup ----------

function renderBackupInfo() {
  const d = lastExportDate();
  $('#last-export').textContent = d ? `Last backup from this device: ${d}` : 'You have not exported a backup from this device yet.';
}

$('#btn-export').addEventListener('click', () => {
  downloadBackup(titles);
  renderBackupInfo();
  renderBackupBanner();
  showToast(`Backup saved (${titles.length} titles).`);
});

$('#btn-import').addEventListener('click', () => $('#import-file').click());

$('#import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let incoming;
  try {
    incoming = parseBackup(await file.text());
  } catch (err) {
    await ask('Could not import', err.message, [{ label: 'OK', value: true }]);
    return;
  }
  const choice = await ask('Import backup?', `This file has ${incoming.length} title${incoming.length === 1 ? '' : 's'}. You have ${titles.length} now.\n\nAdd them to your list, or replace your whole list with the file?`, [
    { label: 'Add to my list', value: 'merge', style: 'primary' },
    { label: 'Replace my list', value: 'replace', style: 'danger' },
    { label: 'Cancel', value: null },
  ]);
  if (!choice) return;
  titles = choice === 'replace' ? incoming : mergeTitles(titles, incoming);
  persist();
  render();
  $('#dlg-backup').close();
  showToast(`Imported. You now have ${titles.length} titles.`);
});

$('#btn-stats').addEventListener('click', () => { $('#dlg-menu').close(); renderStats(); $('#dlg-stats').showModal(); });
$('#btn-backup').addEventListener('click', () => { $('#dlg-menu').close(); renderBackupInfo(); $('#dlg-backup').showModal(); });

// ---------- Update title info ----------
// Fetches the latest seasons, episode/chapter counts, volumes, genres and
// "still coming out" for every looked-up title. Returns { checked, changed, problems }.

async function updateTitleInfo(list) {
  const linked = list.filter(t => t.source);
  const { details, problems } = await fetchDetailsFor(linked);
  let changed = 0;
  for (const t of linked) {
    if (applyDetails(t, details.get(t.id))) { t.updatedAt = Date.now(); changed++; }
  }
  if (changed) { persist(); render(); }
  return { checked: linked.length, changed, problems };
}

$('#btn-update-info').addEventListener('click', async () => {
  const btn = $('#btn-update-info');
  const linked = titles.filter(t => t.source).length;
  if (!linked) {
    await ask('Nothing to update', 'Only titles added with Look up, Swipe or suggestions can be updated. Titles typed by hand can be linked by opening them and tapping Look up.', [{ label: 'OK', value: true }]);
    return;
  }
  btn.disabled = true;
  btn.textContent = `Updating ${linked} title${linked === 1 ? '' : 's'}…`;
  const { checked, changed, problems } = await updateTitleInfo(titles);
  btn.disabled = false;
  btn.textContent = 'Update title info';
  await ask('Title info updated', `Checked ${checked} title${checked === 1 ? '' : 's'}, ${changed} had new info (seasons, episodes, chapters, genres or status).` + (problems.length ? '\n\n' + problems.join('\n') : ''), [{ label: 'OK', value: true }]);
});

// ---------- Keeping records safe ----------

const SNOOZE_KEY = STORE_KEY + '.backupSnooze';
let storageKept = false;

// Ask the browser not to clear this app's data when the phone is low on space.
(async () => {
  try {
    if (navigator.storage && navigator.storage.persist) {
      storageKept = (await navigator.storage.persisted()) || (await navigator.storage.persist());
    }
  } catch (e) { /* not supported; backups still work */ }
})();

function daysSince(dateStr) {
  if (!dateStr) return Infinity;
  return (Date.now() - new Date(dateStr + 'T00:00:00').getTime()) / 86400000;
}

// A reminder on the home screen when there's no backup from the last 2 weeks.
function renderBackupBanner() {
  let snoozed = '';
  try { snoozed = localStorage.getItem(SNOOZE_KEY) || ''; } catch (e) {}
  const due = titles.length >= 3 && daysSince(lastExportDate()) > 14 && daysSince(snoozed) > 7;
  const banner = $('#backup-banner');
  banner.hidden = !due;
  if (due) {
    $('#backup-banner-text').textContent = lastExportDate()
      ? `Your last backup was on ${lastExportDate()}. Save a new one so you never lose your list.`
      : `You have ${titles.length} titles and no backup yet. Save one so you never lose your list.`;
  }
}

$('#btn-banner-backup').addEventListener('click', () => {
  downloadBackup(titles);
  renderBackupBanner();
  showToast(`Backup saved (${titles.length} titles).`);
});
$('#btn-banner-later').addEventListener('click', () => {
  try { localStorage.setItem(SNOOZE_KEY, todayStr()); } catch (e) {}
  renderBackupBanner();
});

renderBackupBanner();
