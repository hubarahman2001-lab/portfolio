/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// Sharing with private groups: invite codes, everyone's lists, and comments.
// Stored in the owner's free Firebase project. No accounts: each phone gets a
// hidden ID (Firebase "anonymous" sign-in). Firebase is only downloaded when
// sharing is used. The list itself still lives on the phone, as before.

const FB_URL = 'https://www.gstatic.com/firebasejs/10.14.1/';
const SHARE_STORE = STORE_KEY + '.share';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I to avoid mix-ups

let fb = null;            // Firebase tools once connected
let fbLoading = null;
let me = null;            // this phone's hidden id
let shareSettings = loadShareSettings();
const groupState = new Map(); // group id -> { group, members, lists, comments, error, unsub }
const shareListeners = new Set();

function shareConfigured() {
  return Boolean(window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.projectId);
}

function loadShareSettings() {
  try {
    const d = JSON.parse(localStorage.getItem(SHARE_STORE) || '{}');
    return {
      name: typeof d.name === 'string' ? d.name : '',
      groups: Array.isArray(d.groups) ? d.groups.filter(g => g && g.id) : [],
      seen: d.seen && typeof d.seen === 'object' ? d.seen : {},
    };
  } catch (e) {
    return { name: '', groups: [], seen: {} };
  }
}

function saveShareSettings() {
  try { localStorage.setItem(SHARE_STORE, JSON.stringify(shareSettings)); } catch (e) {}
}

function onShareChange(fn) { shareListeners.add(fn); }
function shareChanged() { shareListeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

function friendlyShareError(err) {
  const code = (err && err.code) || '';
  if (code.includes('permission-denied')) return new Error('Not allowed. The invite code may be old or wrong, or you were removed from the group.');
  if (code.includes('operation-not-allowed') || code.includes('admin-restricted')) return new Error('Sharing setup isn\'t finished: Anonymous sign-in is not turned on in Firebase (setup step 2).');
  if (code.includes('api-key') || code.includes('invalid-api-key')) return new Error('The Firebase settings code in the app looks wrong. Check the firebaseConfig block from setup step 5.');
  if (code.includes('unavailable') || code.includes('network')) return new Error('Couldn\'t connect. Check your internet and try again.');
  if (err instanceof Error && !code) return err;
  return new Error('Something went wrong with sharing' + (code ? ` (${code})` : '') + '. Try again.');
}

// Downloads Firebase and gets this phone's hidden id. Safe to call many times.
function connectShare() {
  if (fb) return Promise.resolve(fb);
  if (!shareConfigured()) return Promise.reject(new Error('Sharing is not set up yet.'));
  if (!fbLoading) {
    fbLoading = (async () => {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(FB_URL + 'firebase-app.js'),
        import(FB_URL + 'firebase-auth.js'),
        import(FB_URL + 'firebase-firestore.js'),
      ]);
      const app = appMod.initializeApp(window.FIREBASE_CONFIG);
      const auth = authMod.getAuth(app);
      const user = await new Promise(resolve => {
        const stop = authMod.onAuthStateChanged(auth, u => { stop(); resolve(u); });
      });
      me = (user || (await authMod.signInAnonymously(auth)).user).uid;
      fb = { db: fsMod.getFirestore(app), ...fsMod };
      return fb;
    })().catch(err => { fbLoading = null; throw friendlyShareError(err); });
  }
  return fbLoading;
}

async function shareTry(fn) {
  try { return await fn(); } catch (err) { throw friendlyShareError(err); }
}

