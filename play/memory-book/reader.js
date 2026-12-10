/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// reader.js — full-screen reading view. Swipe, tap the edges, or use the
// arrow keys to turn pages, with a soft page-turn animation.
'use strict';

// Builds one book page. Shared by the reader and the print view.
const Sheets = {
  cover(book) {
    const s = el(`<div class="sheet sheet-cover" style="--cover:${esc(book.color)};--cover-ink:${inkFor(book.color)}">
        <div class="cover cover-face">
        ${book.coverPhotoId ? '<img class="cover-photo" alt="">' : ''}
        <span class="cover-title"></span><span class="cover-sub"></span></div></div>`);
    s.querySelector('.cover-title').textContent = book.title;
    s.querySelector('.cover-sub').textContent = book.subtitle || '';
    if (book.coverPhotoId) setImg(s.querySelector('img'), book.coverPhotoId, 'full');
    return s;
  },
  page(page, num, book) {
    const ids = page.photos.filter(Boolean);
    const theme = Sheets.theme(book);
    // Scrapbook decorations: which paper, collage arrangement and stickers each page gets (varies page to page)
    const decos = ['flower', 'butterfly', 'heart', 'star', 'leaf', 'sparkle'];
    const s = el(`<div class="sheet sheet-page theme-${theme} paper-${num % 6}">
        <span class="deco deco-${decos[num % 6]} spot-a" aria-hidden="true"></span>
        <span class="deco deco-${decos[(num + 3) % 6]} spot-b" aria-hidden="true"></span>
        <div class="photos layout-${Math.max(1, ids.length)} v-${Math.floor(num / 6) % 2} ${ids.length ? '' : 'no-photos'}">
          ${ids.map(id => (page.videoIds || []).includes(id)
            ? '<figure class="is-video"><img alt=""><span class="play-badge" aria-hidden="true">▶</span></figure>'
            : '<figure><img alt=""></figure>').join('')}</div>
        <div class="page-text"><p class="caption"></p><p class="date"></p></div>
        ${page.voiceId ? '<div class="page-voice"><button type="button" class="voice-play" aria-label="Play voice note">▶ Voice note</button></div>' : ''}
        <span class="page-num">${num}</span></div>`);
    if (page.voiceId) {
      const btn = s.querySelector('.voice-play');
      btn.addEventListener('click', e => { e.stopPropagation(); Voice.toggle(page.voiceId, btn); });
    }
    s.querySelectorAll('img').forEach((img, k) => setImg(img, ids[k], 'full'));
    arrangeForTall(s.querySelector('.photos'));
    s.photoIds = ids; // so a tap on a photo can open it full screen
    s.videoIds = page.videoIds || [];
    s.querySelector('.caption').textContent = page.caption || '';
    s.querySelector('.date').textContent = niceDateRange(page.date, page.dateEnd);
    if (!page.caption && !page.date) s.querySelector('.page-text').remove();
    return s;
  },
  theme(book) {
    return book && Store.THEMES.includes(book.theme) ? book.theme : 'plain';
  }
};

