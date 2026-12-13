// Smart Vocabulary Book Controller — 3D Flip Flashcards, Swipe SRS, AI Extra Examples, AI Auto-Complete & List/Filter

import { playHapticSound, speakRussian } from './sound.js';
import {
  appendVocabAiExamples,
  deleteVocabWord,
  formatIntervalLabel,
  getStatusMeta,
  loadSettings,
  loadVocab,
  normalizeLemma,
  previewNextIntervalLabel,
  saveSettings,
  updateVocabSrs,
  upsertVocabWord
} from './storage.js';
import { autoCompleteWordCard, generateExtraExamples } from './gemini.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function posClassName(pos) {
  if (pos === 'noun') return 'pos-noun';
  if (pos === 'verb') return 'pos-verb';
  if (pos === 'adj') return 'pos-adj';
  return 'pos-other';
}

export function createVocabController({ onVocabChanged, onStatsChanged, showToast, navigateTo }) {
  // Summary elements
  const totalCountEl = document.getElementById('vocab-total-count');
  const unmasteredCountEl = document.getElementById('vocab-unmastered-count');
  const masteredCountEl = document.getElementById('vocab-mastered-count');
  const masteryPctEl = document.getElementById('vocab-mastery-pct');
  const masteryBarEl = document.getElementById('vocab-mastery-bar');

  // Toolbar & panels
  const modeCardsBtn = document.getElementById('btn-vocab-mode-cards');
  const modeListBtn = document.getElementById('btn-vocab-mode-list');
  const directionBtn = document.getElementById('btn-vocab-direction');
  const directionLabelEl = document.getElementById('vocab-direction-label');
  const shuffleBtn = document.getElementById('btn-vocab-shuffle');
  const cardsPanelEl = document.getElementById('vocab-cards-panel');
  const listPanelEl = document.getElementById('vocab-list-panel');
  const deckFilterRowEl = document.getElementById('vocab-deck-filter-row');
  const deckRootEl = document.getElementById('flashcard-deck-root');

  // List filter controls
  const searchInputEl = document.getElementById('vocab-search-input');
  const posFiltersEl = document.getElementById('vocab-pos-filters');
  const masteryFiltersEl = document.getElementById('vocab-mastery-filters');
  const listMetaEl = document.getElementById('vocab-list-meta');
  const listGridEl = document.getElementById('vocab-list-grid');

  // Add/Edit Word Modal
  const openAddWordBtn = document.getElementById('btn-open-add-word');
  const wordModalEl = document.getElementById('modal-word');
  const wordModalTitleEl = document.getElementById('modal-word-title');
  const aiWordInputEl = document.getElementById('ai-word-input');
  const btnAiAutocomplete = document.getElementById('btn-ai-autocomplete');
  const aiWordStatusEl = document.getElementById('ai-word-status');
  const wordFormEl = document.getElementById('word-form');
  const fieldIdEl = document.getElementById('word-field-id');
  const fieldLemmaEl = document.getElementById('word-field-lemma');
  const fieldMeaningEl = document.getElementById('word-field-meaning');
  const fieldPosEl = document.getElementById('word-field-pos');
  const fieldPosLabelEl = document.getElementById('word-field-poslabel');
  const fieldFormsEl = document.getElementById('word-field-forms');
  const fieldSentenceEl = document.getElementById('word-field-sentence');
  const fieldSentenceJaEl = document.getElementById('word-field-sentence-ja');
  const submitWordBtn = document.getElementById('btn-submit-word');

  const state = {
    mode: 'cards', // 'cards' | 'list'
    direction: loadSettings().vocabDirection || 'ru-ja',
    deckFilter: 'all', // 'all' | 'unmastered' | 'noun' | 'verb' | 'adj' | 'other'
    shuffle: Boolean(loadSettings().vocabShuffle),
    isAnimating: false,
    deckIds: [],
    deckIndex: 0,
    isFlipped: false,
    isGeneratingExamples: false,
    // List filters
    searchQuery: '',
    posFilter: 'all',
    masteryFilter: 'all'
  };

  function play(kind) {
    playHapticSound(kind, loadSettings().soundEnabled);
  }

  function updateSummary() {
    const vocab = loadVocab();
    const total = vocab.length;
    const mastered = vocab.filter((w) => w.srs?.status === 'mastered').length;
    const unmastered = total - mastered;
    const pct = total ? Math.round((mastered / total) * 100) : 0;

    totalCountEl.textContent = String(total);
    unmasteredCountEl.textContent = String(unmastered);
    masteredCountEl.textContent = String(mastered);
    masteryPctEl.textContent = `${pct}%`;
    masteryBarEl.style.width = `${pct}%`;
  }

  function updateDirectionUi() {
    directionLabelEl.textContent =
      state.direction === 'ru-ja'
        ? '🇷🇺 ロシア語 → 🇯🇵 日本語'
        : '🇯🇵 日本語 → 🇷🇺 ロシア語';
    directionBtn.classList.toggle('is-hidden', state.mode !== 'cards');
    if (shuffleBtn) {
      shuffleBtn.classList.toggle('is-hidden', state.mode !== 'cards');
      shuffleBtn.classList.toggle('is-active', state.shuffle);
      shuffleBtn.setAttribute('aria-pressed', String(state.shuffle));
      shuffleBtn.textContent = state.shuffle ? '🔀 シャッフルON' : '🔀 シャッフル';
    }
  }

  function buildDeck(focusWordId = null, { reshuffle = false } = {}) {
    const all = loadVocab();
    let filtered = all.filter((w) => {
      if (state.deckFilter === 'all') return true;
      if (state.deckFilter === 'unmastered') return w.srs?.status !== 'mastered';
      return w.pos === state.deckFilter;
    });

    if (state.shuffle) {
      // 既存のシャッフル順は維持し、新しく加わった単語だけランダムに末尾へ追加
      const filteredIds = new Set(filtered.map((w) => w.id));
      const kept = reshuffle ? [] : state.deckIds.filter((id) => filteredIds.has(id));
      const keptSet = new Set(kept);
      const fresh = filtered.filter((w) => !keptSet.has(w.id)).map((w) => w.id);
      for (let i = fresh.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
      }
      state.deckIds = [...kept, ...fresh];
    } else {
      // Prioritize review -> learning -> new -> mastered
      const rank = { review: 0, learning: 1, new: 2, mastered: 3 };
      filtered.sort((a, b) => {
        const ra = rank[a.srs?.status || 'new'] ?? 2;
        const rb = rank[b.srs?.status || 'new'] ?? 2;
        if (ra !== rb) return ra - rb;
        return (a.srs?.nextReviewAt || 0) - (b.srs?.nextReviewAt || 0);
      });
      state.deckIds = filtered.map((w) => w.id);
    }

    if (focusWordId) {
      const idx = state.deckIds.indexOf(focusWordId);
      state.deckIndex = idx >= 0 ? idx : 0;
    } else if (state.deckIndex >= state.deckIds.length) {
      state.deckIndex = 0;
    }
    state.isFlipped = false;
  }

  function getCurrentWord() {
    const id = state.deckIds[state.deckIndex];
    if (!id) return null;
    return loadVocab().find((w) => w.id === id) || null;
  }

  function flipCard() {
    if (!getCurrentWord()) return;
    state.isFlipped = !state.isFlipped;
    play('flip');
    const inner = deckRootEl.querySelector('.flashcard-inner');
    if (inner) {
      inner.classList.toggle('is-flipped', state.isFlipped);
    }
    const flipBtn = deckRootEl.querySelector('#btn-fc-flip');
    if (flipBtn) {
      flipBtn.textContent = state.isFlipped ? '↻ 表面に戻す' : '↻ 裏返して答えを見る';
    }
  }

  const RATING_ORDER = ['again', 'hard', 'good', 'easy'];
  const RATING_META = {
    again: { label: 'もう一度', sound: 'swipeLeft', dir: -1, requeue: 2, toast: 'info' },
    hard: { label: '難しい', sound: 'swipeLeft', dir: -1, requeue: 5, toast: 'info' },
    good: { label: '普通', sound: 'swipeRight', dir: 1, requeue: 0, toast: 'success' },
    easy: { label: '簡単', sound: 'correct', dir: 1, requeue: 0, toast: 'success' }
  };

  function rateCard(wrapEl, rating, word) {
    if (!word || state.isAnimating) return;
    const meta = RATING_META[rating] || RATING_META.good;
    state.isAnimating = true;
    play(meta.sound);
    const updated = updateVocabSrs(word.id, rating);
    onVocabChanged({ animateBadge: false });
    onStatsChanged();
    if (wrapEl) {
      wrapEl.style.transform = `translate3d(${meta.dir * 420}px, -18px, 0) rotate(${meta.dir * 16}deg)`;
      wrapEl.style.opacity = '0';
    }
    showToast(`「${word.lemma}」→ ${meta.label}（${formatIntervalLabel(updated?.srs)}）`, meta.toast);
    setTimeout(() => {
      state.isAnimating = false;
      advanceDeck(meta.requeue);
    }, 210);
  }

  function advanceDeck(requeueOffset = 0) {
    if (state.deckIds.length === 0) {
      renderCards();
      return;
    }

    if (state.deckFilter === 'unmastered' && !requeueOffset) {
      const currentWord = getCurrentWord();
      if (currentWord?.srs?.status === 'mastered') {
        state.deckIds.splice(state.deckIndex, 1);
        if (state.deckIndex >= state.deckIds.length) state.deckIndex = 0;
        state.isFlipped = false;
        updateSummary();
        renderCards();
        return;
      }
    }

    if (requeueOffset > 0 && state.deckIds.length > 1) {
      const [id] = state.deckIds.splice(state.deckIndex, 1);
      const insertAt = Math.min(state.deckIds.length, state.deckIndex + requeueOffset);
      state.deckIds.splice(insertAt, 0, id);
      if (state.deckIndex >= state.deckIds.length) state.deckIndex = 0;
    } else {
      state.deckIndex = (state.deckIndex + 1) % state.deckIds.length;
    }
    state.isFlipped = false;
    updateSummary();
    renderCards();
  }

  async function triggerAiExamples(word) {
    if (!word || state.isGeneratingExamples) return;
    play('swipeUp');
    state.isGeneratingExamples = true;
    state.isFlipped = true;
    renderCards();

    try {
      const examples = await generateExtraExamples(word);
      appendVocabAiExamples(word.id, examples);
      play('correct');
      showToast(`✨「${word.lemma}」のAI例文を${examples.length}つ追加しました`, 'ai');
    } catch (err) {
      if (err.code === 'NO_API_KEY') {
        showToast('Gemini APIキーが未設定です。設定画面で登録してください', 'error');
        navigateTo('settings');
      } else {
        showToast(err.message || 'AI例文の生成に失敗しました', 'error');
      }
    } finally {
      state.isGeneratingExamples = false;
      renderCards();
    }
  }

  function attachFlashcardGestures(wrapEl, word) {
    if (!wrapEl) return;

    let startX = 0;
    let startY = 0;
    let dx = 0;
    let dy = 0;
    let moved = false;
    let dragging = false;
    let pointerId = null;

    const stampRight = wrapEl.querySelector('.stamp-right');
    const stampLeft = wrapEl.querySelector('.stamp-left');

    wrapEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a, input, select, textarea')) return;
      dragging = true;
      moved = false;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      dy = 0;
      wrapEl.classList.add('is-dragging');
      try { wrapEl.setPointerCapture(pointerId); } catch {}
    });

    wrapEl.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== pointerId) return;
      dx = e.clientX - startX;
      dy = e.clientY - startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (absX > 8 || absY > 8) moved = true;
      if (!moved) return;

      const rotate = Math.max(-14, Math.min(14, dx * 0.045));
      wrapEl.style.transform = `translate3d(${dx}px, ${dy * 0.65}px, 0) rotate(${rotate}deg)`;

      if (stampRight) stampRight.style.opacity = dx > 18 && absX >= absY ? Math.min(1, (dx - 18) / 68) : 0;
      if (stampLeft) stampLeft.style.opacity = dx < -18 && absX >= absY ? Math.min(1, (-dx - 18) / 68) : 0;
    });

    function resetDrag() {
      wrapEl.style.transform = '';
      wrapEl.style.opacity = '';
      if (stampRight) stampRight.style.opacity = 0;
      if (stampLeft) stampLeft.style.opacity = 0;
    }

    function finishPointer(e) {
      if (!dragging || (e && e.pointerId !== pointerId)) return;
      dragging = false;
      wrapEl.classList.remove('is-dragging');
      try { wrapEl.releasePointerCapture(pointerId); } catch {}

      if (!moved) {
        resetDrag();
        flipCard();
        return;
      }

      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (dx > 85 && absX >= absY) {
        rateCard(wrapEl, 'good', word);
      } else if (dx < -85 && absX >= absY) {
        rateCard(wrapEl, 'again', word);
      } else {
        resetDrag();
      }
    }

    wrapEl.addEventListener('pointerup', finishPointer);
    wrapEl.addEventListener('pointercancel', () => {
      dragging = false;
      wrapEl.classList.remove('is-dragging');
      resetDrag();
    });
  }

  function renderCards() {
    updateSummary();
    updateDirectionUi();

    const word = getCurrentWord();
    if (!word) {
      deckRootEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🎉</div>
          <h3>${state.deckFilter === 'unmastered' ? '未定着の単語はすべてクリアしました！' : '該当する単語カードがありません'}</h3>
          <p>${state.deckFilter === 'unmastered' ? '素晴らしい進捗です！「すべて」に切り替えて復習するか、文脈パズルから新しい単語をストックしましょう。' : 'フィルタを切り替えるか、「＋ 新規単語を追加」から単語を登録してください。'}</p>
          <div class="form-actions" style="justify-content:center;">
            <button type="button" class="btn btn-primary" id="btn-fc-show-all">すべての単語を表示</button>
            <button type="button" class="btn btn-secondary" id="btn-fc-open-add">＋ 新規単語を追加</button>
          </div>
        </div>
      `;
      deckRootEl.querySelector('#btn-fc-show-all')?.addEventListener('click', () => {
        state.deckFilter = 'all';
        updateDeckFilterPills();
        buildDeck();
        renderCards();
      });
      deckRootEl.querySelector('#btn-fc-open-add')?.addEventListener('click', () => openWordModal());
      return;
    }

    const statusMeta = getStatusMeta(word.srs?.status || 'new');
    const intervalLabel = formatIntervalLabel(word.srs);
    const isRuToJa = state.direction === 'ru-ja';

    const frontCenterHtml = isRuToJa
      ? `
        <div class="fc-main-word ru-text">${escapeHtml(word.lemma)}</div>
        <button type="button" class="speak-btn" data-speak-text="${escapeHtml(word.lemma)}" aria-label="単語の発音を聞く">
          🔊 発音を聞く (ru-RU)
        </button>
        <div class="fc-front-hint">👆 タップで裏返す（意味・変化形・文脈例文）</div>
      `
      : `
        <div class="fc-main-word-ja">${escapeHtml(word.meaning)}</div>
        <div class="pos-pill ${posClassName(word.pos)}">${escapeHtml(word.posLabel)}</div>
        <div class="fc-front-hint">👆 ロシア語の辞書形・変化形を思い出してタップ</div>
      `;

    const aiExamplesHtml = (word.aiExamples && word.aiExamples.length)
      ? `
        <div class="fc-ai-examples">
          <div class="fc-info-label" style="color: var(--ai);">
            <span>✨ AI生成の別例文 (${word.aiExamples.length})</span>
          </div>
          ${word.aiExamples.map((ex) => `
            <div class="fc-ai-example-item">
              <div class="fc-example-row">
                <div>
                  <div class="fc-example-ru ru-text">${escapeHtml(ex.ru)}</div>
                  <div class="fc-example-ja">${escapeHtml(ex.ja)}</div>
                  ${ex.note ? `<div class="fc-ai-note">💡 ${escapeHtml(ex.note)}</div>` : ''}
                </div>
                <button type="button" class="speak-btn speak-btn-icon" data-speak-text="${escapeHtml(ex.ru)}" title="例文を読み上げ" aria-label="AI例文を読み上げ">🔊</button>
              </div>
            </div>
          `).join('')}
        </div>
      `
      : '';

    deckRootEl.innerHTML = `
      <div class="deck-progress-line">
        <span>カード ${state.deckIndex + 1} / ${state.deckIds.length}</span>
        <span>${intervalLabel} ・ 定着回数 ${word.srs?.goodCount || 0}</span>
      </div>

      ${state.isGeneratingExamples ? `<div class="fc-loading-banner"><span class="spinner"></span> Geminiが「${escapeHtml(word.lemma)}」の新しい例文を2つ作成中…</div>` : ''}

      <div class="flashcard-stage">
        ${state.deckIds.length > 1 ? '<div class="flashcard-ghost" aria-hidden="true"></div>' : ''}
        <div class="flashcard-swipe-wrap" id="active-flashcard-wrap">
          <div class="swipe-stamp stamp-right">普通 ✓</div>
          <div class="swipe-stamp stamp-left">もう一度 ↺</div>

          <div class="flashcard-inner${state.isFlipped ? ' is-flipped' : ''}" id="active-flashcard-inner">
            <!-- FRONT FACE -->
            <div class="flashcard-face flashcard-front">
              <div class="fc-top-meta">
                <div class="fc-top-badges">
                  <span class="pos-pill ${posClassName(word.pos)}">${escapeHtml(word.posLabel)}</span>
                  <span class="status-pill ${statusMeta.className}">${statusMeta.label}</span>
                </div>
                <span class="badge">${intervalLabel}</span>
              </div>

              <div class="fc-front-center">
                ${frontCenterHtml}
              </div>
            </div>

            <!-- BACK FACE -->
            <div class="flashcard-face flashcard-back">
              <div class="fc-back-head">
                <div>
                  <div class="fc-back-lemma ru-text">${escapeHtml(word.lemma)}</div>
                  <div class="fc-top-badges" style="margin-top:4px;">
                    <span class="pos-pill ${posClassName(word.pos)}">${escapeHtml(word.posLabel)}</span>
                    <span class="status-pill ${statusMeta.className}">${statusMeta.label}</span>
                  </div>
                </div>
                <button type="button" class="speak-btn" data-speak-text="${escapeHtml(word.lemma)}" aria-label="単語の発音を聞く">🔊 発音</button>
              </div>

              <div class="fc-meaning-block">${escapeHtml(word.meaning)}</div>

              <div class="fc-info-box">
                <div class="fc-info-label">主要変化形・活用</div>
                <div class="fc-forms-text ru-text">${escapeHtml(word.forms || '変化形メモ未設定')}</div>
              </div>

              ${word.contextSentence ? `
                <div class="fc-info-box">
                  <div class="fc-info-label">登録時の文脈例文</div>
                  <div class="fc-example-row">
                    <div>
                      <div class="fc-example-ru ru-text">${escapeHtml(word.contextSentence)}</div>
                      ${word.contextJa ? `<div class="fc-example-ja">${escapeHtml(word.contextJa)}</div>` : ''}
                    </div>
                    <button type="button" class="speak-btn speak-btn-icon" data-speak-text="${escapeHtml(word.contextSentence)}" title="例文を読み上げ" aria-label="文脈例文を読み上げ">🔊</button>
                  </div>
                </div>
              ` : ''}

              ${aiExamplesHtml}
            </div>
          </div>
        </div>
      </div>

      <div class="deck-flip-row">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-fc-flip">${state.isFlipped ? '↻ 表面に戻す' : '↻ 裏返して答えを見る'}</button>
        <button type="button" class="btn btn-ai-outline btn-sm" id="btn-fc-ai" ${state.isGeneratingExamples ? 'disabled' : ''}>${state.isGeneratingExamples ? '<span class="spinner"></span> 生成中…' : '✨ AIで例文を2つ作る'}</button>
      </div>

      <div class="rating-head">
        <span>理解度を評価</span>
        <span class="rating-head-hint">キー 1〜4 ／ ←もう一度・普通→ スワイプ</span>
      </div>
      <div class="rating-controls">
        ${RATING_ORDER.map((r, i) => `
          <button type="button" class="rating-btn rating-${r}" data-rate="${r}" title="キー ${i + 1}">
            <span class="rating-label">${RATING_META[r].label}</span>
            <span class="rating-interval">${previewNextIntervalLabel(word.srs, r)}</span>
          </button>
        `).join('')}
      </div>
    `;

    const wrapEl = deckRootEl.querySelector('#active-flashcard-wrap');

    // Pronunciation buttons inside card
    deckRootEl.querySelectorAll('[data-speak-text]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        play('tap');
        const res = speakRussian(btn.dataset.speakText, loadSettings().speechRate);
        if (!res.supported) showToast('お使いのブラウザは音声読み上げに未対応です', 'info');
      });
    });

    deckRootEl.querySelector('#btn-fc-flip')?.addEventListener('click', flipCard);
    deckRootEl.querySelectorAll('[data-rate]').forEach((btn) => {
      btn.addEventListener('click', () => rateCard(wrapEl, btn.dataset.rate, word));
    });
    deckRootEl.querySelector('#btn-fc-ai')?.addEventListener('click', () => triggerAiExamples(word));

    attachFlashcardGestures(wrapEl, word);
  }

  function renderList() {
    updateSummary();
    const vocab = loadVocab();
    const q = normalizeLemma(state.searchQuery);

    const filtered = vocab.filter((w) => {
      if (state.posFilter !== 'all' && w.pos !== state.posFilter) return false;
      if (state.masteryFilter === 'unmastered' && w.srs?.status === 'mastered') return false;
      if (state.masteryFilter === 'mastered' && w.srs?.status !== 'mastered') return false;
      if (q) {
        const hay = [
          normalizeLemma(w.lemma),
          normalizeLemma(w.forms),
          normalizeLemma(w.contextSentence),
          String(w.meaning || '').toLowerCase(),
          String(w.contextJa || '').toLowerCase(),
          String(w.posLabel || '').toLowerCase()
        ].join(' ');
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    listMetaEl.textContent = `${filtered.length}語を表示中（全${vocab.length}語）`;

    if (!filtered.length) {
      listGridEl.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-state-icon">🔎</div>
          <h3>一致する単語が見つかりませんでした</h3>
          <p>検索キーワードや品詞・習熟度フィルタを変更してみてください。</p>
        </div>
      `;
      return;
    }

    listGridEl.innerHTML = filtered
      .map((w) => {
        const statusMeta = getStatusMeta(w.srs?.status || 'new');
        const aiCount = Array.isArray(w.aiExamples) ? w.aiExamples.length : 0;
        return `
          <article class="vocab-row-card" data-word-id="${escapeHtml(w.id)}">
            <div class="vrow-top">
              <div>
                <div class="vrow-lemma ru-text">${escapeHtml(w.lemma)}</div>
                <div class="vrow-meaning">${escapeHtml(w.meaning)}</div>
                <div class="vrow-badges">
                  <span class="pos-pill ${posClassName(w.pos)}">${escapeHtml(w.posLabel)}</span>
                  <span class="status-pill ${statusMeta.className}">${statusMeta.label}</span>
                  ${aiCount > 0 ? `<span class="badge badge-ai">✨ AI例文×${aiCount}</span>` : ''}
                </div>
              </div>
              <button type="button" class="speak-btn speak-btn-icon" data-list-speak="${escapeHtml(w.lemma)}" title="発音を聞く" aria-label="${escapeHtml(w.lemma)}を発音">🔊</button>
            </div>

            ${w.forms ? `<div class="vrow-forms ru-text">${escapeHtml(w.forms)}</div>` : ''}

            ${w.contextSentence ? `
              <div class="vrow-example">
                <div class="vrow-example-ru ru-text">${escapeHtml(w.contextSentence)}</div>
                ${w.contextJa ? `<div>${escapeHtml(w.contextJa)}</div>` : ''}
              </div>
            ` : ''}

            <div class="vrow-footer">
              <span class="vrow-srs-text">${formatIntervalLabel(w.srs)}</span>
              <div class="vrow-actions">
                <button type="button" class="btn btn-ghost btn-xs" data-list-drill="${escapeHtml(w.id)}">カード復習</button>
                <button type="button" class="btn btn-ghost btn-xs" data-list-edit="${escapeHtml(w.id)}">編集</button>
                <button type="button" class="btn btn-danger-outline btn-xs" data-list-delete="${escapeHtml(w.id)}">削除</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    listGridEl.querySelectorAll('[data-list-speak]').forEach((btn) => {
      btn.addEventListener('click', () => {
        play('tap');
        speakRussian(btn.dataset.listSpeak, loadSettings().speechRate);
      });
    });

    listGridEl.querySelectorAll('[data-list-drill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        play('tap');
        state.deckFilter = 'all';
        updateDeckFilterPills();
        setMode('cards', btn.dataset.listDrill);
      });
    });

    listGridEl.querySelectorAll('[data-list-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = loadVocab().find((item) => item.id === btn.dataset.listEdit);
        if (w) openWordModal(w);
      });
    });

    listGridEl.querySelectorAll('[data-list-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = loadVocab().find((item) => item.id === btn.dataset.listDelete);
        if (!w) return;
        play('remove');
        deleteVocabWord(w.id);
        onVocabChanged({ animateBadge: false });
        showToast(`「${w.lemma}」を単語帳から削除しました`, 'info');
        refresh();
      });
    });
  }

  function setMode(nextMode, focusWordId = null) {
    state.mode = nextMode;
    modeCardsBtn.classList.toggle('is-active', nextMode === 'cards');
    modeListBtn.classList.toggle('is-active', nextMode === 'list');
    cardsPanelEl.classList.toggle('is-hidden', nextMode !== 'cards');
    listPanelEl.classList.toggle('is-hidden', nextMode !== 'list');
    updateDirectionUi();

    if (nextMode === 'cards') {
      buildDeck(focusWordId);
      renderCards();
    } else {
      renderList();
    }
  }

  function updateDeckFilterPills() {
    deckFilterRowEl.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.deckfilter === state.deckFilter);
    });
  }

  // --- Add / Edit Word Modal with AI Auto-Complete ---

  function openWordModal(existingWord = null) {
    play('tap');
    aiWordStatusEl.textContent = '';
    aiWordStatusEl.className = 'inline-status';
    wordFormEl.classList.remove('is-filled-flash');

    if (existingWord) {
      wordModalTitleEl.textContent = '単語カードを編集';
      submitWordBtn.textContent = '変更を保存';
      aiWordInputEl.value = existingWord.lemma || '';
      fieldIdEl.value = existingWord.id || '';
      fieldLemmaEl.value = existingWord.lemma || '';
      fieldMeaningEl.value = existingWord.meaning || '';
      fieldPosEl.value = existingWord.pos || 'noun';
      fieldPosLabelEl.value = existingWord.posLabel || '';
      fieldFormsEl.value = existingWord.forms || '';
      fieldSentenceEl.value = existingWord.contextSentence || '';
      fieldSentenceJaEl.value = existingWord.contextJa || '';
    } else {
      wordModalTitleEl.textContent = '新規単語を追加';
      submitWordBtn.textContent = '単語帳に登録';
      wordFormEl.reset();
      fieldIdEl.value = '';
      aiWordInputEl.value = '';
      fieldPosEl.value = 'noun';
    }

    wordModalEl.classList.remove('is-hidden');
    setTimeout(() => aiWordInputEl.focus(), 60);
  }

  btnAiAutocomplete.addEventListener('click', async () => {
    const raw = aiWordInputEl.value.trim() || fieldLemmaEl.value.trim();
    if (!raw) {
      aiWordStatusEl.className = 'inline-status is-error';
      aiWordStatusEl.textContent = 'ロシア語の単語を1語入力してください（例: кни́гу, чита́ют）';
      aiWordInputEl.focus();
      return;
    }

    play('swipeUp');
    btnAiAutocomplete.disabled = true;
    aiWordStatusEl.className = 'inline-status is-info';
    aiWordStatusEl.innerHTML = '<span class="spinner"></span> Geminiが原型・アクセント・変化形・例文を解析中…';

    try {
      const data = await autoCompleteWordCard(raw);
      fieldLemmaEl.value = data.lemma || raw;
      fieldMeaningEl.value = data.meaning || '';
      fieldPosEl.value = ['noun', 'verb', 'adj', 'other'].includes(data.pos) ? data.pos : 'other';
      fieldPosLabelEl.value = data.posLabel || '';
      fieldFormsEl.value = data.forms || '';
      fieldSentenceEl.value = data.contextSentence || '';
      fieldSentenceJaEl.value = data.contextJa || '';

      wordFormEl.classList.add('is-filled-flash');
      setTimeout(() => wordFormEl.classList.remove('is-filled-flash'), 900);

      aiWordStatusEl.className = 'inline-status is-success';
      aiWordStatusEl.textContent = `✓ 「${data.lemma}」を自動補完しました。内容を確認して登録できます。`;
      play('correct');
    } catch (err) {
      aiWordStatusEl.className = 'inline-status is-error';
      aiWordStatusEl.textContent = err.message || '自動補完に失敗しました。';
      if (err.code === 'NO_API_KEY') {
        showToast('設定画面からGemini APIキーを登録してください', 'error');
      }
    } finally {
      btnAiAutocomplete.disabled = false;
    }
  });

  wordFormEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const lemma = fieldLemmaEl.value.trim();
    const meaning = fieldMeaningEl.value.trim();
    if (!lemma || !meaning) {
      showToast('辞書形と日本語訳は必須です', 'error');
      return;
    }

    const { word, isNew } = upsertVocabWord({
      id: fieldIdEl.value || undefined,
      lemma,
      meaning,
      pos: fieldPosEl.value,
      posLabel: fieldPosLabelEl.value.trim() || undefined,
      forms: fieldFormsEl.value.trim(),
      contextSentence: fieldSentenceEl.value.trim(),
      contextJa: fieldSentenceJaEl.value.trim()
    });

    play('stock');
    wordModalEl.classList.add('is-hidden');
    onVocabChanged({ animateBadge: isNew });
    showToast(isNew ? `「${word.lemma}」をマイ単語帳に登録しました` : `「${word.lemma}」を更新しました`, 'success');
    refresh(word.id);
  });

  // --- Toolbar & Filter Event Listeners ---

  openAddWordBtn.addEventListener('click', () => openWordModal());

  modeCardsBtn.addEventListener('click', () => {
    play('tap');
    setMode('cards');
  });

  modeListBtn.addEventListener('click', () => {
    play('tap');
    setMode('list');
  });

  directionBtn.addEventListener('click', () => {
    play('tap');
    state.direction = state.direction === 'ru-ja' ? 'ja-ru' : 'ru-ja';
    saveSettings({ vocabDirection: state.direction });
    state.isFlipped = false;
    renderCards();
  });

  shuffleBtn?.addEventListener('click', () => {
    play('flip');
    state.shuffle = !state.shuffle;
    saveSettings({ vocabShuffle: state.shuffle });
    state.deckIndex = 0;
    buildDeck(null, { reshuffle: true });
    renderCards();
    showToast(state.shuffle ? '🔀 カードをランダムにシャッフルしました' : '優先度順（もう一度 → 学習中 → 未学習）に戻しました', 'info');
  });

  deckFilterRowEl.addEventListener('click', (e) => {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    play('tap');
    state.deckFilter = pill.dataset.deckfilter;
    updateDeckFilterPills();
    buildDeck(null, { reshuffle: true });
    renderCards();
  });

  searchInputEl.addEventListener('input', () => {
    state.searchQuery = searchInputEl.value;
    renderList();
  });

  posFiltersEl.addEventListener('click', (e) => {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    play('tap');
    state.posFilter = pill.dataset.pos;
    posFiltersEl.querySelectorAll('.filter-pill').forEach((b) => b.classList.toggle('is-active', b === pill));
    renderList();
  });

  masteryFiltersEl.addEventListener('click', (e) => {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    play('tap');
    state.masteryFilter = pill.dataset.mastery;
    masteryFiltersEl.querySelectorAll('.filter-pill').forEach((b) => b.classList.toggle('is-active', b === pill));
    renderList();
  });

  // Keyboard shortcuts when Vocab Card mode is active
  document.addEventListener('keydown', (e) => {
    const vocabView = document.getElementById('view-vocab');
    if (!vocabView.classList.contains('is-active') || state.mode !== 'cards') return;
    if (document.querySelector('.modal-backdrop:not(.is-hidden)')) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    const word = getCurrentWord();
    if (!word) return;
    const wrapEl = deckRootEl.querySelector('#active-flashcard-wrap');

    if (e.code === 'Space') {
      e.preventDefault();
      flipCard();
    } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'].includes(e.code)) {
      e.preventDefault();
      rateCard(wrapEl, RATING_ORDER[Number(e.code.slice(-1)) - 1], word);
    } else if (e.code === 'ArrowRight') {
      e.preventDefault();
      rateCard(wrapEl, 'good', word);
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault();
      rateCard(wrapEl, 'again', word);
    } else if (e.key.toLowerCase() === 's') {
      speakRussian(word.lemma, loadSettings().speechRate);
    }
  });

  function refresh(focusWordId = null) {
    updateSummary();
    if (state.mode === 'cards') {
      buildDeck(focusWordId);
      renderCards();
    } else {
      renderList();
    }
  }

  return {
    init() {
      updateDirectionUi();
      buildDeck();
      renderCards();
    },
    refresh,
    openWordModal,
    jumpToWordCard(wordId) {
      state.deckFilter = 'all';
      updateDeckFilterPills();
      setMode('cards', wordId);
    }
  };
}
