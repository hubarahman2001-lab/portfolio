/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// "Look up" in the add/edit form, and the Settings screen (TMDB key).
// Adding by hand always keeps working, even when a lookup finds nothing.

let lookupResults = [];
let lookupBusy = false;

function resetLookup() {
  lookupResults = [];
  const box = $('#lookup-results');
  box.hidden = true;
  box.innerHTML = '';
  setLookupBusy(false);
}

function setLookupBusy(busy) {
  lookupBusy = busy;
  const btn = $('#btn-lookup');
  btn.disabled = busy;
  btn.textContent = busy ? 'Looking…' : 'Look up';
}

function resultMeta(r) {
  const bits = [typeInfo(r.type).label];
  if (r.extra && r.extra !== typeInfo(r.type).label) bits.push(r.extra);
  if (r.year) bits.push(r.year);
  if (r.total) bits.push(`${r.total} ${typeInfo(r.type).unit === 'chapter' ? 'ch' : 'eps'}`);
  if (r.ongoing) bits.push('ongoing');
  return bits.join(' · ');
}

function showLookupMessage(html) {
  const box = $('#lookup-results');
  box.innerHTML = `<div class="lookup-msg">${html}</div>`;
  box.hidden = false;
}

async function runLookup() {
  if (lookupBusy) return;
  const q = form.name.value.trim();
  if (!q) {
    $('#name-error').hidden = false;
    form.name.focus();
    return;
  }
  $('#name-error').hidden = true;
  const type = currentFormType();
  form.name.blur(); // closes the phone keyboard so results are visible
  setLookupBusy(true);
  showLookupMessage(`Searching ${sourceName(type)}…`);
  try {
    lookupResults = await lookupTitles(q, type);
  } catch (err) {
    lookupResults = [];
    const msg = err instanceof LookupError ? err.message : 'Something went wrong with the lookup.';
    showLookupMessage(`${esc(msg)}<br>You can still fill in the rest by hand.`);
    setLookupBusy(false);
    return;
  }
  setLookupBusy(false);
  if (!lookupResults.length) {
    showLookupMessage(`Nothing found on ${sourceName(type)} for “${esc(q)}”. Check the type and spelling, or just fill in the rest by hand.`);
    return;
  }
  const box = $('#lookup-results');
  box.innerHTML = `<div class="lookup-head"><span>Tap the right one</span><button type="button" class="link-btn" id="btn-lookup-close">Close</button></div>` +
    lookupResults.map((r, i) => `<button type="button" class="result" data-pick="${i}">
      ${coverHtml(r, 'rcover')}
      <span class="rinfo"><b>${esc(r.name)}</b>${r.altName ? `<small>${esc(r.altName)}</small>` : ''}<small>${esc(resultMeta(r))}</small></span>
    </button>`).join('') +
    `<p class="muted small">Results from ${sourceName(type)}.</p>`;
  box.hidden = false;
}

async function pickResult(i) {
  const r = lookupResults[i];
  if (!r) return;
  form.name.value = r.name;
  const typeInput = form.querySelector(`input[name="type"][value="${r.type}"]`);
  if (typeInput) typeInput.checked = true;
  if (r.cover) form.cover.value = r.cover;
  if (r.total) form.total.value = r.total;
  form.ongoing.checked = r.ongoing;
  if (r.tags.length) {
    const current = form.tags.value.split(',').map(s => s.trim()).filter(Boolean);
    for (const tag of r.tags) if (!current.some(c => c.toLowerCase() === tag.toLowerCase())) current.push(tag);
    form.tags.value = current.join(', ');
  }
  if (r.genres && r.genres.length) form.genres.value = r.genres.join(', ');
  form.source.value = JSON.stringify(r.source);
  form.details.value = JSON.stringify({ seasonCount: null, seasonEps: [], volumes: r.volumes || null, synopsis: r.synopsis || '' });
  updateFormForType();
  renderTagSuggestions();
  resetLookup();
  renderFormAbout();
  showToast(`Filled in from ${r.source.site === 'anilist' ? 'AniList' : r.source.site === 'tvmaze' ? 'TVmaze' : 'TMDB'}. Check it, then tap Save.`);

  // TV shows: get seasons and episode counts in the background.
  if (r.type === 'tv') refreshFormInfo(true);
}

// ---------- Seasons / chapters summary in the form ----------

function formAsTitle() {
  const d = readDetailsField();
  return {
    type: currentFormType(),
    total: Number(form.total.value) || null,
    ongoing: form.ongoing.checked,
    seasonCount: d.seasonCount || null,
    seasonEps: d.seasonEps || [],
    volumes: d.volumes || null,
  };
}

