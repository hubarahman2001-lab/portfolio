/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// Friends screen: your groups, the people in a group, their lists, and comments.
// Uses share.js for everything online.

let fview = { screen: 'home' };   // home | group | person | title
let fbusy = false;
let fmessage = '';
let pendingInvite = '';

function timeAgo(ms) {
  if (!ms) return '';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(ms).toLocaleDateString();
}

function personName(gid, uid) {
  if (uid === me) return 'You';
  const st = groupState.get(gid);
  return (st && (st.members.get(uid)?.name || st.lists.get(uid)?.name)) || 'Someone';
}

function setFView(v) {
  fview = v;
  fmessage = '';
  renderFriends();
  $('#dlg-friends .sheet-body').scrollTop = 0;
}

// ---------- Screens ----------

function friendsHomeHtml() {
  if (!shareConfigured()) {
    return `<p>Sharing isn't switched on yet.</p>
      <p class="muted">The owner of this app needs to finish the one-time setup (SHARING-SETUP.md). After that, this screen lets you make a private group and invite people with a code.</p>`;
  }
  const groups = shareSettings.groups;
  let html = `<label class="field">Your name <small>(friends see this)</small>
      <div class="lookup-row"><input id="f-myname" type="text" maxlength="40" autocomplete="off" value="${esc(shareSettings.name)}" placeholder="e.g. Sara">
      <button type="button" class="pill-btn" data-fact="save-name">Save</button></div>
    </label>`;
  if (groups.length) {
    html += '<h3>Your groups</h3><div class="flist">' + groups.map(g => {
      const st = groupState.get(g.id);
      const people = st ? st.members.size : 0;
      const unread = unreadComments(g.id).length;
      return `<button type="button" class="frow" data-fgroup="${esc(g.id)}">
        <span class="frow-main"><b>${esc(g.name)}</b><small>${people ? `${people} ${people === 1 ? 'person' : 'people'}` : 'Connecting…'}${g.owner ? ' · you made it' : ''}</small></span>
        ${unread ? `<span class="badge">${unread}</span>` : ''}<span class="chev">›</span>
      </button>`;
    }).join('') + '</div>';
  } else {
    html += `<p class="muted">Make a private group and send the invite code to the people you choose. Everyone in the group can see each other's lists and comment on them.</p>`;
  }
  html += `<div class="panel">
      <h3>Join a group</h3>
      <p class="muted">Paste the invite code or link someone sent you.</p>
      <div class="lookup-row"><input id="f-invite" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Invite code" value="${esc(pendingInvite)}">
      <button type="button" class="pill-btn accent" data-fact="join">Join</button></div>
    </div>
    <div class="panel">
      <h3>Make a new group</h3>
      <div class="lookup-row"><input id="f-groupname" type="text" maxlength="40" autocomplete="off" placeholder="e.g. Family">
      <button type="button" class="pill-btn accent" data-fact="create">Create</button></div>
    </div>
    <p class="muted small">Your whole list (progress, ratings and notes) is shared with every group you're in. Nobody else can see it.</p>`;
  return html;
}

