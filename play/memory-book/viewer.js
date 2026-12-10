/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// viewer.js — tap a photo in the reader to see it full screen.
// Pinch, double-tap, double-click or the mouse wheel to zoom; drag to move around.
// Swipe down, tap ✕ or press Esc to close. Arrows move between photos on the same page.
// Videos play here with their own controls instead of zooming.
'use strict';

const Viewer = {
  el: null,

  // videoIds: which of the ids are videos (they play instead of zooming).
  open(ids, start, videoIds) {
    Viewer.close();
    let index = start || 0;
    const isVideo = id => (videoIds || []).includes(id);
    const box = el(`<div class="viewer" role="dialog" aria-modal="true" aria-label="Photo">
        <div class="viewer-top">
          <button type="button" class="reader-btn" data-act="close" aria-label="Close photo">✕</button>
          <span class="viewer-count"></span>
          <button type="button" class="reader-btn" data-act="reset" aria-label="Fit to screen">⤾</button>
        </div>
        <div class="viewer-stage"><img alt="" draggable="false"><div class="video-wrap" hidden><video class="viewer-video" controls playsinline></video><img class="video-stickers" alt="" hidden></div></div>
        <button type="button" class="turn-btn viewer-prev" aria-label="Previous photo">‹</button>
        <button type="button" class="turn-btn viewer-next" aria-label="Next photo">›</button>
        <p class="viewer-hint">Pinch or double-tap to zoom</p>
      </div>`);
    const stage = box.querySelector('.viewer-stage');
    const img = box.querySelector('img');
    const video = box.querySelector('video');
    const wrap = box.querySelector('.video-wrap');
    const stickers = box.querySelector('.video-stickers');
    let videoURL = '', stickerURL = '';
    const stopVideo = () => {
      video.pause(); video.removeAttribute('src'); video.load();
      if (videoURL) URL.revokeObjectURL(videoURL);
      if (stickerURL) URL.revokeObjectURL(stickerURL);
      videoURL = stickerURL = '';
      stickers.hidden = true; stickers.removeAttribute('src');
    };
    // Size the video box to the clip, so the sticker layer lines up exactly with the picture.
    function fitVideo() {
      if (!video.videoWidth) return;
      const r = stage.getBoundingClientRect();
      const k = Math.min(r.width / video.videoWidth, r.height / video.videoHeight);
      wrap.style.width = Math.round(video.videoWidth * k) + 'px';
      wrap.style.height = Math.round(video.videoHeight * k) + 'px';
    }
    video.addEventListener('loadedmetadata', fitVideo);
    window.addEventListener('resize', fitVideo);
    // The poster already shows the stickers, so the layer appears once the video starts.
    video.addEventListener('playing', () => { if (stickerURL) stickers.hidden = false; });
    const count = box.querySelector('.viewer-count');
    const prev = box.querySelector('.viewer-prev');
    const next = box.querySelector('.viewer-next');

    // Zoom state: the photo is moved by (tx, ty) and grown by s, from its top-left corner.
    let s = 1, tx = 0, ty = 0;
    const MAX = 5;
    const apply = () => { img.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`; };
    const base = () => {
      const r = img.getBoundingClientRect();
      return { left: r.left - tx, top: r.top - ty, w: r.width / s, h: r.height / s };
    };
    function clamp() {
      const b = base();
      if (s <= 1) { s = 1; tx = 0; ty = 0; return; }
      tx = Math.min(0, Math.max(b.w - b.w * s, tx));
      ty = Math.min(0, Math.max(b.h - b.h * s, ty));
    }
    function zoomAt(x, y, ns) {
      ns = Math.max(1, Math.min(MAX, ns));
      const b = base();
      const lx = (x - b.left - tx) / s, ly = (y - b.top - ty) / s;
      tx = x - b.left - lx * ns;
      ty = y - b.top - ly * ns;
      s = ns;
      clamp();
      apply();
    }
    function reset() { s = 1; tx = 0; ty = 0; apply(); }

    function show(i) {
      index = (i + ids.length) % ids.length;
      reset();
      stopVideo();
      img.removeAttribute('src');
      const id = ids[index];
      const vid = isVideo(id);
      img.hidden = vid;
      box.querySelector('.viewer-hint').textContent = vid ? 'Use the controls to pause or replay' : 'Pinch or double-tap to zoom';
      wrap.hidden = !vid;
      box.querySelector('[data-act="reset"]').style.visibility = vid ? 'hidden' : '';
      if (vid) {
        Store.photoURL(id, 'full').then(u => { if (u && ids[index] === id) video.poster = u; });
        Store.videoURL(id).then(u => {
          if (!u) { toast('This video could not be played.'); return; }
          if (ids[index] !== id) { URL.revokeObjectURL(u); return; }
          videoURL = u; video.src = u; video.play().catch(() => {});
        });
        Store.overlayURL(id).then(u => {
          if (!u) return;
          if (ids[index] !== id) { URL.revokeObjectURL(u); return; }
          stickerURL = u; stickers.src = u;
          if (!video.paused) stickers.hidden = false;
        });
      } else {
        setImg(img, id, 'full');
      }
      count.textContent = ids.length > 1 ? `${index + 1} of ${ids.length}` : '';
      prev.hidden = next.hidden = ids.length < 2;
    }

    // Touch and mouse: drag to move, two fingers to pinch, double-tap to zoom, swipe down to close.
    const pts = new Map();
    let pinch = null, drag = null, lastTap = 0, moved = false, startY = 0;
    stage.addEventListener('pointerdown', e => {
      if (e.target === video) return; // let the video's own play and seek controls work
      stage.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = false;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s };
        drag = null;
      } else if (pts.size === 1) {
        drag = { x: e.clientX, y: e.clientY, tx, ty };
        startY = e.clientY;
      }
    });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) {
        const [a, b] = [...pts.values()];
        moved = true;
        zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d);
      } else if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
        if (s > 1) { tx = drag.tx + dx; ty = drag.ty + dy; clamp(); apply(); }
        else if (dy > 0) { img.style.transform = `translateY(${dy}px)`; box.style.opacity = String(Math.max(0.3, 1 - dy / 400)); }
      }
    });
    const end = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size > 0) return;
      const dx = drag ? e.clientX - drag.x : 0;
      const dy = e.clientY - startY;
      drag = null;
      box.style.opacity = '';
      if (s === 1 && dy > 90 && Math.abs(dy) > Math.abs(dx)) { Viewer.close(); return; }
      if (s === 1 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) && ids.length > 1) { show(index + (dx < 0 ? 1 : -1)); return; }
      if (s === 1) apply();
      if (!moved && e.type === 'pointerup') {
        const now = Date.now();
        if (now - lastTap < 320) { zoomAt(e.clientX, e.clientY, s > 1 ? 1 : 2.5); lastTap = 0; }
        else lastTap = now;
      }
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('wheel', e => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, s * Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });

    const onKey = e => {
      if (e.key === 'Escape') Viewer.close();
      else if (e.key === 'ArrowRight') show(index + 1);
      else if (e.key === 'ArrowLeft') show(index - 1);
      else if (e.key === '+' || e.key === '=') { const r = stage.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, s * 1.5); }
      else if (e.key === '-') { const r = stage.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, s / 1.5); }
      else return;
      e.preventDefault();
      e.stopImmediatePropagation(); // keep the book underneath from turning pages
    };
    window.addEventListener('keydown', onKey, true);

    box.querySelector('[data-act="close"]').addEventListener('click', Viewer.close);
    box.querySelector('[data-act="reset"]').addEventListener('click', reset);
    prev.addEventListener('click', () => show(index - 1));
    next.addEventListener('click', () => show(index + 1));

    document.body.appendChild(box);
    Viewer.el = box;
    Viewer.stopVideo = stopVideo;
    Viewer.onResize = fitVideo;
    Viewer.onKey = onKey;
    show(index);
    setTimeout(() => box.querySelector('.viewer-hint').classList.add('gone'), 2500);
  },

  close() {
    if (!Viewer.el) return;
    if (Viewer.onResize) window.removeEventListener('resize', Viewer.onResize);
    window.removeEventListener('keydown', Viewer.onKey, true);
    if (Viewer.stopVideo) Viewer.stopVideo();
    Viewer.el.remove();
    Viewer.el = null;
  }
};
