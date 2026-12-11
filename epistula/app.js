'use strict';

(function () {
  const FLAT = [];
  DOCVMENTA.forEach(function (doc) {
    doc.pages.forEach(function (p, pi) {
      FLAT.push({ doc: doc, pageInDoc: pi, lines: p.lines });
    });
  });

  const STORE = 'waiguo-laixin.latin.v5';
  const state = load();
  let focusKey = null;

  function load() {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!parsed.notes) parsed.notes = {};
        if (!parsed.entries) parsed.entries = {};
        if (typeof parsed.page !== 'number') parsed.page = 0;
        if (parsed.page >= FLAT.length) parsed.page = 0;
        if (typeof parsed.seen !== 'boolean') parsed.seen = false;
        return parsed;
      }
    } catch (e) { /* 存储不可用时静默降级 */ }
    return { notes: {}, entries: {}, page: 0, seen: false };
  }

  function persist() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* 忽略 */ }
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII',
                 'IX', 'X', 'XI', 'XII'];

  /* ---------- 正文: 只读, 点词跳到词典 ---------- */

  function wordHTML(w) {
    if (w === '...') return '<span class="ellipsis">…</span>';
    const note = state.notes[w];
    return '<button class="word" data-id="' + w + '">' +
      '<span class="glyphs">' + wordSVG(w) + '</span>' +
      '<span class="note' + (note ? ' filled' : '') + '">' +
      (note ? esc(note) : '?') + '</span></button>';
  }

  function render() {
    const item = FLAT[state.page];
    const box = document.getElementById('page');
    box.innerHTML = item.lines.map(function (line) {
      return '<div class="line">' + line.map(function (w, i) {
        return (i ? '<span class="sep"></span>' : '') + wordHTML(w);
      }).join('') + '</div>';
    }).join('');

    box.querySelectorAll('.word').forEach(function (el) {
      el.addEventListener('click', function () { focusWord(el.dataset.id); });
    });

    document.getElementById('title').textContent = 'TABVLA ' + item.doc.label;
    document.getElementById('pager').textContent =
      ROMAN[item.pageInDoc] || String(item.pageInDoc + 1);
    const range = docRange(state.page);
    document.getElementById('prev').disabled = state.page === range.first;
    document.getElementById('next').disabled = state.page === range.last;
  }

  function docRange(index) {
    const doc = FLAT[index].doc;
    let first = index;
    let last = index;
    while (first > 0 && FLAT[first - 1].doc === doc) first--;
    while (last < FLAT.length - 1 && FLAT[last + 1].doc === doc) last++;
    return { first: first, last: last };
  }

  function go(delta) {
    const range = docRange(state.page);
    const next = state.page + delta;
    if (next < range.first || next > range.last) return;
    state.page = next;
    persist();
    render();
  }

  /* ---------- 词典 ---------- */

  function entryKeys() {
    const keys = {};
    Object.keys(LEXICON).forEach(function (k) { keys[k] = true; });
    Object.keys(state.entries).forEach(function (k) { keys[k] = true; });
    return Object.keys(keys).sort();
  }

  /* 释义里的词: 点击跳转, 不直接编辑。 */
  function glossHTML(gloss) {
    return gloss.split(/\s+/).map(function (token) {
      const m = token.match(/^([A-Za-z]+)([.,;:!?]*)$/);
      if (!m) return '<span class="plain">' + esc(token) + '</span>';
      const key = m[1].toUpperCase();
      return '<button class="jump" data-key="' + key + '">' + esc(m[1]) +
        '</button>' + esc(m[2]);
    }).join(' ');
  }

  function entryHTML(key) {
    const entry = LEXICON[key] || {};
    const note = state.notes[key] || '';
    return '<div class="entry' + (key === focusKey ? ' focus' : '') +
      '" data-key="' + key + '">' +
      '<div class="head"><span class="form">' + wordSVG(key) + '</span></div>' +
      '<div class="lemma">' + esc(entry.lemma || '') +
      (entry.pos ? ' · ' + entry.pos : '') + '</div>' +
      '<input class="slot" data-key="' + key + '" value="' + esc(note) +
      '" placeholder="—" autocomplete="off" spellcheck="false" maxlength="40">' +
      (entry.gloss ? '<div class="gloss">' + glossHTML(entry.gloss) + '</div>' : '') +
      '</div>';
  }

  function renderLexicon() {
    const box = document.getElementById('entries');
    box.innerHTML = entryKeys().map(entryHTML).join('');

    box.querySelectorAll('.jump').forEach(function (el) {
      el.addEventListener('click', function () { focusWord(el.dataset.key); });
    });
    box.querySelectorAll('.slot').forEach(function (el) {
      el.addEventListener('input', function () {
        const v = el.value.trim();
        if (v) state.notes[el.dataset.key] = v;
        else delete state.notes[el.dataset.key];
        persist();
        renderNotesOnly();
      });
    });
  }

  /* 笔记改了, 只刷新正文里的显示, 不重建输入框。 */
  function renderNotesOnly() {
    const box = document.getElementById('page');
    box.querySelectorAll('.word').forEach(function (el) {
      const w = el.dataset.id;
      const slot = el.querySelector('.note');
      if (!slot) return;
      const note = state.notes[w];
      slot.textContent = note || '?';
      slot.classList.toggle('filled', !!note);
    });
  }

  function focusWord(key) {
    state.entries[key] = true;
    persist();
    focusKey = key;
    renderLexicon();

    const el = document.querySelector('.entry[data-key="' + key + '"]');
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    const input = el.querySelector('.slot');
    if (input) {
      input.focus();
      input.select();
    }
  }

  /* ---------- 目录 ---------- */

  function openIndex() {
    const box = document.getElementById('index');
    box.innerHTML =
      '<div class="idx"><h2>INDEX</h2><div class="idx-list">' +
      INDEX.map(function (item, i) {
        return '<button class="idx-item" data-doc="' + i + '">' +
          '<span class="idx-num">' + item.label + '</span>' +
          '<span class="idx-body">' +
          '<span class="idx-author">' + item.author + '</span>' +
          '<span class="idx-work">' + item.work + '</span>' +
          '<span class="idx-part">' + item.part + '</span>' +
          '<span class="idx-meta">' + item.genre + ' · ' + item.date + '</span>' +
          '</span></button>';
      }).join('') +
      '</div><button class="idx-close" aria-label="redire">×</button></div>';
    box.classList.add('open');

    box.querySelectorAll('.idx-item').forEach(function (el) {
      el.addEventListener('click', function () { gotoDoc(Number(el.dataset.doc)); });
    });
    box.querySelector('.idx-close').addEventListener('click', closeIndex);
    box.addEventListener('click', function (e) {
      if (e.target === box) closeIndex();
    });
  }

  function closeIndex() {
    document.getElementById('index').classList.remove('open');
  }

  function gotoDoc(i) {
    let target = 0;
    for (let k = 0; k < FLAT.length; k++) {
      if (FLAT[k].doc === DOCVMENTA[i]) { target = k; break; }
    }
    state.page = target;
    persist();
    render();
    closeIndex();
  }

  /* ---------- 初始化 ---------- */

  function init() {
    render();
    renderLexicon();

    document.getElementById('title').addEventListener('click', openIndex);

    const begin = document.getElementById('begin');
    if (begin) begin.innerHTML = wordSVG('LEGE');

    const intro = document.getElementById('intro');
    if (intro) {
      if (state.seen) {
        intro.classList.add('hidden');
      } else {
        document.getElementById('begin').addEventListener('click', function () {
          state.seen = true;
          persist();
          intro.classList.add('hidden');
        });
      }
    }

    document.getElementById('prev').addEventListener('click', function () { go(-1); });
    document.getElementById('next').addEventListener('click', function () { go(1); });
    document.addEventListener('keydown', function (e) {
      if (document.getElementById('index').classList.contains('open')) {
        if (e.key === 'Escape') closeIndex();
        return;
      }
      if (e.target.classList && e.target.classList.contains('slot')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