function groupHtml(gid) {
  const st = groupState.get(gid);
  const saved = shareSettings.groups.find(g => g.id === gid);
  if (!st || !saved) return '<p class="muted">Loading…</p>';
  if (st.error) {
    return `<p class="rec-note">${esc(st.error)}</p>
      <button type="button" class="danger-btn" data-fact="forget" data-gid="${esc(gid)}">Remove this group from my phone</button>`;
  }
  const owner = st.group && st.group.owner === me;
  const people = [...st.members.entries()].sort((a, b) => (a[0] === me ? -1 : b[0] === me ? 1 : (a[1].name || '').localeCompare(b[1].name || '')));
  const unread = unreadComments(gid);
  let html = `<h3>${esc(st.group ? st.group.name : saved.name)}</h3>
    <button type="button" class="big-btn" data-fpopular="${esc(gid)}">Popular in this group</button>`;

  html += '<div class="flist">' + people.map(([uid, m]) => {
    const list = st.lists.get(uid);
    const n = list ? list.titles.length : 0;
    const when = list && list.updatedAt && list.updatedAt.toMillis ? timeAgo(list.updatedAt.toMillis()) : '';
    const newHere = unread.filter(c => c.listOwner === uid).length;
    return `<div class="frow-wrap">
      <button type="button" class="frow" data-fperson="${esc(uid)}">
        <span class="frow-main"><b>${esc(uid === me ? `You (${m.name || 'no name'})` : m.name || 'Someone')}</b><small>${n} title${n === 1 ? '' : 's'}${when ? ' · updated ' + when : ''}</small></span>
        ${newHere ? `<span class="badge">${newHere}</span>` : ''}<span class="chev">›</span>
      </button>
      ${owner && uid !== me ? `<button type="button" class="link-btn danger-link" data-fact="remove" data-uid="${esc(uid)}">Remove</button>` : ''}
    </div>`;
  }).join('') + '</div>';

  const recent = st.comments.slice(-8).reverse();
  if (recent.length) {
    html += '<h3>Latest comments</h3><div class="flist">' + recent.map(c => `
      <button type="button" class="comment-row" data-fthread="${esc(c.listOwner)}|${esc(c.titleId)}">
        <small><b>${esc(personName(gid, c.author))}</b> on ${esc(c.titleName || 'a title')} (${esc(c.listOwner === me ? 'your list' : personName(gid, c.listOwner) + "'s list")}) · ${timeAgo(c.time)}</small>
        <span>${esc(c.text)}</span>
      </button>`).join('') + '</div>';
  }

  if (owner && st.group) {
    html += `<div class="panel">
      <h3>Invite people</h3>
      <p class="muted">Send this code or link only to people you want in the group.</p>
      <div class="invite-code" id="invite-code">${esc(inviteText(gid, st.group.code))}</div>
      <button type="button" class="big-btn" data-fact="share-invite">Send invite</button>
      <button type="button" class="big-btn secondary" data-fact="new-code">Make a new code</button>
      <p class="muted small">A new code stops old codes and links from working. People already in the group stay in.</p>
    </div>`;
    html += `<button type="button" class="danger-btn" data-fact="delete-group">Delete this group for everyone</button>`;
  } else {
    html += `<button type="button" class="danger-btn" data-fact="leave">Leave this group</button>`;
  }
  return html;
}

function personHtml(gid, uid) {
  const st = groupState.get(gid);
  const list = st && st.lists.get(uid);
  if (!list) return '<p class="muted">This person hasn\'t shared their list yet.</p>';
  const name = uid === me ? 'Your list' : `${personName(gid, uid)}'s list`;
  let html = `<h3>${esc(name)}</h3>`;
  for (const s of STATUSES) {
    const items = list.titles.filter(t => t.status === s.id)
      .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.updatedAt - a.updatedAt);
    if (!items.length) continue;
    html += `<h4 class="fsub">${esc(s.label)} · ${items.length}</h4><div class="flist">` + items.map(t => {
      const n = threadComments(gid, uid, t.id).length;
      return `<button type="button" class="shelf-row" data-ftitle="${esc(t.id)}">
        ${coverHtml(t, 'rcover')}
        <span class="rinfo">
          <b>${esc(t.name)}</b>
          <small>${esc(typeInfo(t.type).label)} · ${esc(progressText(t))}${t.rating !== null ? ` · <span class="rating">★ ${t.rating}</span>` : ''}</small>
          ${t.notes ? `<small class="shelf-note">${esc(t.notes)}</small>` : ''}
          ${n ? `<small class="ccount">${n} comment${n === 1 ? '' : 's'}</small>` : ''}
        </span>
      </button>`;
    }).join('') + '</div>';
  }
  return html;
}

