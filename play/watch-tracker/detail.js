/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// Title detail view: tap a card to see its poster, summary and your own journal.

let currentDetailId = null;

function detailPoster(t) {
  const letter = esc(t.name.trim().charAt(0).toUpperCase() || '?');
  const img = t.cover ? `<img src="${esc(t.cover)}" alt="" referrerpolicy="no-referrer">` : '';
  return `<div class="dcover" data-letter="${letter}">${img}<span class="cover-letter">${letter}</span></div>`;
}

function detailBodyHtml(t) {
  const pct = progressPercent(t);
  const rating = t.rating !== null ? `★ ${t.rating} / 10` : 'Not rated yet';
  const metaBits = [typeInfo(t.type).label, statusLabel(t.status, t.type), t.year || ''].filter(Boolean);
  const genres = (t.genres || []).map(g => `<span class="tag">${esc(g)}</span>`).join('');
  const tags = (t.tags || []).map(g => `<span class="tag">${esc(g)}</span>`).join('');
  const about = aboutText(t, true);
  const summary = t.synopsis
    ? `<p class="detail-summary">${esc(t.synopsis)}</p>`
    : `<p class="muted small">No summary saved for this one yet.</p>
       <button type="button" class="pill-btn accent" data-getsummary>Get summary</button>`;
  const plus = canPlusOne(t) ? `<button type="button" class="big-btn" data-dplus>${plusLabel(t)}</button>` : '';
  const srcUrl = t.source && t.source.url
    ? `<p class="detail-src"><a href="${esc(t.source.url)}" target="_blank" rel="noopener">View more online ↗</a></p>` : '';
  const reason = t.status === 'dropped' && t.dropReason ? `<p class="reason">“${esc(t.dropReason)}”</p>` : '';

  return `
    <div class="detail-top">
      ${detailPoster(t)}
      <div class="detail-top-info">
        <h3>${esc(t.name)}</h3>
        <div class="meta">${metaBits.map(b => `<span>${esc(b)}</span>`).join('<span class="dot">·</span>')}</div>
        <div class="detail-rating">${esc(rating)}</div>
        <div class="prog">${esc(progressText(t))}</div>
        ${pct !== null ? `<div class="bar"><span style="width:${pct}%"></span></div>` : ''}
        ${about ? `<div class="muted small">${esc(about)}</div>` : ''}
      </div>
    </div>
    ${reason}
    ${plus ? `<div class="detail-actions">${plus}</div>` : ''}

    <h4 class="detail-h">Summary</h4>
    ${summary}

    ${genres ? `<h4 class="detail-h">Genres</h4><div class="tags">${genres}</div>` : ''}
    ${tags ? `<h4 class="detail-h">My tags</h4><div class="tags">${tags}</div>` : ''}

    <h4 class="detail-h">My journal</h4>
    <textarea id="detail-journal" class="detail-journal" rows="4"
      placeholder="Your own notes — what you thought, favourite moments, where you left off…">${esc(t.notes || '')}</textarea>
    <button type="button" class="pill-btn" data-savejournal>Save journal</button>
    ${srcUrl}
  `;
}

function openDetail(id) {
  const t = titles.find(x => x.id === id);
  if (!t) return;
  currentDetailId = id;
  $('#detail-body').innerHTML = detailBodyHtml(t);
  const dlg = $('#dlg-detail');
  if (!dlg.open) dlg.showModal();
  dlg.querySelector('.sheet-body').scrollTop = 0;
}

// Edit button in the header opens the full edit sheet for this title.
$('#btn-detail-edit').addEventListener('click', () => {
  const id = currentDetailId;
  $('#dlg-detail').close();
  if (id) openForm(id);
});

// Actions inside the detail view.
$('#detail-body').addEventListener('click', async (e) => {
  const t = titles.find(x => x.id === currentDetailId);
  if (!t) return;

  if (e.target.closest('[data-dplus]')) {
    plusOne(t.id);
    openDetail(t.id); // refresh so progress updates in place
    return;
  }

  if (e.target.closest('[data-savejournal]')) {
    const box = $('#detail-journal');
    t.notes = box.value.trim();
    t.updatedAt = Date.now();
    if (saveTitles(titles)) { showToast('Journal saved.'); render(); }
    else showToast('Could not save. Your browser storage may be full.');
    return;
  }

  const gs = e.target.closest('[data-getsummary]');
  if (gs) {
    gs.disabled = true;
    gs.textContent = 'Getting…';
    try {
      const results = await lookupTitles(t.name, t.type);
      const hit = (results || []).find(r => r.synopsis) || (results || [])[0];
      if (hit && hit.synopsis) {
        t.synopsis = hit.synopsis;
        t.updatedAt = Date.now();
        saveTitles(titles);
        openDetail(t.id);
        render();
      } else {
        gs.disabled = false;
        gs.textContent = 'Get summary';
        showToast('Could not find a summary for this title.');
      }
    } catch (err) {
      gs.disabled = false;
      gs.textContent = 'Get summary';
      showToast(err instanceof LookupError ? err.message : 'Could not get the summary. Try again later.');
    }
  }
});