const Reader = {
  state: null,

  open(root, book, returnTo, startPage) {
    const items = [{ type: 'cover' }]
      .concat(book.pages.map((page, i) => ({ type: 'page', page, num: i + 1 })))
      .concat([{ type: 'end' }]);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const total = book.pages.length;

    root.innerHTML = '';
    document.body.classList.add('reading');
    const view = el(`<div class="reader" style="--cover:${esc(book.color)};--cover-ink:${inkFor(book.color)}">
        <div class="reader-top">
          <button type="button" class="reader-btn" data-act="close" aria-label="Close book">✕</button>
          <span class="reader-count" aria-live="polite"></span>
          <button type="button" class="reader-btn" data-act="fs" aria-label="Full screen" hidden>⤢</button>
        </div>
        <div class="stage">
          <div class="book"></div>
          <button type="button" class="turn-btn turn-prev" aria-label="Previous page">‹</button>
          <button type="button" class="turn-btn turn-next" aria-label="Next page">›</button>
        </div>
        <p class="reader-hint">Swipe to turn the page. Tap a photo to see it big.</p>
      </div>`);
    const bookEl = view.querySelector('.book');
    const stage = view.querySelector('.stage');
    const count = view.querySelector('.reader-count');
    const hint = view.querySelector('.reader-hint');

    let idx = 0;
    let current = null;
    let busy = false;

    function sheet(i) {
      const item = items[i];
      let s;
      if (item.type === 'cover') {
        s = Sheets.cover(book);
      } else if (item.type === 'end') {
        s = el(`<div class="sheet sheet-end theme-${Sheets.theme(book)}">
            <p class="end-title">The End</p><p class="end-book"></p>
            ${total ? '' : '<p class="end-note">This book has no pages yet.</p>'}
            <button type="button" class="btn btn-soft" data-act="again">Back to the cover</button></div>`);
        s.querySelector('.end-book').textContent = book.title;
        s.querySelector('[data-act="again"]').addEventListener('click', () => jump(0));
      } else {
        s = Sheets.page(item.page, item.num, book);
      }
      return s;
    }

    // Load the photos of a nearby page early so turning feels instant.
    function preload(i) {
      const item = items[i];
      if (!item) return;
      const ids = item.type === 'page' ? item.page.photos.filter(Boolean)
        : item.type === 'cover' && book.coverPhotoId ? [book.coverPhotoId] : [];
      ids.forEach(id => Store.photoURL(id, 'full').then(url => {
        if (!url) return;
        const im = new Image();
        im.src = url;
        if (im.decode) im.decode().catch(() => {});
      }));
    }

    function updateCount() {
      const item = items[idx];
      count.textContent = item.type === 'cover' ? 'Cover'
        : item.type === 'end' ? 'The End' : `${item.num} of ${total}`;
      view.querySelector('.turn-prev').disabled = idx === 0;
      view.querySelector('.turn-next').disabled = idx === items.length - 1;
    }

    function jump(i) {
      bookEl.innerHTML = '';
      idx = i;
      current = sheet(i);
      bookEl.appendChild(current);
      updateCount();
      preload(i + 1);
    }

    // Waits for an animation to end, with a safety timer.
    function afterAnim(node, fn) {
      let done = false;
      const finish = () => { if (!done) { done = true; fn(); } };
      node.addEventListener('animationend', finish, { once: true });
      setTimeout(finish, 900);
    }

    function turn(dir) {
      const to = idx + dir;
      if (busy || to < 0 || to >= items.length) return;
      if (!hint.hidden) {
        hint.classList.add('gone');
        try { localStorage.setItem('memorybook.hintSeen', '1'); } catch (e) { /* ignore */ }
      }
      busy = true;
      Voice.stop();
      const old = current;
      const fresh = sheet(to);
      let animated;
      if (reduceMotion) {
        bookEl.appendChild(fresh);
        fresh.classList.add('fade-in');
        animated = fresh;
      } else if (dir > 0) {
        // the current page lifts and turns away to the left
        bookEl.insertBefore(fresh, old);
        fresh.classList.add('reveal');
        old.classList.add('turn-away');
        animated = old;
      } else {
        // the previous page turns back in from the left
        bookEl.appendChild(fresh);
        fresh.classList.add('turn-back');
        old.classList.add('cover-up');
        animated = fresh;
      }
      afterAnim(animated, () => {
        old.remove();
        fresh.classList.remove('reveal', 'turn-back', 'fade-in');
        busy = false;
      });
      current = fresh;
      idx = to;
      updateCount();
      preload(to + dir);
    }

    // Swipe and tap
    let start = null;
    stage.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      start = { x: e.clientX, y: e.clientY };
    });
    stage.addEventListener('pointerup', e => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        turn(dx < 0 ? 1 : -1);
      } else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
        // A tap on a photo opens it full screen; a tap anywhere else turns the page.
        const fig = e.target.closest('figure');
        const page = e.target.closest('.sheet-page');
        if (fig && page && page.photoIds && !busy) {
          Viewer.open(page.photoIds, Array.from(fig.parentNode.children).indexOf(fig), page.videoIds);
          return;
        }
        const r = stage.getBoundingClientRect();
        turn(e.clientX - r.left < r.width * 0.33 ? -1 : 1);
      }
    });
    stage.addEventListener('pointercancel', () => { start = null; });

    const onKey = e => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); turn(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); turn(-1); }
      else if (e.key === 'Escape' && !document.fullscreenElement) location.hash = returnTo;
    };
    document.addEventListener('keydown', onKey);

    view.querySelector('.turn-prev').addEventListener('click', () => turn(-1));
    view.querySelector('.turn-next').addEventListener('click', () => turn(1));
    view.querySelector('[data-act="close"]').addEventListener('click', () => { location.hash = returnTo; });

    const fsBtn = view.querySelector('[data-act="fs"]');
    if (document.fullscreenEnabled) {
      fsBtn.hidden = false;
      fsBtn.addEventListener('click', () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else view.requestFullscreen().catch(() => {});
      });
    }

    try { if (localStorage.getItem('memorybook.hintSeen')) hint.hidden = true; } catch (e) { /* ignore */ }

    root.appendChild(view);
    // startPage (from "On this day") opens the book at that page instead of the cover.
    const firstSheet = Number.isInteger(startPage) && startPage >= 0 && startPage < total ? startPage + 1 : 0;
    jump(firstSheet);
    Reader.state = { onKey };
  },

  close() {
    if (!Reader.state) return;
    document.removeEventListener('keydown', Reader.state.onKey);
    Viewer.close();
    Voice.stop();
    document.body.classList.remove('reading');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    Reader.state = null;
  }
};