function titleHtml(gid, uid, titleId) {
  const st = groupState.get(gid);
  const t = st && st.lists.get(uid)?.titles.find(x => x.id === titleId);
  if (!t) return '<p class="muted">This title is no longer in their list.</p>';
  const about = aboutText(t);
  const thread = threadComments(gid, uid, titleId);
  const inMine = alreadyHave({ name: t.name, source: t.source || { site: '', id: '' } });
  let html = `<div class="pick">
      ${coverHtml(t, 'cover')}
      <div class="pick-info">
        <b>${esc(t.name)}</b>
        <span class="muted small">${esc(uid === me ? 'Your list' : personName(gid, uid) + "'s list")} · ${esc(statusLabel(t.status, t.type))}</span>
        <span class="small">${esc(progressText(t))}${t.rating !== null ? ` · <span class="rating">★ ${t.rating}</span>` : ''}</span>
        ${about ? `<span class="muted small">${esc(about)}</span>` : ''}
      </div>
    </div>`;
  if (t.notes) html += `<div class="card-note">${esc(t.notes)}</div>`;
  if (t.dropReason && t.status === 'dropped') html += `<p class="muted small">Why dropped: “${esc(t.dropReason)}”</p>`;
  if (uid !== me && !inMine) html += `<button type="button" class="pill-btn" data-fact="add-to-mine">+ Add to my Plan to start</button>`;

  html += '<h3>Comments</h3>';
  html += thread.length ? '<div class="thread">' + thread.map(c => `
      <div class="comment${c.author === me ? ' mine' : ''}">
        <small><b>${esc(personName(gid, c.author) === 'Someone' ? c.authorName || 'Someone' : personName(gid, c.author))}</b> · ${timeAgo(c.time)}</small>
        <span>${esc(c.text)}</span>
        ${c.author === me || (st.group && st.group.owner === me) ? `<button type="button" class="link-btn small-link" data-fact="del-comment" data-cid="${esc(c.id)}">Delete</button>` : ''}
      </div>`).join('') + '</div>'
    : `<p class="muted">No comments yet. ${uid === me ? 'Friends can ask you about this here.' : 'Ask how it is, or say what you think!'}</p>`;
  html += `<div class="note-row">
      <input id="f-comment" type="text" maxlength="500" autocomplete="off" enterkeyhint="send" placeholder="${uid === me ? 'Reply…' : 'Ask or comment…'}">
      <button type="button" class="pill-btn accent" data-fact="send-comment">Send</button>
    </div>`;
  return html;
}

function renderFriends() {
  if (!$('#dlg-friends').open) return;
  const v = fview;
  const back = $('#btn-friends-back');
  back.hidden = v.screen === 'home';
  $('#friends-title').textContent = v.screen === 'home' ? 'Friends' : v.screen === 'group' ? 'Group' : v.screen === 'person' ? 'List' : v.screen === 'popular' ? 'Popular' : 'Title';
  let html = v.screen === 'group' ? groupHtml(v.gid)
    : v.screen === 'popular' ? popularHtml(v.gid)
    : v.screen === 'person' ? personHtml(v.gid, v.uid)
    : v.screen === 'title' ? titleHtml(v.gid, v.uid, v.titleId)
    : friendsHomeHtml();
  if (fmessage) html = `<p class="rec-note fmsg">${esc(fmessage)}</p>` + html;
  // Keep what's being typed when live updates redraw the screen.
  const typing = document.activeElement && document.activeElement.closest('#friends-body') ? document.activeElement : null;
  const keep = typing ? { id: typing.id, value: typing.value } : null;
  $('#friends-body').innerHTML = html;
  if (keep && keep.id) {
    const el = document.getElementById(keep.id);
    if (el) { el.value = keep.value; el.focus(); }
  }
  if (v.screen === 'group' || v.screen === 'person' || v.screen === 'title') markGroupSeen(v.gid);
}

function renderFriendsBadge() {
  const n = shareConfigured() ? totalUnread() : 0;
  const b = $('#friends-badge');
  b.hidden = !n;
  b.textContent = n;
}

onShareChange(() => { renderFriendsBadge(); renderFriends(); });

