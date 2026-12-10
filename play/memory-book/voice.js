/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// voice.js — a short voice note for each page.
// Recorded in the browser (the microphone is only used while recording), saved on this
// device with the photos, played back in the reader, and included in backups.
'use strict';

// Plays one voice note at a time. Tapping the same button again stops it.
const Voice = {
  audio: null, btn: null, url: '',

  async toggle(id, btn) {
    const same = Voice.btn === btn;
    Voice.stop();
    if (same) return;
    const url = await Store.voiceURL(id);
    if (!url) { toast('This voice note could not be played.'); return; }
    Voice.url = url;
    Voice.audio = new Audio(url);
    Voice.btn = btn;
    btn.dataset.label = btn.textContent;
    btn.textContent = '■ Stop';
    btn.classList.add('playing');
    Voice.audio.addEventListener('ended', Voice.stop);
    Voice.audio.play().catch(() => { Voice.stop(); toast('This voice note could not be played.'); });
  },

  stop() {
    if (Voice.audio) { Voice.audio.pause(); Voice.audio = null; }
    if (Voice.url) { URL.revokeObjectURL(Voice.url); Voice.url = ''; }
    if (Voice.btn) {
      Voice.btn.textContent = Voice.btn.dataset.label || '▶ Voice note';
      Voice.btn.classList.remove('playing');
      Voice.btn = null;
    }
  },

  canRecord() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  },

  // "0:07"
  time(s) {
    s = Math.max(0, Math.round(s || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  },

  // The voice-note controls under a page in the editor. onChange(newVoiceId or null).
  editorRow(page, onChange) {
    const row = el('<div class="voice-row"></div>');
    const MAX = 60; // seconds
    let rec = null;

    function draw() {
      row.innerHTML = '';
      if (page.voiceId) {
        const play = el(`<button type="button" class="btn btn-soft btn-small">▶ Play voice note</button>`);
        const del = el('<button type="button" class="btn btn-ghost btn-small">Delete</button>');
        play.addEventListener('click', () => Voice.toggle(page.voiceId, play));
        del.addEventListener('click', () => {
          if (!confirm('Delete this voice note?')) return;
          Voice.stop();
          onChange(null);
          draw();
        });
        row.append(play, del);
      } else if (Voice.canRecord()) {
        const start = el('<button type="button" class="btn btn-soft btn-small">Record a voice note</button>');
        start.addEventListener('click', record);
        row.append(start);
      }
    }

    async function record() {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (e) {
        toast('The microphone is blocked. Allow it for this app and try again.');
        return;
      }
      Voice.stop();
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg']
        .find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
      const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks = [];
      const startedAt = Date.now();
      mr.addEventListener('dataavailable', e => { if (e.data && e.data.size) chunks.push(e.data); });
      mr.addEventListener('stop', async () => {
        stream.getTracks().forEach(t => t.stop());
        clearInterval(timer);
        const seconds = (Date.now() - startedAt) / 1000;
        const blob = new Blob(chunks, { type: (mr.mimeType || type || 'audio/webm').split(';')[0] });
        rec = null;
        if (blob.size && seconds >= 0.5) {
          const id = await Store.saveVoice(blob, seconds);
          onChange(id);
          toast(`Voice note saved (${Voice.time(seconds)})`);
        }
        draw();
      });
      row.innerHTML = '';
      const stop = el(`<button type="button" class="btn btn-primary btn-small recording">■ Stop recording 0:00</button>`);
      stop.addEventListener('click', () => { if (mr.state !== 'inactive') mr.stop(); });
      row.append(stop, el(`<span class="voice-hint">Up to ${MAX} seconds</span>`));
      const timer = setInterval(() => {
        const s = (Date.now() - startedAt) / 1000;
        stop.textContent = `■ Stop recording ${Voice.time(s)}`;
        if (s >= MAX && mr.state !== 'inactive') mr.stop();
      }, 250);
      rec = mr;
      mr.start();
    }

    draw();
    return row;
  }
};
