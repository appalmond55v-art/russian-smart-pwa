// Context Puzzle Exercise Controller — Tile Assembly, Swipe SRS, AI Related Questions & One-Tap Word Stocking

import { playHapticSound, speakRussian } from './sound.js';
import {
  addCustomQuestion,
  findVocabByLemma,
  formatIntervalLabel,
  getStatusMeta,
  loadCustomQuestions,
  loadQuestionSrs,
  loadSettings,
  normalizeLemma,
  updateQuestionSrs,
  upsertVocabWord
} from './storage.js';
import { generateRelatedPuzzle } from './gemini.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shuffleDeterministic(arr, seedStr) {
  const copy = [...arr];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createPuzzleController({ getBaseQuestions, onVocabChanged, onStatsChanged, showToast, openWordDetail, navigateTo }) {
  const stageEl = document.getElementById('puzzle-stage');
  const filterBarEl = document.getElementById('puzzle-filter-bar');
  const aiModalEl = document.getElementById('modal-ai-question');
  const aiTopicEl = document.getElementById('aiq-topic');
  const aiLevelEl = document.getElementById('aiq-level');
  const aiStatusEl = document.getElementById('aiq-status');
  const btnOpenAiModal = document.getElementById('btn-open-ai-question');
  const btnGenerateAiQ = document.getElementById('btn-generate-ai-question');

  const state = {
    filter: 'all',
    queue: [],
    currentIndex: 0,
    filled: [],       // array of { tileIndex, text } | null per blank
    activeSlot: 0,
    showHints: false,
    answered: false,
    isCorrect: false,
    isGeneratingAi: false
  };

  function getAllQuestions() {
    return [...loadCustomQuestions(), ...getBaseQuestions()];
  }

  function buildQueue(keepQuestionId = null) {
    const all = getAllQuestions();
    const srsMap = loadQuestionSrs();
    const now = Date.now();

    let filtered = all.filter((q) => {
      if (state.filter === 'all') return true;
      if (state.filter === 'custom') return Boolean(q.isCustom);
      if (state.filter === 'cases') return q.categoryKey === 'cases';
      if (state.filter === 'verbs') return q.categoryKey === 'verbs';
      if (state.filter === 'due') {
        const s = srsMap[q.id];
        return !s || s.status === 'review' || s.status === 'new' || (s.nextReviewAt || 0) <= now;
      }
      return true;
    });

    if (state.filter === 'due') {
      filtered.sort((a, b) => {
        const sa = srsMap[a.id];
        const sb = srsMap[b.id];
        const pa = sa?.status === 'review' ? 0 : !sa ? 1 : 2;
        const pb = sb?.status === 'review' ? 0 : !sb ? 1 : 2;
        return pa - pb;
      });
    }

    state.queue = filtered;
    if (keepQuestionId) {
      const idx = filtered.findIndex((q) => q.id === keepQuestionId);
      state.currentIndex = idx >= 0 ? idx : 0;
    } else if (state.currentIndex >= filtered.length) {
      state.currentIndex = 0;
    }
    resetQuestionDraft();
  }

  function currentQuestion() {
    return state.queue[state.currentIndex] || null;
  }

  function resetQuestionDraft() {
    const q = currentQuestion();
    const blankCount = q ? q.blanks.length : 0;
    state.filled = Array(blankCount).fill(null);
    state.activeSlot = 0;
    state.showHints = false;
    state.answered = false;
    state.isCorrect = false;
  }

  function play(soundKind) {
    playHapticSound(soundKind, loadSettings().soundEnabled);
  }

  function handleWordChipClick(wordData, question) {
    const existing = findVocabByLemma(wordData.lemma);
    if (existing) {
      play('tap');
      openWordDetail(existing);
      return;
    }

    const { word } = upsertVocabWord({
      lemma: wordData.lemma,
      meaning: wordData.meaning,
      pos: wordData.pos,
      posLabel: wordData.posLabel,
      forms: wordData.forms,
      contextSentence: question.fullSentence,
      contextJa: question.promptJa,
      sourceQuestionId: question.id
    });

    play('stock');
    onVocabChanged({ animateBadge: true });
    showToast(`「${word.lemma}」をマイ単語帳に追加しました`, 'success');
    render();
  }

  function renderWordChip(wordData, { compact = false } = {}) {
    const stocked = Boolean(findVocabByLemma(wordData.lemma));
    const cls = `word-chip${compact ? ' word-chip-sm' : ''}${stocked ? ' is-stocked' : ''}`;
    const icon = stocked ? '✓' : '＋';
    const actionLabel = stocked ? '登録済（タップで詳細）' : 'タップで単語帳に追加';

    if (compact) {
      return `
        <button type="button" class="${cls}" data-stock-lemma="${escapeHtml(wordData.lemma)}" title="${actionLabel}">
          <span class="word-chip-icon" aria-hidden="true">${icon}</span>
          <span class="word-chip-lemma">${escapeHtml(wordData.lemma)}</span>
          <span class="word-chip-pos">${escapeHtml(wordData.posLabel || '')}</span>
        </button>
      `;
    }

    return `
      <button type="button" class="${cls}" data-stock-lemma="${escapeHtml(wordData.lemma)}" title="${actionLabel}">
        <span class="word-chip-icon" aria-hidden="true">${icon}</span>
        <span class="word-chip-body">
          <span class="word-chip-top">
            <span class="word-chip-lemma">${escapeHtml(wordData.lemma)}</span>
            <span class="word-chip-pos">${escapeHtml(wordData.posLabel || '')}</span>
          </span>
          <span class="word-chip-sub">${escapeHtml(wordData.meaning)}${wordData.forms ? ` ・ ${escapeHtml(wordData.forms)}` : ''}</span>
        </span>
      </button>
    `;
  }

  function attachSwipeHandlers(cardEl, q) {
    if (!state.answered || !cardEl) return;

    let startX = 0;
    let startY = 0;
    let dx = 0;
    let dy = 0;
    let dragging = false;
    let pointerId = null;

    const stampRight = cardEl.querySelector('.stamp-right');
    const stampLeft = cardEl.querySelector('.stamp-left');

    cardEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a, input, select, textarea')) return;
      dragging = true;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      dy = 0;
      cardEl.classList.add('is-dragging');
      try { cardEl.setPointerCapture(pointerId); } catch {}
    });

    cardEl.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== pointerId) return;
      dx = e.clientX - startX;
      dy = e.clientY - startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (absX < 8 && absY < 8) return;

      const rotate = Math.max(-12, Math.min(12, dx * 0.04));
      cardEl.style.transform = `translate3d(${dx}px, ${dy * 0.55}px, 0) rotate(${rotate}deg)`;

      if (stampRight) stampRight.style.opacity = dx > 20 && absX >= absY ? Math.min(1, (dx - 20) / 70) : 0;
      if (stampLeft) stampLeft.style.opacity = dx < -20 && absX >= absY ? Math.min(1, (-dx - 20) / 70) : 0;
    });

    function endDrag(e) {
      if (!dragging || (e && e.pointerId !== pointerId)) return;
      dragging = false;
      cardEl.classList.remove('is-dragging');
      try { cardEl.releasePointerCapture(pointerId); } catch {}

      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (dx > 92 && absX >= absY) {
        commitSwipe(cardEl, 'right', q);
      } else if (dx < -92 && absX >= absY) {
        commitSwipe(cardEl, 'left', q);
      } else {
        resetCardTransform(cardEl, stampRight, stampLeft);
      }
    }

    cardEl.addEventListener('pointerup', endDrag);
    cardEl.addEventListener('pointercancel', endDrag);
  }

  function resetCardTransform(cardEl, stampRight, stampLeft, stampUp) {
    cardEl.style.transform = '';
    cardEl.style.opacity = '';
    if (stampRight) stampRight.style.opacity = 0;
    if (stampLeft) stampLeft.style.opacity = 0;
    if (stampUp) stampUp.style.opacity = 0;
  }

  function commitSwipe(cardEl, direction, q) {
    if (direction === 'right') {
      play('swipeRight');
      updateQuestionSrs(q.id, 'good');
      onStatsChanged();
      if (cardEl) {
        cardEl.style.transform = 'translate3d(420px, -18px, 0) rotate(14deg)';
        cardEl.style.opacity = '0';
      }
      showToast('定着として記録しました（SRS間隔延長）', 'success');
      setTimeout(() => advanceQuestion(false), 210);
    } else if (direction === 'left') {
      play('swipeLeft');
      updateQuestionSrs(q.id, 'again');
      onStatsChanged();
      if (cardEl) {
        cardEl.style.transform = 'translate3d(-420px, -18px, 0) rotate(-14deg)';
        cardEl.style.opacity = '0';
      }
      showToast('要復習にマークしました（後でもう一度出題）', 'info');
      setTimeout(() => advanceQuestion(true), 210);
    }
  }

  function advanceQuestion(requeueCurrent) {
    if (requeueCurrent && state.queue.length > 1) {
      const [item] = state.queue.splice(state.currentIndex, 1);
      const insertAt = Math.min(state.queue.length, state.currentIndex + 2);
      state.queue.splice(insertAt, 0, item);
      if (state.currentIndex >= state.queue.length) state.currentIndex = 0;
    } else {
      state.currentIndex = (state.currentIndex + 1) % Math.max(1, state.queue.length);
    }
    resetQuestionDraft();
    render();
  }

  async function triggerAiFollowUp(q) {
    if (state.isGeneratingAi) return;
    play('swipeUp');
    state.isGeneratingAi = true;
    render();
    try {
      const generated = await generateRelatedPuzzle({
        category: q.category,
        level: q.level,
        referenceSentence: q.fullSentence
      });
      const saved = addCustomQuestion(generated);
      state.filter = 'all';
      updateFilterPills();
      buildQueue(saved.id);
      showToast('✨ AIが新しい類題を作成しました！', 'ai');
    } catch (err) {
      if (err.code === 'NO_API_KEY') {
        showToast('Gemini APIキーを設定画面から登録してください', 'error');
        navigateTo('settings');
      } else {
        showToast(err.message || 'AI類題の生成に失敗しました', 'error');
      }
    } finally {
      state.isGeneratingAi = false;
      render();
    }
  }

  function placeTile(tileIndex, text) {
    if (state.answered) return;
    let targetSlot = state.activeSlot;
    if (state.filled[targetSlot] !== null) {
      const nextEmpty = state.filled.findIndex((f) => f === null);
      if (nextEmpty < 0) return;
      targetSlot = nextEmpty;
    }
    state.filled[targetSlot] = { tileIndex, text };
    const nextEmpty = state.filled.findIndex((f) => f === null);
    state.activeSlot = nextEmpty >= 0 ? nextEmpty : targetSlot;
    play('place');
    render();
  }

  function clearSlot(slotIndex) {
    if (state.answered) return;
    if (state.filled[slotIndex] !== null) {
      state.filled[slotIndex] = null;
      state.activeSlot = slotIndex;
      play('remove');
    } else {
      state.activeSlot = slotIndex;
      play('tap');
    }
    render();
  }

  function checkAnswer() {
    const q = currentQuestion();
    if (!q || state.answered) return;
    const allFilled = state.filled.every((f) => f !== null);
    if (!allFilled) return;

    const ok = q.blanks.every((b, idx) => normalizeLemma(state.filled[idx]?.text) === normalizeLemma(b.answer));
    state.answered = true;
    state.isCorrect = ok;
    play(ok ? 'correct' : 'wrong');
    render();
  }

  function lookupDistractorReason(q, chosenText) {
    const map = q?.distractorReasons;
    if (!map || typeof map !== 'object' || !chosenText) return '';
    if (typeof map[chosenText] === 'string' && map[chosenText].trim()) {
      return map[chosenText].trim();
    }
    const targetNorm = normalizeLemma(chosenText);
    for (const [key, val] of Object.entries(map)) {
      if (normalizeLemma(key) === targetNorm && typeof val === 'string' && val.trim()) {
        return val.trim();
      }
    }
    return '';
  }

  function buildDistractorCalloutHtml(q) {
    if (state.isCorrect) return '';
    const items = [];
    q.blanks.forEach((blank, idx) => {
      const chosen = state.filled[idx]?.text;
      if (!chosen || normalizeLemma(chosen) === normalizeLemma(blank.answer)) return;
      const reason = lookupDistractorReason(q, chosen);
      if (!reason) return;
      items.push({ blankIndex: idx + 1, chosen, reason });
    });
    if (!items.length) return '';

    return `
      <div class="distractor-callout" id="puzzle-distractor-callout" role="note">
        <div class="distractor-callout-title">⚠️ 選んだ選択肢が合わない理由</div>
        <ul class="distractor-callout-list">
          ${items.map((item) => `
            <li>
              <span class="distractor-chip ru-text">${escapeHtml(item.chosen)}</span>
              <span class="distractor-reason">${escapeHtml(item.reason)}</span>
            </li>
          `).join('')}
        </ul>
      </div>
    `;
  }

  function render() {
    const q = currentQuestion();
    if (!q) {
      stageEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🧩</div>
          <h3>このフィルタに該当する問題がありません</h3>
          <p>${state.filter === 'custom' ? '「✨ AI問題を追加」ボタンまたは解説画面の上スワイプでAI問題を作成できます。' : 'フィルタを「すべて」に戻して演習を続けましょう。'}</p>
          <button type="button" class="btn btn-primary" id="btn-puzzle-reset-filter">すべての問題を表示</button>
        </div>
      `;
      stageEl.querySelector('#btn-puzzle-reset-filter')?.addEventListener('click', () => {
        state.filter = 'all';
        updateFilterPills();
        buildQueue();
        render();
      });
      return;
    }

    const srsMap = loadQuestionSrs();
    const srs = srsMap[q.id];
    const statusMeta = getStatusMeta(srs?.status || 'new');
    const shuffledTiles = shuffleDeterministic(q.tiles, q.id);
    const usedTileIndexes = new Set(state.filled.filter(Boolean).map((f) => f.tileIndex));
    const allFilled = state.filled.every((f) => f !== null);

    // Build sentence with interactive blank slots
    let blankIdx = 0;
    const sentenceHtml = q.sentenceParts
      .map((part) => {
        if (part !== null) return escapeHtml(part);
        const i = blankIdx++;
        const filledItem = state.filled[i];
        const blankDef = q.blanks[i];
        let slotClass = 'puzzle-slot';
        let displayHtml = state.showHints
          ? `<span class="slot-hint-text">${escapeHtml(blankDef.hint)}</span>`
          : `<span class="slot-hint-text">空欄 ${i + 1}</span>`;

        if (filledItem) {
          displayHtml = escapeHtml(filledItem.text);
          if (state.answered) {
            const matched = normalizeLemma(filledItem.text) === normalizeLemma(blankDef.answer);
            slotClass += matched ? ' is-correct' : ' is-wrong';
          } else {
            slotClass += ' is-filled';
          }
        } else if (!state.answered && i === state.activeSlot) {
          slotClass += ' is-active-slot';
        }

        return `<button type="button" class="${slotClass}" data-slot-index="${i}" ${state.answered ? 'disabled' : ''}>${displayHtml}</button>`;
      })
      .join('');

    // Non-spoiler key words shown directly in the prompt phase
    const promptWords = (q.words || []).filter((w) => w.showInPrompt);
    const promptWordsHtml = !state.answered && promptWords.length
      ? `
        <div class="prompt-words-strip">
          <span class="prompt-words-label">問題文の重要語:</span>
          ${promptWords.map((w) => renderWordChip(w, { compact: true })).join('')}
        </div>
      `
      : '';

    const tilesHtml = shuffledTiles
      .map((tile, idx) => {
        const isUsed = usedTileIndexes.has(idx);
        return `<button type="button" class="puzzle-tile${isUsed ? ' is-used' : ''}" data-tile-index="${idx}" data-tile-text="${escapeHtml(tile)}" ${state.answered || isUsed ? 'disabled' : ''}>${escapeHtml(tile)}</button>`;
      })
      .join('');

    const distractorCalloutHtml = state.answered ? buildDistractorCalloutHtml(q) : '';

    const explanationHtml = state.answered
      ? `
        <div class="explanation-panel" id="puzzle-explanation-panel">
          <div class="result-banner ${state.isCorrect ? 'is-correct' : 'is-wrong'}">
            <span>${state.isCorrect ? '✓ 正解！自然なロシア語文が完成しました' : `✕ 惜しい！正解は「${q.blanks.map((b) => b.answer).join(' / ')}」です`}</span>
            <span class="badge">${formatIntervalLabel(srs)}</span>
          </div>

          ${distractorCalloutHtml}

          <div class="full-sentence-reveal">
            <span class="full-sentence-ru ru-text">${escapeHtml(q.fullSentence)}</span>
            <button type="button" class="speak-btn" id="btn-speak-answer" aria-label="解答文を音声読み上げ">
              🔊 発音
            </button>
          </div>

          <p class="explanation-text">${escapeHtml(q.explanation)}</p>

          <div class="word-stock-section" id="puzzle-word-stock-section">
            <div class="word-stock-head">
              <span class="word-stock-title">📌 この問題の主要単語（ワンタップで単語帳へ）</span>
              <span class="word-stock-hint">辞書形・変化形・例文を自動保存</span>
            </div>
            <div class="word-chip-list">
              ${(q.words || []).map((w) => renderWordChip(w)).join('')}
            </div>
          </div>

          ${state.isGeneratingAi ? `<div class="fc-loading-banner"><span class="spinner"></span> Geminiが類題を作成中…</div>` : ''}

          <div class="swipe-guide">
            <span>← 左スワイプ: 要復習</span>
            <span>右スワイプ: 定着 →</span>
          </div>
          <div class="swipe-controls">
            <button type="button" class="swipe-btn swipe-btn-left" id="btn-puzzle-again">← 要復習</button>
            <button type="button" class="swipe-btn swipe-btn-up" id="btn-puzzle-ai" ${state.isGeneratingAi ? 'disabled' : ''}>✨ AI類題</button>
            <button type="button" class="swipe-btn swipe-btn-right" id="btn-puzzle-good">定着・次へ →</button>
          </div>
        </div>
      `
      : `
        <div class="tile-bank" id="puzzle-tile-bank">${tilesHtml}</div>
        <div class="puzzle-actions">
          <div class="puzzle-actions-left">
            <button type="button" class="btn btn-ghost btn-sm" id="btn-puzzle-hint">${state.showHints ? 'ヒントを隠す' : '💡 ヒント'}</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-puzzle-clear">やり直す</button>
          </div>
          <button type="button" class="btn btn-primary" id="btn-puzzle-check" ${allFilled ? '' : 'disabled'}>判定する</button>
        </div>
      `;

    stageEl.innerHTML = `
      <article class="puzzle-card${state.answered ? ' is-swipeable' : ''}" id="active-puzzle-card">
        <div class="swipe-stamp stamp-right">定着 ✓</div>
        <div class="swipe-stamp stamp-left">要復習 ↺</div>

        <div class="puzzle-meta-row">
          <div class="puzzle-meta-left">
            <span class="puzzle-counter">${state.currentIndex + 1} / ${state.queue.length}</span>
            <span class="badge badge-primary">${escapeHtml(q.level || 'A2')}</span>
            <span class="pos-pill">${escapeHtml(q.category)}</span>
            ${q.isCustom ? '<span class="badge badge-ai">✨ AI生成</span>' : ''}
            <span class="status-pill ${statusMeta.className}">${statusMeta.label}</span>
          </div>
          <button type="button" class="speak-btn speak-btn-icon" id="btn-speak-prompt" title="ロシア語を読み上げる" aria-label="ロシア語を読み上げる">🔊</button>
        </div>

        <p class="puzzle-prompt-ja">${escapeHtml(q.promptJa)}</p>

        <div class="sentence-box ru-text">${sentenceHtml}</div>

        ${promptWordsHtml}
        ${explanationHtml}
      </article>
    `;

    const cardEl = stageEl.querySelector('#active-puzzle-card');

    // Bind slot buttons
    stageEl.querySelectorAll('[data-slot-index]').forEach((btn) => {
      btn.addEventListener('click', () => clearSlot(Number(btn.dataset.slotIndex)));
    });

    // Bind tile buttons
    stageEl.querySelectorAll('[data-tile-index]').forEach((btn) => {
      btn.addEventListener('click', () => placeTile(Number(btn.dataset.tileIndex), btn.dataset.tileText));
    });

    // Bind word chips (both prompt & explanation)
    stageEl.querySelectorAll('[data-stock-lemma]').forEach((chip) => {
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetLemma = chip.dataset.stockLemma;
        const wordObj = (q.words || []).find((w) => w.lemma === targetLemma);
        if (wordObj) handleWordChipClick(wordObj, q);
      });
    });

    // Prompt speaker (speaks full sentence after answering, or clean preview before)
    stageEl.querySelector('#btn-speak-prompt')?.addEventListener('click', (e) => {
      e.stopPropagation();
      play('tap');
      const rate = loadSettings().speechRate;
      const toSpeak = state.answered ? q.fullSentence : q.fullSentence;
      const res = speakRussian(toSpeak, rate);
      if (!res.supported) showToast('お使いのブラウザは音声読み上げに未対応です', 'info');
    });

    stageEl.querySelector('#btn-speak-answer')?.addEventListener('click', (e) => {
      e.stopPropagation();
      play('tap');
      speakRussian(q.fullSentence, loadSettings().speechRate);
    });

    stageEl.querySelector('#btn-puzzle-hint')?.addEventListener('click', () => {
      play('tap');
      state.showHints = !state.showHints;
      render();
    });

    stageEl.querySelector('#btn-puzzle-clear')?.addEventListener('click', () => {
      play('remove');
      state.filled = Array(q.blanks.length).fill(null);
      state.activeSlot = 0;
      render();
    });

    stageEl.querySelector('#btn-puzzle-check')?.addEventListener('click', checkAnswer);

    stageEl.querySelector('#btn-puzzle-again')?.addEventListener('click', () => commitSwipe(cardEl, 'left', q));
    stageEl.querySelector('#btn-puzzle-good')?.addEventListener('click', () => commitSwipe(cardEl, 'right', q));
    stageEl.querySelector('#btn-puzzle-ai')?.addEventListener('click', () => triggerAiFollowUp(q));

    attachSwipeHandlers(cardEl, q);
  }

  function updateFilterPills() {
    filterBarEl.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.pfilter === state.filter);
    });
  }

  // Filter click listeners
  filterBarEl.addEventListener('click', (e) => {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    play('tap');
    state.filter = pill.dataset.pfilter;
    updateFilterPills();
    buildQueue();
    render();
  });

  // AI New Question Modal
  btnOpenAiModal.addEventListener('click', () => {
    play('tap');
    aiStatusEl.textContent = '';
    aiStatusEl.className = 'inline-status';
    aiModalEl.classList.remove('is-hidden');
  });

  btnGenerateAiQ.addEventListener('click', async () => {
    const topic = aiTopicEl.value.trim() || '格変化・動詞活用';
    const level = aiLevelEl.value || 'A2';
    btnGenerateAiQ.disabled = true;
    aiStatusEl.className = 'inline-status is-info';
    aiStatusEl.innerHTML = '<span class="spinner"></span> Gemini APIで問題を生成中…';

    try {
      const generated = await generateRelatedPuzzle({ category: topic, level });
      const saved = addCustomQuestion(generated);
      aiModalEl.classList.add('is-hidden');
      state.filter = 'all';
      updateFilterPills();
      buildQueue(saved.id);
      render();
      play('correct');
      showToast('✨ AIパズル問題を追加しました！', 'ai');
    } catch (err) {
      aiStatusEl.className = 'inline-status is-error';
      aiStatusEl.textContent = err.message || '生成に失敗しました。';
      if (err.code === 'NO_API_KEY') {
        showToast('設定画面からGemini APIキーを登録してください', 'error');
      }
    } finally {
      btnGenerateAiQ.disabled = false;
    }
  });

  return {
    init() {
      buildQueue();
      render();
    },
    refresh() {
      const currId = currentQuestion()?.id || null;
      buildQueue(currId);
      render();
    },
    refreshStockChipsOnly() {
      render();
    }
  };
}