function renderFormAbout(note) {
  const t = formAsTitle();
  const about = aboutText(t);
  const hasSource = Boolean(readSourceField());
  $('#form-about-text').textContent = note || (about ? 'About: ' + about : '');
  $('#form-about-seasons').textContent = note ? '' : seasonBreakdown(t);
  $('#btn-refresh-info').hidden = !hasSource || t.type === 'movie';
  $('#form-about').hidden = !(about || note || (hasSource && t.type !== 'movie'));
}

// Gets the latest seasons, episodes/chapters and status for the title in the form.
async function refreshFormInfo(quiet) {
  const source = readSourceField();
  if (!source) return;
  const btn = $('#btn-refresh-info');
  btn.disabled = true;
  if (!quiet) renderFormAbout('Getting the latest info…');
  const key = form.source.value;
  const stand = { id: 'form', type: currentFormType(), source, genres: [], total: null };
  const { details, problems } = await fetchDetailsFor([stand]);
  btn.disabled = false;
  if (form.source.value !== key) return; // a different title was picked meanwhile
  const d = details.get('form');
  if (!d) { renderFormAbout(quiet ? '' : (problems[0] || 'No extra info found.')); return; }
  if (d.total && (!form.total.value || d.total > Number(form.total.value))) form.total.value = d.total;
  if (typeof d.ongoing === 'boolean') form.ongoing.checked = d.ongoing;
  if (d.genres && d.genres.length && !form.genres.value.trim()) form.genres.value = d.genres.join(', ');
  const old = readDetailsField();
  form.details.value = JSON.stringify({
    seasonCount: d.seasonCount || old.seasonCount || null,
    seasonEps: d.seasonEps && d.seasonEps.length ? d.seasonEps : old.seasonEps || [],
    volumes: d.volumes || old.volumes || null,
  });
  renderFormAbout();
  if (!quiet) showToast('Info updated. Tap Save to keep it.');
}

$('#btn-refresh-info').addEventListener('click', () => refreshFormInfo(false));
form.total.addEventListener('input', () => renderFormAbout());
form.ongoing.addEventListener('change', () => renderFormAbout());

$('#btn-lookup').addEventListener('click', runLookup);

// Pressing Search/Enter on the phone keyboard in the name box runs the lookup.
form.name.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); runLookup(); }
});

$('#lookup-results').addEventListener('click', (e) => {
  if (e.target.closest('#btn-lookup-close')) { resetLookup(); return; }
  const pick = e.target.closest('[data-pick]');
  if (pick) pickResult(Number(pick.dataset.pick));
});

// Changing the type clears old results, since they came from another database.
form.addEventListener('change', (e) => {
  if (e.target.name === 'type' && lookupResults.length) resetLookup();
  if (e.target.name === 'type') renderFormAbout();
});

// ---------- Settings ----------

function renderKeyStatus(text) {
  const key = getTmdbKey();
  $('#key-status').textContent = text || (key ? `A key is saved (ends in …${key.slice(-4)}).` : 'No key saved yet.');
  $('#btn-remove-key').hidden = !key;
}

$('#btn-settings').addEventListener('click', () => {
  $('#dlg-menu').close();
  $('#tmdb-key').value = '';
  renderKeyStatus();
  $('#dlg-settings').showModal();
});

$('#btn-save-key').addEventListener('click', async () => {
  const key = $('#tmdb-key').value.trim();
  if (!key) { renderKeyStatus('Paste your key in the box first.'); return; }
  const old = getTmdbKey();
  setTmdbKey(key);
  renderKeyStatus('Testing the key…');
  try {
    await testTmdbKey();
    $('#tmdb-key').value = '';
    renderKeyStatus(`Key works and is saved (ends in …${key.slice(-4)}).`);
  } catch (err) {
    setTmdbKey(old);
    const msg = err instanceof LookupError ? err.message : '';
    renderKeyStatus(msg.includes('did not accept') ? 'TMDB did not accept that key. Check you copied all of it.' : msg || 'That key did not work.');
  }
});

$('#btn-remove-key').addEventListener('click', async () => {
  const ok = await ask('Remove TMDB key?', 'Movie lookup will stop working until you add a key again.', [
    { label: 'Cancel', value: false },
    { label: 'Remove', value: true, style: 'danger' },
  ]);
  if (!ok) return;
  setTmdbKey('');
  renderKeyStatus();
});