function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map(b => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

function inviteText(gid, code) {
  return `${gid}.${code}`;
}

function inviteLink(gid, code) {
  return `${location.origin}${location.pathname}#join=${encodeURIComponent(inviteText(gid, code))}`;
}

// Accepts the invite text or the whole link.
function parseInvite(text) {
  const raw = decodeURIComponent(String(text || '').trim()).replace(/^.*#join=/, '');
  const m = raw.match(/([A-Za-z0-9]{10,40})\.([A-Z2-9]{8})/);
  return m ? { gid: m[1], code: m[2] } : null;
}

function myName() {
  return shareSettings.name.trim().slice(0, 40);
}

// What friends see of each title.
function shareableTitle(t) {
  return {
    id: t.id, name: t.name, type: t.type, status: t.status, progress: t.progress, total: t.total,
    season: t.season, seasonCount: t.seasonCount, volumes: t.volumes, ongoing: t.ongoing,
    rating: t.rating, notes: t.notes, dropReason: t.dropReason, cover: t.cover,
    genres: t.genres, tags: t.tags, source: t.source, updatedAt: t.updatedAt,
  };
}

// ---------- Groups ----------

async function createGroup(name) {
  const { db, doc, collection, setDoc, serverTimestamp } = await connectShare();
  return shareTry(async () => {
    const ref = doc(collection(db, 'groups'));
    const code = makeCode();
    await setDoc(ref, { name, owner: me, code, createdAt: serverTimestamp() });
    await setDoc(doc(db, 'groups', ref.id, 'members', me), { name: myName(), code, joinedAt: serverTimestamp() });
    shareSettings.groups.push({ id: ref.id, name, owner: true });
    saveShareSettings();
    watchGroup(ref.id);
    await uploadMyList([ref.id]);
    return ref.id;
  });
}

async function joinGroup(invite) {
  const parsed = parseInvite(invite);
  if (!parsed) throw new Error('That doesn\'t look like an invite code. Ask for the code or link again.');
  const { db, doc, setDoc, getDoc, serverTimestamp } = await connectShare();
  return shareTry(async () => {
    const { gid, code } = parsed;
    if (shareSettings.groups.some(g => g.id === gid)) return gid;
    await setDoc(doc(db, 'groups', gid, 'members', me), { name: myName(), code, joinedAt: serverTimestamp() });
    const g = await getDoc(doc(db, 'groups', gid));
    const data = g.data() || {};
    shareSettings.groups.push({ id: gid, name: data.name || 'Group', owner: data.owner === me });
    saveShareSettings();
    watchGroup(gid);
    await uploadMyList([gid]);
    return gid;
  });
}

async function leaveGroup(gid) {
  const { db, doc, deleteDoc } = await connectShare();
  await shareTry(async () => {
    await deleteDoc(doc(db, 'groups', gid, 'lists', me));
    await deleteDoc(doc(db, 'groups', gid, 'members', me));
  });
  forgetGroup(gid);
}

// Owner only: removes every list, comment and member, then the group.
async function deleteGroup(gid) {
  const { db, doc, collection, getDocs, deleteDoc } = await connectShare();
  await shareTry(async () => {
    for (const part of ['comments', 'lists', 'members']) {
      const snap = await getDocs(collection(db, 'groups', gid, part));
      // Remove my own membership last, so I keep permission until the end.
      const docs = snap.docs.filter(d => !(part === 'members' && d.id === me));
      for (const d of docs) await deleteDoc(d.ref);
    }
    await deleteDoc(doc(db, 'groups', gid, 'members', me));
    await deleteDoc(doc(db, 'groups', gid));
  });
  forgetGroup(gid);
}

// Owner only: old invite codes and links stop working. People already in stay in.
async function newInviteCode(gid) {
  const { db, doc, updateDoc } = await connectShare();
  await shareTry(() => updateDoc(doc(db, 'groups', gid), { code: makeCode() }));
}

// Owner only.
async function removeMember(gid, uid) {
  const { db, doc, deleteDoc } = await connectShare();
  await shareTry(async () => {
    await deleteDoc(doc(db, 'groups', gid, 'lists', uid));
    await deleteDoc(doc(db, 'groups', gid, 'members', uid));
  });
}

async function renameMe(name) {
  shareSettings.name = name.trim().slice(0, 40);
  saveShareSettings();
  if (!shareSettings.groups.length || !shareConfigured()) return;
  const { db, doc, updateDoc } = await connectShare();
  await shareTry(async () => {
    for (const g of shareSettings.groups) await updateDoc(doc(db, 'groups', g.id, 'members', me), { name: myName() });
  });
  await uploadMyList();
}

function forgetGroup(gid) {
  const st = groupState.get(gid);
  if (st) st.unsub.forEach(u => u());
  groupState.delete(gid);
  shareSettings.groups = shareSettings.groups.filter(g => g.id !== gid);
  delete shareSettings.seen[gid];
  saveShareSettings();
  shareChanged();
}

// ---------- My list ----------

async function uploadMyList(gids) {
  const ids = gids || shareSettings.groups.map(g => g.id);
  if (!ids.length) return;
  const { db, doc, setDoc, serverTimestamp } = await connectShare();
  const data = { name: myName(), titles: titles.map(shareableTitle), updatedAt: serverTimestamp() };
  for (const gid of ids) {
    try { await setDoc(doc(db, 'groups', gid, 'lists', me), data); }
    catch (err) { console.warn('Could not share list with group', gid, err); }
  }
}

// Called whenever the list changes; sends it to the groups a few seconds later.
let uploadTimer = null;
function scheduleShareUpload() {
  if (!shareConfigured() || !shareSettings.groups.length) return;
  clearTimeout(uploadTimer);
  uploadTimer = setTimeout(() => { uploadMyList().catch(err => console.warn(err)); }, 4000);
}

// ---------- Live updates ----------

function watchGroup(gid) {
  if (!fb || groupState.has(gid)) return;
  const { db, doc, collection, onSnapshot, query, orderBy, limit } = fb;
  const st = { group: null, members: new Map(), lists: new Map(), comments: [], error: '', unsub: [] };
  groupState.set(gid, st);
  const fail = (err) => {
    const e = friendlyShareError(err);
    st.error = (err && String(err.code).includes('permission-denied'))
      ? 'You are no longer in this group. You can remove it from your list.'
      : e.message;
    shareChanged();
  };
  st.unsub.push(onSnapshot(doc(db, 'groups', gid), s => {
    st.group = s.data() || null;
    const saved = shareSettings.groups.find(g => g.id === gid);
    if (saved && st.group && (saved.name !== st.group.name || saved.owner !== (st.group.owner === me))) {
      saved.name = st.group.name; saved.owner = st.group.owner === me; saveShareSettings();
    }
    shareChanged();
  }, fail));
  st.unsub.push(onSnapshot(collection(db, 'groups', gid, 'members'), s => {
    st.members = new Map(s.docs.map(d => [d.id, d.data()]));
    shareChanged();
  }, fail));
  st.unsub.push(onSnapshot(collection(db, 'groups', gid, 'lists'), s => {
    st.lists = new Map(s.docs.map(d => {
      const data = d.data();
      return [d.id, { ...data, titles: (data.titles || []).map(normalizeTitle).filter(Boolean) }];
    }));
    shareChanged();
  }, fail));
  st.unsub.push(onSnapshot(query(collection(db, 'groups', gid, 'comments'), orderBy('createdAt', 'asc'), limit(1000)), s => {
    st.comments = s.docs.map(d => ({ id: d.id, ...d.data(), time: commentTime(d.data()) }));
    shareChanged();
  }, fail));
}

function commentTime(c) {
  return c.createdAt && c.createdAt.toMillis ? c.createdAt.toMillis() : Date.now();
}

async function startSharing() {
  if (!shareConfigured() || !shareSettings.groups.length) return;
  try {
    await connectShare();
    shareSettings.groups.forEach(g => watchGroup(g.id));
    uploadMyList().catch(() => {});
  } catch (err) {
    console.warn('Sharing not available right now:', err.message);
  }
}

// ---------- Comments ----------

async function addComment(gid, listOwner, title, text) {
  const { db, collection, addDoc, serverTimestamp } = await connectShare();
  await shareTry(() => addDoc(collection(db, 'groups', gid, 'comments'), {
    listOwner, titleId: title.id, titleName: title.name, text: text.trim().slice(0, 500),
    author: me, authorName: myName() || 'Someone', createdAt: serverTimestamp(),
  }));
}

async function deleteComment(gid, cid) {
  const { db, doc, deleteDoc } = await connectShare();
  await shareTry(() => deleteDoc(doc(db, 'groups', gid, 'comments', cid)));
}

function threadComments(gid, listOwner, titleId) {
  const st = groupState.get(gid);
  return st ? st.comments.filter(c => c.listOwner === listOwner && c.titleId === titleId) : [];
}

// New comments for me: on my titles, or in threads I wrote in, by someone else.
function unreadComments(gid) {
  const st = groupState.get(gid);
  if (!st) return [];
  const seen = shareSettings.seen[gid] || 0;
  const myThreads = new Set(st.comments.filter(c => c.author === me).map(c => c.listOwner + '|' + c.titleId));
  return st.comments.filter(c => c.author !== me && c.time > seen &&
    (c.listOwner === me || myThreads.has(c.listOwner + '|' + c.titleId)));
}

function totalUnread() {
  return shareSettings.groups.reduce((n, g) => n + unreadComments(g.id).length, 0);
}

function markGroupSeen(gid) {
  const st = groupState.get(gid);
  const latest = st && st.comments.length ? Math.max(...st.comments.map(c => c.time)) : Date.now();
  if ((shareSettings.seen[gid] || 0) < latest) {
    shareSettings.seen[gid] = latest;
    saveShareSettings();
    shareChanged();
  }
}
