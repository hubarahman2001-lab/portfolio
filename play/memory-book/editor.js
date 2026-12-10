/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// editor.js — the "Edit book" screen: add photos, choose page layouts,
// write captions and dates, reorder or delete pages, delete the book.
'use strict';

const Editor = {
  render(root, book) {
    root.innerHTML = '';
    const screen = el(`<div class="screen editor">
        <header class="topbar">
          <a class="btn btn-ghost btn-back" href="#/">← Bookshelf</a>
          <h1 class="topbar-title"></h1>
          <a class="btn btn-small btn-primary" href="#/book/${esc(book.id)}/read">Read</a>
        </header>
        <main class="editor-wrap">
          <a class="cover-row" href="#/book/${esc(book.id)}/cover">
            <span class="cover cover-mini" style="--cover:${esc(book.color)};--cover-ink:${inkFor(book.color)}">
              ${book.coverPhotoId ? '<img class="cover-photo" alt="">' : ''}</span>
            <span class="cover-row-text"><strong></strong><span>Change cover &amp; title ›</span></span>
          </a>
          <h2 class="section-title">Pages</h2>
          <ol class="pages"></ol>
          <div class="backup-zone">
            <button type="button" class="btn btn-soft" data-act="backup">Save a backup of this book</button>
            <p>One file with every page and photo. Keep it in Files, iCloud or email it to yourself.</p>
            <a class="btn btn-soft print-link" href="#/book/${esc(book.id)}/print">Print or save as PDF</a>
          </div>
          <div class="danger-zone">
            <button type="button" class="btn btn-danger-soft" data-act="delete-book">Delete this book</button>
          </div>
        </main>
        <div class="bottom-bar"><button type="button" class="btn btn-primary btn-big" data-act="add">+ Add photos</button></div>
      </div>`);

    screen.querySelector('.topbar-title').textContent = book.title;
    screen.querySelector('.cover-row strong').textContent = book.title;
    if (book.coverPhotoId) setImg(screen.querySelector('.cover-mini img'), book.coverPhotoId, 'thumb');

    const list = screen.querySelector('.pages');
    const save = () => Store.saveBook(book);

    function drawPages(focusId) {
      list.innerHTML = '';
      const pages = book.pages;
      screen.querySelector('.section-title').textContent = pages.length ? `Pages (${pages.length})` : 'Pages';
      if (!pages.length) {
        list.appendChild(el(`<li class="empty empty-small"><p>No pages yet.<br>Tap <strong>Add photos</strong> to start.</p></li>`));
        return;
      }
      pages.forEach((page, i) => list.appendChild(pageCard(page, i)));
      if (focusId) {
        const card = list.querySelector(`[data-id="${focusId}"]`);
        if (card) {
          card.scrollIntoView({ block: 'center', behavior: 'smooth' });
          card.classList.add('flash');
        }
      }
    }

    function pageCard(page, i) {
      const n = book.pages.length;
      const card = el(`<li class="page-card" data-id="${esc(page.id)}">
          <div class="page-head">
            <strong>Page ${i + 1}</strong>
            <div class="page-tools">
              <button type="button" class="icon-btn" data-act="up" aria-label="Move page ${i + 1} earlier" ${i === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="icon-btn" data-act="down" aria-label="Move page ${i + 1} later" ${i === n - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" class="icon-btn icon-danger" data-act="del" aria-label="Delete page ${i + 1}">✕</button>
            </div>
          </div>
          <div class="layouts" role="radiogroup" aria-label="Photos on this page"></div>
          <div class="slots layout-${page.layout}"></div>
          <label class="field"><span>Caption <em>(optional)</em></span>
            <textarea name="caption" rows="2" maxlength="300" placeholder="What happened here?"></textarea></label>
          <label class="field field-date"><span>Date <em>(optional)</em></span>
            <input name="date" type="date"></label>
        </li>`);
      card.appendChild(Voice.editorRow(page, id => {
        if (id) page.voiceId = id; else delete page.voiceId;
        save();
        Store.cleanUp(); // removes the old recording if it was replaced or deleted
      }));

      const layouts = card.querySelector('.layouts');
      for (let k = 1; k <= 4; k++) {
        const b = el(`<button type="button" class="layout-btn" role="radio" aria-checked="${page.layout === k}"
            aria-label="${k} photo${k > 1 ? 's' : ''}"><span class="mini layout-${k}">${'<i></i>'.repeat(k)}</span></button>`);
        b.addEventListener('click', () => setLayout(page, k));
        layouts.appendChild(b);
      }

      const slots = card.querySelector('.slots');
      page.photos.forEach((id, s) => {
        const slot = el(`<button type="button" class="slot ${id ? '' : 'slot-empty'}"
            aria-label="${id ? `Photo ${s + 1}: options` : `Add photo ${s + 1}`}">
            ${id ? '<img alt="">' : '<span>+ Photo</span>'}${id && (page.videoIds || []).includes(id) ? '<span class="play-badge" aria-hidden="true">▶</span>' : ''}</button>`);
        if (id) setImg(slot.querySelector('img'), id, 'thumb');
        slot.addEventListener('click', () => slotMenu(page, s));
        slots.appendChild(slot);
      });
      if (page.photos.every(Boolean)) arrangeForTall(slots);

      const cap = card.querySelector('[name="caption"]');
      const date = card.querySelector('[name="date"]');
      cap.value = page.caption || '';
      date.value = page.date || '';
      cap.addEventListener('input', () => { page.caption = cap.value; save(); });
      date.addEventListener('change', () => { page.date = date.value; delete page.dateEnd; save(); });

      card.querySelector('[data-act="up"]').addEventListener('click', () => move(i, -1));
      card.querySelector('[data-act="down"]').addEventListener('click', () => move(i, 1));
      card.querySelector('[data-act="del"]').addEventListener('click', () => {
        if (!confirm(`Delete page ${i + 1}? Its photos will be removed from this book.`)) return;
        book.pages.splice(i, 1);
        save();
        Store.cleanUp();
        drawPages();
        toast('Page deleted');
      });
      return card;
    }

    function move(i, dir) {
      const j = i + dir;
      if (j < 0 || j >= book.pages.length) return;
      const [p] = book.pages.splice(i, 1);
      book.pages.splice(j, 0, p);
      save();
      drawPages(p.id);
    }

    // Changing to fewer photos never loses any: extras go onto a new page.
    function setLayout(page, k) {
      if (page.layout === k) return;
      const filled = page.photos.filter(Boolean);
      let extra = [];
      if (filled.length > k) {
        extra = filled.slice(k);
        page.photos = filled.slice(0, k);
      } else {
        page.photos = filled;
        while (page.photos.length < k) page.photos.push(null);
      }
      page.layout = k;
      if (extra.length) {
        const idx = book.pages.indexOf(page);
        const moved = Store.newPage(extra);
        const movedVideos = (page.videoIds || []).filter(v => extra.includes(v));
        if (movedVideos.length) moved.videoIds = movedVideos;
        book.pages.splice(idx + 1, 0, moved);
        toast(`${extra.length} photo${extra.length > 1 ? 's' : ''} moved to a new page`);
      }
      save();
      drawPages(page.id);
    }

    async function choosePhotoFor(page, s) {
      const files = await pickFiles(false);
      if (!files.length) return;
      const ids = await addPhotosWithProgress(files);
      if (!ids[0]) return;
      page.photos[s] = ids[0];
      save();
      Store.cleanUp();
      drawPages(page.id);
    }

    function slotMenu(page, s) {
      const id = page.photos[s];
      if (!id) return choosePhotoFor(page, s);
      const n = page.photos.length;
      Sheet.open(`Photo ${s + 1}`, [
        { label: 'Replace with another photo', run: () => choosePhotoFor(page, s) },
        n > 1 && {
          label: s < n - 1 ? 'Swap with next photo' : 'Swap with first photo',
          run: () => {
            const t = s < n - 1 ? s + 1 : 0;
            [page.photos[s], page.photos[t]] = [page.photos[t], page.photos[s]];
            save(); drawPages(page.id);
          }
        },
        book.coverPhotoId !== id && {
          label: 'Use as book cover',
          run: () => { book.coverPhotoId = id; save(); Editor.render(root, book); toast('Cover photo updated'); }
        },
        {
          label: 'Remove from page', danger: true,
          run: () => { page.photos[s] = null; save(); Store.cleanUp(); drawPages(page.id); }
        }
      ]);
    }

    // Add photos: first ask how many per page, then open the photo library.
    screen.querySelector('[data-act="add"]').addEventListener('click', () => {
      const pick = per => async () => {
        const files = await pickFiles(true);
        if (!files.length) return;
        const ids = await addPhotosWithProgress(files);
        if (!ids.length) return;
        let firstNew = null;
        for (let k = 0; k < ids.length; k += per) {
          const p = Store.newPage(ids.slice(k, k + per), per);
          if (!firstNew) firstNew = p.id;
          book.pages.push(p);
        }
        if (!book.coverPhotoId) book.coverPhotoId = ids[0];
        save();
        Editor.render(root, book);
        const card = document.querySelector(`[data-id="${firstNew}"]`);
        if (card) card.scrollIntoView({ block: 'start', behavior: 'smooth' });
        toast(`${ids.length} photo${ids.length > 1 ? 's' : ''} added`);
      };
      Sheet.open('How many photos on each page?', [
        { label: '1 photo per page', run: pick(1) },
        { label: '2 photos per page', run: pick(2) },
        { label: '3 photos per page', run: pick(3) },
        { label: '4 photos per page', run: pick(4) }
      ]);
    });

    screen.querySelector('[data-act="backup"]').addEventListener('click', () => saveBackup(book.id));

    screen.querySelector('[data-act="delete-book"]').addEventListener('click', async () => {
      if (!confirm(`Delete "${book.title}" and all its pages? This cannot be undone.`)) return;
      await Store.deleteBook(book.id);
      location.replace('#/');
      toast('Book deleted');
    });

    root.appendChild(screen);
    drawPages();
  }
};