// ---------- Actions ----------

async function friendsAction(act, el) {
  if (fbusy) return;
  const v = fview;
  const run = async (fn, okMsg) => {
    fbusy = true;
    el.disabled = true;
    try {
      await fn();
      fmessage = okMsg || '';
    } catch (err) {
      fmessage = err.message;
    } finally {
      fbusy = false;
      renderFriends();
    }
  };
  if (act === 'save-name') {
    const name = $('#f-myname').value.trim();
    if (!name) { fmessage = 'Type a name first.'; renderFriends(); return; }
    return run(() => renameMe(name), 'Name saved.');
  }
  const needName = () => {
    const typed = $('#f-myname') ? $('#f-myname').value.trim() : '';
    if (typed && typed !== shareSettings.name) { shareSettings.name = typed.slice(0, 40); saveShareSettings(); }
    if (!myName()) { fmessage = 'First type your name at the top, so friends know who you are.'; renderFriends(); return false; }
    return true;
  };
  if (act === 'create') {
    const name = $('#f-groupname').value.trim();
    if (!needName()) return;
    if (!name) { fmessage = 'Type a name for the group, e.g. Family.'; renderFriends(); return; }
    return run(async () => { const gid = await createGroup(name.slice(0, 40)); fview = { screen: 'group', gid }; }, 'Group made! Now send the invite to the people you want.');
  }
  if (act === 'join') {
    const code = $('#f-invite').value;
    if (!needName()) return;
    return run(async () => { const gid = await joinGroup(code); pendingInvite = ''; fview = { screen: 'group', gid }; }, 'You joined the group. Your list is now shared with them.');
  }
  if (act === 'share-invite') {
    const st = groupState.get(v.gid);
    if (!st || !st.group) return;
    const link = inviteLink(v.gid, st.group.code);
    const text = `Join my "${st.group.name}" group on Watch Tracker so we can see each other's lists. Open this link: ${link}\n\nOr open the app → Friends → Join a group, and paste this code: ${inviteText(v.gid, st.group.code)}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Watch Tracker invite', text });
      else { await navigator.clipboard.writeText(text); fmessage = 'Invite copied. Paste it in a message to the people you choose.'; renderFriends(); }
    } catch (e) { /* closed the share sheet */ }
    return;
  }
  if (act === 'new-code') {
    const ok = await ask('Make a new code?', 'Old invite codes and links will stop working. People already in the group stay in.', [
      { label: 'Cancel', value: false }, { label: 'Make new code', value: true, style: 'primary' }]);
    if (ok) return run(() => newInviteCode(v.gid), 'New code made. Old codes no longer work.');
    return;
  }
  if (act === 'remove') {
    const name = personName(v.gid, el.dataset.uid);
    const ok = await ask(`Remove ${name}?`, `${name} will no longer see this group. Make a new code too if they still have the old one.`, [
      { label: 'Cancel', value: false }, { label: 'Remove', value: true, style: 'danger' }]);
    if (ok) return run(() => removeMember(v.gid, el.dataset.uid), `${name} was removed.`);
    return;
  }
  if (act === 'leave') {
    const ok = await ask('Leave this group?', 'Your list will no longer be shared with them, and you won\'t see theirs.', [
      { label: 'Cancel', value: false }, { label: 'Leave', value: true, style: 'danger' }]);
    if (ok) return run(async () => { await leaveGroup(v.gid); fview = { screen: 'home' }; }, 'You left the group.');
    return;
  }
  if (act === 'delete-group') {
    const ok = await ask('Delete the group for everyone?', 'All shared lists and comments in this group will be deleted. Everyone\'s own lists on their phones stay safe. This can\'t be undone.', [
      { label: 'Cancel', value: false }, { label: 'Delete group', value: true, style: 'danger' }]);
    if (ok) return run(async () => { await deleteGroup(v.gid); fview = { screen: 'home' }; }, 'Group deleted.');
    return;
  }
  if (act === 'forget') { forgetGroup(el.dataset.gid); setFView({ screen: 'home' }); return; }
  if (act === 'send-comment') {
    const input = $('#f-comment');
    const text = input.value.trim();
    if (!text) return;
    const t = groupState.get(v.gid)?.lists.get(v.uid)?.titles.find(x => x.id === v.titleId);
    if (!t) return;
    if (!myName()) { fmessage = 'Set your name on the Friends screen first.'; renderFriends(); return; }
    input.value = '';
    return run(() => addComment(v.gid, v.uid, t, text));
  }
  if (act === 'del-comment') {
    const ok = await ask('Delete this comment?', '', [{ label: 'Cancel', value: false }, { label: 'Delete', value: true, style: 'danger' }]);
    if (ok) return run(() => deleteComment(v.gid, el.dataset.cid));
    return;
  }
  if (act === 'add-to-mine') {
    const t = groupState.get(v.gid)?.lists.get(v.uid)?.titles.find(x => x.id === v.titleId);
    if (!t) return;
    titles.push(normalizeTitle({
      name: t.name, type: t.type, status: 'plan', tags: t.tags, genres: t.genres, cover: t.cover,
      total: t.total, ongoing: t.ongoing, source: t.source, seasonCount: t.seasonCount, volumes: t.volumes,
    }));
    persist();
    render();
    fmessage = `Added “${t.name}” to your Plan to start.`;
    renderFriends();
  }
}

// ---------- Wiring ----------

function openFriends(screen) {
  fview = screen || { screen: 'home' };
  fmessage = '';
  $('#dlg-friends').showModal();
  renderFriends();
  startSharing().then(renderFriends);
}

$('#btn-friends').addEventListener('click', () => openFriends());
$('#btn-friends-back').addEventListener('click', () => {
  const v = fview;
  setFView(v.screen === 'title' ? { screen: 'person', gid: v.gid, uid: v.uid }
    : v.screen === 'person' || v.screen === 'popular' ? { screen: 'group', gid: v.gid } : { screen: 'home' });
});

$('#friends-body').addEventListener('click', (e) => {
  const act = e.target.closest('[data-fact]');
  if (act) { friendsAction(act.dataset.fact, act); return; }
  const pop = e.target.closest('[data-fpopular]');
  if (pop) { setFView({ screen: 'popular', gid: pop.dataset.fpopular }); return; }
  const g = e.target.closest('[data-fgroup]');
  if (g) { setFView({ screen: 'group', gid: g.dataset.fgroup }); return; }
  const p = e.target.closest('[data-fperson]');
  if (p) { setFView({ screen: 'person', gid: fview.gid, uid: p.dataset.fperson }); return; }
  const t = e.target.closest('[data-ftitle]');
  if (t) { setFView({ screen: 'title', gid: fview.gid, uid: fview.uid, titleId: t.dataset.ftitle }); return; }
  const th = e.target.closest('[data-fthread]');
  if (th) {
    const [uid, titleId] = th.dataset.fthread.split('|');
    setFView({ screen: 'title', gid: fview.gid, uid, titleId });
  }
});

$('#friends-body').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const map = { 'f-comment': 'send-comment', 'f-invite': 'join', 'f-groupname': 'create', 'f-myname': 'save-name' };
  const act = map[e.target.id];
  if (act) {
    e.preventDefault();
    const btn = $(`#friends-body [data-fact="${act}"]`);
    if (btn) friendsAction(act, btn);
  }
});

// Opening an invite link: show the Join box with the code filled in.
function checkInviteLink() {
  if (!location.hash.startsWith('#join=')) return;
  pendingInvite = decodeURIComponent(location.hash.slice(6));
  history.replaceState(null, '', location.pathname + location.search);
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  setTimeout(() => openFriends(), 300);
}
window.addEventListener('hashchange', checkInviteLink);
checkInviteLink();

renderFriendsBadge();
// Connect in the background if I'm in a group, so new comments show up.
setTimeout(() => startSharing().then(renderFriendsBadge), 1500);
