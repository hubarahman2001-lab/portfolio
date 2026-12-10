/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// print.js — lays the book out one page per sheet of paper, so the
// browser's Print dialog can print it or "Save as PDF".
'use strict';

const PrintView = {
  render(root, book) {
    root.innerHTML = '';
    const screen = el(`<div class="print-view">
        <header class="topbar no-print">
          <a class="btn btn-ghost btn-back" href="#/book/${esc(book.id)}">← Back</a>
          <h1>Print or PDF</h1>
        </header>
        <div class="print-help no-print">
          <p>Tap <strong>Print</strong>, then choose <strong>Save as PDF</strong>
            (on iPhone: tap Print, then the Share button, then <strong>Save to Files</strong>).</p>
          <button type="button" class="btn btn-primary btn-big" data-act="print" disabled>Loading photos…</button>
        </div>
        <div class="print-pages"></div>
      </div>`);
    const pages = screen.querySelector('.print-pages');
    const add = sheet => {
      const wrap = el('<div class="print-page"></div>');
      wrap.appendChild(sheet);
      pages.appendChild(wrap);
    };
    add(Sheets.cover(book));
    book.pages.forEach((p, i) => add(Sheets.page(p, i + 1, book)));

    const btn = screen.querySelector('[data-act="print"]');
    btn.addEventListener('click', () => window.print());
    root.appendChild(screen);
    window.scrollTo(0, 0);

    // Wait until every photo has loaded, so none are missing from the printout.
    const imgs = Array.from(pages.querySelectorAll('img'));
    const ready = img => new Promise(resolve => {
      const check = () => (img.complete && img.naturalWidth ? resolve() : setTimeout(check, 150));
      check();
    });
    Promise.race([
      Promise.all(imgs.map(ready)),
      new Promise(r => setTimeout(r, 20000))
    ]).then(() => {
      btn.disabled = false;
      btn.textContent = 'Print';
    });
  }
};
