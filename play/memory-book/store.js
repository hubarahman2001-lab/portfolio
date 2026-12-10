/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// store.js — where everything is saved, on this device only.
// Book details (titles, captions, page order) live in localStorage.
// Photos live in IndexedDB, resized so storage does not fill up.
// Nothing here ever talks to the internet.
'use strict';

const Store = (() => {
  const DB_NAME = 'memory-book';
  const DB_VERSION = 1;
  const PHOTOS = 'photos';
  const THEMES = ['plain', 'scrapbook', 'polaroid'];
  const BOOKS_KEY = 'memorybook.books.v1';

  const FULL_MAX = 1600;   // longest side of a stored photo, in pixels
  const FULL_QUALITY = 0.82;
  const THUMB_MAX = 480;   // small copy used on the bookshelf and editor
  const THUMB_QUALITY = 0.75;

  let busy = 0; // photos being added right now (clean-up waits for these)

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  // ---------- Books (localStorage) ----------

  function loadBooks() {
    try {
      const raw = localStorage.getItem(BOOKS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveBooks(books) {
    try {
      localStorage.setItem(BOOKS_KEY, JSON.stringify(books));
      return true;
    } catch (e) {
      alert('Could not save. The browser storage may be full.');
      return false;
    }
  }

  function getBooks() {
    return loadBooks().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  function getBook(id) {
    return loadBooks().find(b => b.id === id) || null;
  }

  function saveBook(book) {
    const books = loadBooks();
    book.updatedAt = Date.now();
    const i = books.findIndex(b => b.id === book.id);
    if (i === -1) books.push(book); else books[i] = book;
    return saveBooks(books);
  }

  function newBook(fields) {
    return Object.assign({
      id: uid(),
      version: 1,
      title: '',
      subtitle: '',
      color: '#8c3b3b',
      theme: 'plain',
      coverPhotoId: null,
      pages: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    }, fields);
  }

  function newPage(photoIds, layout) {
    const n = layout || Math.max(1, Math.min(4, photoIds.length));
    const photos = photoIds.slice(0, n);
    while (photos.length < n) photos.push(null);
    return { id: uid(), layout: n, photos, caption: '', date: '' };
  }

  async function deleteBook(id) {
    saveBooks(loadBooks().filter(b => b.id !== id));
    await cleanUp();
  }

  // ---------- Photos (IndexedDB) ----------

  let dbPromise = null;
  function openDB() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(PHOTOS)) {
            db.createObjectStore(PHOTOS, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { dbPromise = null; reject(req.error); };
      });
    }
    return dbPromise;
  }

  // Runs one request in its own transaction and waits until it is saved.
  async function run(mode, makeRequest) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const t = db.transaction(PHOTOS, mode);
      const reqs = [].concat(makeRequest(t.objectStore(PHOTOS)));
      t.oncomplete = () => resolve(reqs.length === 1 ? reqs[0].result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Saving was cancelled'));
    });
  }

  // Photos are stored as raw bytes (not Blobs) because older iPhone Safari
  // versions had trouble reading Blobs back out of IndexedDB.
  function getPhoto(id) {
    return run('readonly', s => s.get(id));
  }

  function decode(file) {
    const viaImg = () => new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this photo')); };
      img.src = url;
    });
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(viaImg);
    }
    return viaImg();
  }

  function shrink(source, max, quality) {
    const w = source.naturalWidth || source.width;
    const h = source.naturalHeight || source.height;
    const scale = Math.min(1, max / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        canvas.width = canvas.height = 0; // frees memory on iPhone
        if (!blob) return reject(new Error('Could not resize this photo'));
        blob.arrayBuffer().then(buf => resolve({ buf, w: Math.round(w * scale), h: Math.round(h * scale) }), reject);
      }, 'image/jpeg', quality);
    });
  }

  // Takes picked files, resizes them, saves them. Returns the new photo ids.
  async function addPhotoFiles(files, onProgress) {
    busy++;
    const ids = [];
    let failed = 0;
    try {
      if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(() => {});
      }
      for (let i = 0; i < files.length; i++) {
        if (onProgress) onProgress(i + 1, files.length);
        try {
          const src = await decode(files[i]);
          const full = await shrink(src, FULL_MAX, FULL_QUALITY);
          const thumb = await shrink(src, THUMB_MAX, THUMB_QUALITY);
          if (src.close) src.close();
          const id = uid();
          await run('readwrite', s => s.put({
            id, type: 'image/jpeg', w: full.w, h: full.h,
            full: full.buf, thumb: thumb.buf, addedAt: Date.now()
          }));
          ids.push(id);
        } catch (e) {
          console.warn(e);
          failed++;
        }
      }
    } finally {
      busy--;
    }
    return { ids, failed };
  }

  // Deletes stored photos that no book uses any more.
  async function cleanUp() {
    if (busy > 0) return;
    const used = new Set();
    for (const b of loadBooks()) {
      if (b.coverPhotoId) used.add(b.coverPhotoId);
      for (const p of b.pages || []) {
        for (const id of p.photos || []) if (id) used.add(id);
        if (p.voiceId) used.add(p.voiceId);
      }
    }
    try {
      const keys = await run('readonly', s => s.getAllKeys());
      const unused = (keys || []).filter(k => !used.has(k));
      if (unused.length && busy === 0) {
        await run('readwrite', s => unused.map(k => s.delete(k)));
      }
    } catch (e) {
      console.warn('Clean-up skipped', e);
    }
  }

  // ---------- Backup files ----------
  // A backup is one file holding one book and all of its photos.
  // format 1: { app, format, exportedAt, book, photos:[{id,type,w,h,addedAt,full,thumb}] } with photos as base64 text.
  // Pages may also have an optional "dateEnd" (YYYY-MM-DD) when a page covers several days,
  // and an optional "voiceId" pointing to an entry in an optional "voices":[{id,type,seconds,data}] list,
  // and an optional "videoIds" list naming which of its items are videos. A video item in "photos" has
  // its still frame in full/thumb plus optional "video" (base64), "videoType", "seconds" and "overlay" (a PNG
  // sticker layer drawn on top while it plays).
  // Books may have an optional "theme" ("plain", "scrapbook" or "polaroid").
  // New fields may be added, but existing ones never change meaning, so old backups always open.

  function toB64(buf) {
    const bytes = new Uint8Array(buf);
    let out = '';
    for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(out);
  }

  function fromB64(text) {
    const bin = atob(text);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function bookPhotoIds(book) {
    const ids = new Set();
    if (book.coverPhotoId) ids.add(book.coverPhotoId);
    for (const p of book.pages || []) for (const id of p.photos || []) if (id) ids.add(id);
    return [...ids];
  }

  // Builds the backup file for one book. Returns a Blob, or null if the book is gone.
  async function exportBook(id) {
    const book = getBook(id);
    if (!book) return null;
    const parts = ['{"app":"memory-book","format":1,"exportedAt":' + Date.now() + ',"book":' + JSON.stringify(book) + ',"photos":['];
    let first = true;
    for (const pid of bookPhotoIds(book)) {
      const rec = await getPhoto(pid);
      if (!rec) continue;
      const entry = {
        id: rec.id, type: rec.type || 'image/jpeg', w: rec.w, h: rec.h, addedAt: rec.addedAt,
        full: toB64(rec.full), thumb: rec.thumb ? toB64(rec.thumb) : null
      };
      // A video: "full"/"thumb" hold its still frame, "video" holds the clip itself.
      if (rec.video) Object.assign(entry, { video: toB64(rec.video), videoType: rec.videoType || 'video/mp4', seconds: rec.seconds || 0 });
      if (rec.overlay) entry.overlay = toB64(rec.overlay); // Snapchat stickers and text, drawn over the video
      parts.push((first ? '' : ',') + JSON.stringify(entry));
      first = false;
    }
    parts.push('],"voices":[');
    first = true;
    for (const vid of new Set((book.pages || []).map(p => p.voiceId).filter(Boolean))) {
      const rec = await getPhoto(vid);
      if (!rec || !rec.audio) continue;
      parts.push((first ? '' : ',') + JSON.stringify({ id: rec.id, type: rec.type, seconds: rec.seconds || 0, data: toB64(rec.audio) }));
      first = false;
    }
    parts.push(']}');
    return new Blob(parts, { type: 'application/json' });
  }

  // ---------- Voice notes (kept in the same on-device store as photos) ----------

  async function saveVoice(blob, seconds) {
    const id = uid();
    const audio = await blob.arrayBuffer();
    await run('readwrite', s => s.put({ id, kind: 'voice', type: blob.type || 'audio/webm', audio, seconds, addedAt: Date.now() }));
    return id;
  }

  async function voiceURL(id) {
    const rec = await getPhoto(id);
    if (!rec || !rec.audio) return '';
    return URL.createObjectURL(new Blob([rec.audio], { type: rec.type }));
  }

  // ---------- Videos (a still frame shown on the page, plus the clip itself) ----------

  async function videoURL(id) {
    const rec = await getPhoto(id);
    if (!rec || !rec.video) return '';
    return URL.createObjectURL(new Blob([rec.video], { type: rec.videoType || 'video/mp4' }));
  }

  // The see-through sticker layer of a Snapchat video, or '' if it has none.
  async function overlayURL(id) {
    const rec = await getPhoto(id);
    if (!rec || !rec.overlay) return '';
    return URL.createObjectURL(new Blob([rec.overlay], { type: 'image/png' }));
  }

  // Reads a backup file and adds its book to the bookshelf. Never replaces an existing book:
  // if the same book is already here, the backup comes in as a second copy.
  // `text` is the file's text, or the already-read backup data.
  // options.loadVideo(entry) can supply a video's bytes when the data only names where to find them.
  async function importBackup(text, options) {
    const loadVideo = options && options.loadVideo;
    let data = text;
    if (typeof text === 'string') {
      try { data = JSON.parse(text); } catch (e) { throw new Error('This file is not a Memory Book backup.'); }
    }
    if (!data || data.app !== 'memory-book' || !data.book || !Array.isArray(data.photos)) {
      throw new Error('This file is not a Memory Book backup.');
    }
    if (data.format > 1) throw new Error('This backup was made by a newer version of Memory Book.');
    busy++;
    try {
      const map = new Map();
      const videoIdsIn = new Set();
      for (const p of data.photos) {
        if (!p || !p.id || !p.full) continue;
        const id = uid();
        const rec = {
          id, type: p.type || 'image/jpeg', w: p.w, h: p.h,
          full: fromB64(p.full), thumb: p.thumb ? fromB64(p.thumb) : fromB64(p.full), addedAt: p.addedAt || Date.now()
        };
        if (p.video || p.videoSrc) {
          let bytes = null;
          try { bytes = p.video ? fromB64(p.video) : (loadVideo ? await loadVideo(p) : null); } catch (e) { bytes = null; }
          if (bytes) Object.assign(rec, { kind: 'video', video: bytes, videoType: /^video\//.test(p.videoType || '') ? p.videoType : 'video/mp4', seconds: Number(p.seconds) || 0 });
          if (bytes && p.overlay) { try { rec.overlay = fromB64(p.overlay); } catch (e) { /* skip a broken sticker layer */ } }
          p.video = null; // free memory as we go
        }
        await run('readwrite', s => s.put(rec));
        map.set(p.id, id);
        if (rec.video) videoIdsIn.add(id);
      }
      const voices = new Map();
      for (const v of Array.isArray(data.voices) ? data.voices : []) {
        if (!v || !v.id || !v.data || !/^audio\//.test(v.type || '')) continue;
        const id = uid();
        await run('readwrite', s => s.put({ id, kind: 'voice', type: v.type, audio: fromB64(v.data), seconds: Number(v.seconds) || 0, addedAt: Date.now() }));
        voices.set(v.id, id);
      }
      const src = data.book;
      const copy = !!getBook(src.id);
      const book = newBook({
        id: copy ? uid() : (src.id || uid()),
        title: String(src.title || 'Untitled book') + (copy ? ' (copy)' : ''),
        subtitle: String(src.subtitle || ''),
        color: /^#[0-9a-fA-F]{6}$/.test(src.color) ? src.color : '#8c3b3b',
        coverPhotoId: map.get(src.coverPhotoId) || null,
        theme: THEMES.includes(src.theme) ? src.theme : 'plain',
        createdAt: copy ? Date.now() : (src.createdAt || Date.now()),
        pages: (Array.isArray(src.pages) ? src.pages : []).map(p => {
          const page = {
            id: uid(),
            layout: Math.max(1, Math.min(4, p.layout || 1)),
            photos: (p.photos || []).map(x => map.get(x) || null),
            caption: String(p.caption || ''),
            date: String(p.date || '')
          };
          // Optional (added later): a page that covers several days, e.g. 28 June – 2 July.
          if (/^\d{4}-\d{2}-\d{2}$/.test(p.dateEnd || '') && p.dateEnd > page.date) page.dateEnd = p.dateEnd;
          if (p.voiceId && voices.has(p.voiceId)) page.voiceId = voices.get(p.voiceId);
          const vids = page.photos.filter(x => x && videoIdsIn.has(x));
          if (vids.length) page.videoIds = vids; // which items on this page are videos
          return page;
        })
      });
      if (!saveBook(book)) throw new Error('Could not save the book. Storage may be full.');
      return book;
    } finally {
      busy--;
    }
  }

  // When the newest backup of each book was made (kept on this device).
  const BACKED_KEY = 'memorybook.backedup.v1';
  function backedUp() {
    try { return JSON.parse(localStorage.getItem(BACKED_KEY)) || {}; } catch (e) { return {}; }
  }
  function markBackedUp(id) {
    const m = backedUp(); m[id] = Date.now();
    try { localStorage.setItem(BACKED_KEY, JSON.stringify(m)); } catch (e) {}
  }
  // True when a book has changed since its last backup (or never had one).
  function needsBackup(book) {
    const at = backedUp()[book.id];
    return !at || (book.updatedAt || 0) > at;
  }

  // ---------- Showing photos ----------

  const urlCache = new Map();

  // size is 'thumb' (small) or 'full'
  function photoURL(id, size) {
    const key = id + ':' + size;
    if (!urlCache.has(key)) {
      urlCache.set(key, getPhoto(id).then(rec => {
        if (!rec) return '';
        const buf = rec[size] || rec.full;
        return URL.createObjectURL(new Blob([buf], { type: rec.type || 'image/jpeg' }));
      }).catch(() => ''));
    }
    return urlCache.get(key);
  }

  // Frees memory used by photos on the previous screen.
  function releaseURLs() {
    for (const p of urlCache.values()) p.then(u => { if (u) URL.revokeObjectURL(u); });
    urlCache.clear();
  }

  return {
    uid, getBooks, getBook, saveBook, newBook, newPage, deleteBook,
    addPhotoFiles, cleanUp, photoURL, releaseURLs,
    exportBook, importBackup, markBackedUp, needsBackup, saveVoice, voiceURL, videoURL, overlayURL, THEMES
  };
})();
