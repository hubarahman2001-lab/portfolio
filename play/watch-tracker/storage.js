/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// Data layer: the list of titles, saving to this device, and backup files.
// Everything stays in the browser's localStorage. Nothing is sent anywhere.

const STORE_KEY = 'watchTracker.v1';
const BACKUP_APP = 'watch-tracker';
const BACKUP_VERSION = 1;

const TYPES = [
  { id: 'manga',   label: 'Manga',   unit: 'chapter' },
  { id: 'manhwa',  label: 'Manhwa',  unit: 'chapter' },
  { id: 'webtoon', label: 'Webtoon', unit: 'chapter' },
  { id: 'anime',   label: 'Anime',   unit: 'episode', seasons: true },
  { id: 'tv',      label: 'TV show', unit: 'episode', seasons: true },
  { id: 'movie',   label: 'Movie',   unit: 'movie' },
];

const STATUSES = [
  { id: 'active',    label: 'Watching / Reading' },
  { id: 'plan',      label: 'Plan to start' },
  { id: 'hold',      label: 'On hold' },
  { id: 'completed', label: 'Completed' },
  { id: 'dropped',   label: 'Dropped' },
];

function typeInfo(id) {
  return TYPES.find(t => t.id === id) || TYPES[0];
}

function statusInfo(id) {
  return STATUSES.find(s => s.id === id) || STATUSES[0];
}

// "Watching" or "Reading", depending on the type.
function activeWord(typeId) {
  return typeInfo(typeId).unit === 'chapter' ? 'Reading' : 'Watching';
}

function statusLabel(statusId, typeId) {
  if (statusId === 'active' && typeId) return activeWord(typeId);
  return statusInfo(statusId).label;
}

function todayStr() {
  return new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function toNumberOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function posInt(v) {
  const n = toNumberOrNull(v);
  return n !== null && n > 0 ? Math.floor(n) : null;
}

function cleanDate(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
}

function cleanTags(v) {
  let list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const tag = String(raw).trim().replace(/\s+/g, ' ');
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

// Turns anything that looks like a title into a clean, complete title.
// Missing fields get safe defaults, so older or partial backups still load.
function normalizeTitle(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name ?? raw.title ?? '').trim();
  if (!name) return null;

  const type = TYPES.some(t => t.id === raw.type) ? raw.type : 'anime';
  const status = STATUSES.some(s => s.id === raw.status) ? raw.status : 'plan';
  const progress = Math.max(0, Math.floor(toNumberOrNull(raw.progress) ?? 0));
  const total = toNumberOrNull(raw.total);
  const season = toNumberOrNull(raw.season);
  let rating = toNumberOrNull(raw.rating);
  if (rating !== null) rating = Math.min(10, Math.max(0, rating));
  const cover = typeof raw.cover === 'string' && /^https?:\/\//i.test(raw.cover.trim()) ? raw.cover.trim() : '';
  const now = Date.now();

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    name,
    type,
    status,
    tags: cleanTags(raw.tags),
    genres: cleanTags(raw.genres),
    cover,
    total: total !== null && total > 0 ? Math.floor(total) : null,
    ongoing: Boolean(raw.ongoing),
    season: season !== null && season > 0 ? Math.floor(season) : null,
    seasonCount: posInt(raw.seasonCount),
    seasonEps: Array.isArray(raw.seasonEps) ? raw.seasonEps.map(posInt).filter(Boolean).slice(0, 100) : [],
    volumes: posInt(raw.volumes),
    progress,
    dropReason: typeof raw.dropReason === 'string' ? raw.dropReason : '',
    rating,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    synopsis: typeof raw.synopsis === 'string' ? raw.synopsis.slice(0, 4000) : '',
    startDate: cleanDate(raw.startDate),
    finishDate: cleanDate(raw.finishDate),
    source: cleanSource(raw.source),
    createdAt: toNumberOrNull(raw.createdAt) ?? now,
    updatedAt: toNumberOrNull(raw.updatedAt) ?? now,
  };
}

// Where a title was looked up (AniList, TVmaze or TMDB), so suggestions can
// be found later. Titles typed by hand have no source.
function cleanSource(s) {
  if (!s || typeof s !== 'object') return null;
  if (!['anilist', 'tvmaze', 'tmdb'].includes(s.site) || !s.id) return null;
  const out = { site: s.site, id: String(s.id) };
  if (s.kind === 'tv' || s.kind === 'movie') out.kind = s.kind;
  if (typeof s.url === 'string' && /^https:\/\//.test(s.url)) out.url = s.url;
  if (typeof s.imdb === 'string' && /^tt\d+$/.test(s.imdb)) out.imdb = s.imdb;
  return out;
}

function loadTitles() {
  try {
    const text = localStorage.getItem(STORE_KEY);
    if (!text) return [];
    const data = JSON.parse(text);
    const list = Array.isArray(data) ? data : data.titles;
    return (list || []).map(normalizeTitle).filter(Boolean);
  } catch (err) {
    console.error('Could not read saved list', err);
    return [];
  }
}

function saveTitles(titles) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ version: BACKUP_VERSION, titles }));
    return true;
  } catch (err) {
    console.error('Could not save', err);
    return false;
  }
}

// ---------- Backup files ----------

function makeBackup(titles) {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    titles,
  };
}

function downloadBackup(titles) {
  const json = JSON.stringify(makeBackup(titles), null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `watch-tracker-backup-${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  try { localStorage.setItem(STORE_KEY + '.lastExport', todayStr()); } catch (e) {}
}

function lastExportDate() {
  try { return localStorage.getItem(STORE_KEY + '.lastExport') || ''; } catch (e) { return ''; }
}

// Reads a backup file's text. Accepts this app's backup format at any version,
// or a plain list of titles. Throws a friendly error if it is not usable.
function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error('This file is not a backup file (it is not valid JSON).');
  }
  const list = Array.isArray(data) ? data : data && Array.isArray(data.titles) ? data.titles : null;
  if (!list) throw new Error('No titles were found in this file.');
  const titles = list.map(normalizeTitle).filter(Boolean);
  if (list.length && !titles.length) throw new Error('No readable titles were found in this file.');
  return titles;
}

// Adds backup titles to the current list. When the same title is in both,
// the one that was changed most recently wins.
function mergeTitles(current, incoming) {
  const byId = new Map(current.map(t => [t.id, t]));
  for (const t of incoming) {
    const existing = byId.get(t.id);
    if (!existing || t.updatedAt > existing.updatedAt) byId.set(t.id, t);
  }
  return [...byId.values()];
}
