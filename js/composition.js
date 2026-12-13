// AI Russian Composition Practice Controller
// 3 Modes: Theme Prompt (AI) / My Vocab Linked / Free 1-Sentence Diary + Structured Gemini Grading

import { playHapticSound, speakRussian } from './sound.js';
import {
  appendVocabAiExamples,
  findVocabByLemma,
  loadSettings,
  loadVocab,
  recordActivity,
  upsertVocabWord
} from './storage.js';
import { generateCompositionPrompt, gradeRussianComposition } from './gemini.js';

const COMP_HISTORY_KEY = 'rl_comp_history_v1';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(COMP_HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveHistory(list) {
  localStorage.setItem(COMP_HISTORY_KEY, JSON.stringify(list.slice(0, 6)));
}

// Built-in starter prompts per theme so the screen is immediately ready even before the first AI prompt call
const STARTER_PROMPTS = {
  'すべて': {
    promptJa: '私は毎朝、駅の近くのカフェで熱いコーヒーを飲みます。',
    targetGrammar: '前置格（場所）＋ 対格',
    hintLemmas: [
      { lemma: 'у́тро', meaning: '朝', posLabel: '名・中' },
      { lemma: 'пить', meaning: '飲む', posLabel: '動・不完' },
      { lemma: 'горя́чий', meaning: '熱い', posLabel: '形' },
      { lemma: 'ко́фе', meaning: 'コーヒー', posLabel: '名・男' }
    ]
  },
  '格変化の練習': {
    promptJa: '昨日、私は自分の友人に新しい本をプレゼントしました。',
    targetGrammar: '与格（〜に）＋ 対格（〜を）',
    hintLemmas: [
      { lemma: 'подари́ть', meaning: 'プレゼントする', posLabel: '動・完' },
      { lemma: 'друг', meaning: '友人', posLabel: '名・男' },
      { lemma: 'но́вый', meaning: '新しい', posLabel: '形' },
      { lemma: 'кни́га', meaning: '本', posLabel: '名・女' }
    ]
  },
  '移動の動詞': {
    promptJa: '今、私は地下鉄で大学へ向かっています。',
    targetGrammar: '定動詞 е́хать ＋ в 対格',
    hintLemmas: [
      { lemma: 'сейча́с', meaning: '今', posLabel: '副' },
      { lemma: 'е́хать', meaning: '（乗り物で）向かう', posLabel: '動・定' },
      { lemma: 'университе́т', meaning: '大学', posLabel: '名・男' },
      { lemma: 'метро́', meaning: '地下鉄', posLabel: '名・中' }
    ]
  },
  '完了体・不完了体': {
    promptJa: '普段は家で夕食を作りますが、今日はレストランで食べました。',
    targetGrammar: '不完了体（習慣）vs 完了体（1回）',
    hintLemmas: [
      { lemma: 'обы́чно', meaning: '普段', posLabel: '副' },
      { lemma: 'гото́вить', meaning: '料理する', posLabel: '動・不完' },
      { lemma: 'у́жин', meaning: '夕食', posLabel: '名・男' },
      { lemma: 'поу́жинать', meaning: '夕食をとる', posLabel: '動・完' }
    ]
  },
  '日常会話の応用': {
    promptJa: 'すみません、ここから一番近い地下鉄の駅はどこですか？',
    targetGrammar: '丁寧な依頼 ＋ 場所の表現',
    hintLemmas: [
      { lemma: 'извини́те', meaning: 'すみません', posLabel: '感' },
      { lemma: 'находи́ться', meaning: '位置する', posLabel: '動・不完' },
      { lemma: 'ближа́йший', meaning: '一番近い', posLabel: '形' },
      { lemma: 'ста́нция', meaning: '駅', posLabel: '名・女' }
    ]
  }
};

function verdictMeta(verdict) {
  if (verdict === 'perfect') {
    return { label: '✨ 完璧！（Perfect）', cls: 'verdict-perfect' };
  }
  if (verdict === 'good') {
    return { label: '👍 通じる！（Good）', cls: 'verdict-good' };
  }
  return { label: '🔧 要修正（Needs Fix）', cls: 'verdict-fix' };
}

export function createCompositionController({ onVocabChanged, onStatsChanged, showToast, navigateTo }) {
  const stageEl = document.getElementById('comp-stage');
  const modeBarEl = document.getElementById('comp-mode-bar');

  const state = {
    mode: 'theme', // 'theme' | 'vocab' | 'free'
    theme: 'すべて',
    currentPrompt: { ...STARTER_PROMPTS['すべて'] },
    vocabWords: [],
    freeJa: '',
    userRu: '',
    showHint: false,
    isLoadingPrompt: false,
    isGrading: false,
    result: null,
    savedResult: false
  };

  function play(kind) {
    playHapticSound(kind, loadSettings().soundEnabled);
  }

  function pickVocabPromptWords() {
    const all = loadVocab();
    if (!all.length) {
      state.vocabWords = [];
      return;
    }
    // Prioritize unmastered / review words
    const priority = all.filter((w) => w.srs?.status !== 'mastered');
    const pool = priority.length >= 2 ? priority : all;
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const count = shuffled.length >= 2 ? 2 : 1;
    state.vocabWords = shuffled.slice(0, count);
    state.showHint = false;
    state.result = null;
    state.savedResult = false;
  }

  async function handleGenerateThemePrompt() {
    if (state.isLoadingPrompt) return;
    play('tap');
    state.isLoadingPrompt = true;
    state.showHint = false;
    state.result = null;
    state.savedResult = false;
    render();

    try {
      const generated = await generateCompositionPrompt({ theme: state.theme });
      state.currentPrompt = generated;
      state.userRu = '';
      play('correct');
      showToast('✨ 新しいお題を作成しました！', 'ai');
    } catch (err) {
      if (err.code === 'NO_API_KEY') {
        showToast('Gemini APIキーが未設定です。設定画面で登録してください', 'error');
        navigateTo('settings');
      } else {
        showToast(err.message || 'お題の生成に失敗しました', 'error');
      }
    } finally {
      state.isLoadingPrompt = false;
      render();
    }
  }

  async function handleGradeSubmit() {
    if (state.isGrading) return;
    const ruInput = stageEl.querySelector('#comp-ru-input');
    const freeJaInput = stageEl.querySelector('#comp-free-ja-input');
    if (ruInput) state.userRu = ruInput.value;
    if (freeJaInput) state.freeJa = freeJaInput.value;

    const cleanRu = state.userRu.trim();
    if (!cleanRu) {
      showToast('ロシア語文を入力してから添削を送信してください', 'error');
      ruInput?.focus();
      return;
    }

    const promptJa =
      state.mode === 'theme'
        ? state.currentPrompt?.promptJa || ''
        : state.mode === 'vocab'
        ? `指定単語（${state.vocabWords.map((w) => `${w.lemma}＝${w.meaning}`).join('・')}）を使った自由な1文`
        : state.freeJa.trim();

    play('swipeUp');
    state.isGrading = true;
    state.result = null;
    state.savedResult = false;
    render();

    try {
      const res = await gradeRussianComposition({
        promptJa,
        userRu: cleanRu,
        requiredWords: state.mode === 'vocab' ? state.vocabWords : []
      });
      state.result = {
        ...res,
        userRu: cleanRu,
        promptJa: promptJa || res.naturalJa || ''
      };
      recordActivity(1);
      onStatsChanged();

      // Save to compact local history
      const hist = loadHistory();
      hist.unshift({
        id: `ch_${Date.now().toString(36)}`,
        verdict: res.verdict,
        userRu: cleanRu,
        naturalRu: res.naturalRu,
        naturalJa: res.naturalJa || promptJa,
        createdAt: new Date().toISOString()
      });
      saveHistory(hist);

      play(res.verdict === 'needs_fix' ? 'tap' : 'correct');
      showToast('✨ AI添削が完了しました！', 'ai');
    } catch (err) {
      if (err.code === 'NO_API_KEY') {
        showToast('Gemini APIキーが未設定です。設定画面で登録してください', 'error');
        navigateTo('settings');
      } else {
        showToast(err.message || 'AI添削に失敗しました', 'error');
      }
    } finally {
      state.isGrading = false;
      render();
    }
  }

  function handleSaveResultToVocab() {
    if (!state.result || state.savedResult) return;
    const res = state.result;

    // If vocab-linked mode and the first target word exists in vocab book, append the corrected sentence as a saved example!
    if (state.mode === 'vocab' && state.vocabWords.length) {
      const targetWord = findVocabByLemma(state.vocabWords[0].lemma);
      if (targetWord) {
        appendVocabAiExamples(targetWord.id, [
          {
            ru: res.naturalRu,
            ja: res.naturalJa || res.promptJa,
            note: '✍️ AI露作文で作成した例文'
          }
        ]);
        state.savedResult = true;
        play('stock');
        onVocabChanged({ animateBadge: false });
        showToast(`「${targetWord.lemma}」の例文として保存しました！`, 'success');
        render();
        return;
      }
    }

    // Otherwise upsert the keyWord from the grading response with the corrected Russian sentence as its contextSentence
    const kw = res.keyWord || {};
    const lemma = kw.lemma || res.naturalRu.split(/\s+/)[0];
    const existing = findVocabByLemma(lemma);
    if (existing) {
      appendVocabAiExamples(existing.id, [
        {
          ru: res.naturalRu,
          ja: res.naturalJa || res.promptJa,
          note: '✍️ AI露作文で作成した例文'
        }
      ]);
      state.savedResult = true;
      play('stock');
      onVocabChanged({ animateBadge: false });
      showToast(`既存の単語「${existing.lemma}」に添削文を例文として追加しました`, 'success');
    } else {
      const { word } = upsertVocabWord({
        lemma,
        meaning: kw.meaning || res.naturalJa || '作文表現',
        pos: kw.pos || 'other',
        posLabel: kw.posLabel || '語句',
        forms: kw.forms || '',
        contextSentence: res.naturalRu,
        contextJa: res.naturalJa || res.promptJa
      });
      state.savedResult = true;
      play('stock');
      onVocabChanged({ animateBadge: true });
      showToast(`「${word.lemma}」と添削例文をマイ単語帳に保存しました！`, 'success');
    }
    render();
  }

  function renderPromptCard() {
    if (state.mode === 'theme') {
      const themes = Object.keys(STARTER_PROMPTS);
      const p = state.currentPrompt || STARTER_PROMPTS['すべて'];
      return `
        <div class="filter-bar" id="comp-theme-bar">
          ${themes.map((t) => `
            <button type="button" class="filter-pill${t === state.theme ? ' is-active' : ''}" data-comp-theme="${escapeHtml(t)}">${escapeHtml(t)}</button>
          `).join('')}
        </div>

        <div class="comp-prompt-card">
          <div class="puzzle-meta-row">
            <div class="puzzle-meta-left">
              <span class="badge badge-primary">テーマ別お題</span>
              ${p.targetGrammar ? `<span class="pos-pill">${escapeHtml(p.targetGrammar)}</span>` : ''}
            </div>
            <button type="button" class="btn btn-ai btn-xs" id="btn-comp-new-prompt" ${state.isLoadingPrompt ? 'disabled' : ''}>
              ${state.isLoadingPrompt ? '<span class="spinner"></span> 生成中…' : '✨ 新しいお題を出す'}
            </button>
          </div>

          <p class="comp-prompt-ja">${escapeHtml(p.promptJa)}</p>

          <div class="comp-hint-row">
            <button type="button" class="btn btn-ghost btn-xs" id="btn-comp-toggle-hint">
              ${state.showHint ? '💡 使用単語ヒントを隠す' : '💡 使用単語ヒント（辞書形のみ）'}
            </button>
          </div>

          ${state.showHint && Array.isArray(p.hintLemmas) && p.hintLemmas.length ? `
            <div class="comp-hint-box">
              ${p.hintLemmas.map((h) => `
                <span class="comp-hint-chip">
                  <strong class="ru-text">${escapeHtml(h.lemma)}</strong>
                  <span class="pos-pill">${escapeHtml(h.posLabel || '')}</span>
                  <span>${escapeHtml(h.meaning)}</span>
                </span>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }

    if (state.mode === 'vocab') {
      if (!state.vocabWords.length) pickVocabPromptWords();
      return `
        <div class="comp-prompt-card">
          <div class="puzzle-meta-row">
            <div class="puzzle-meta-left">
              <span class="badge badge-primary">マイ単語帳連動</span>
              <span class="pos-pill">未定着・要復習から優先出題</span>
            </div>
            <button type="button" class="btn btn-secondary btn-xs" id="btn-comp-reroll-vocab">🔀 別の単語を選ぶ</button>
          </div>

          ${state.vocabWords.length ? `
            <p class="comp-prompt-ja">次の単語を使って、ロシア語で自由に1文作ってみましょう！</p>
            <div class="comp-vocab-targets">
              ${state.vocabWords.map((w) => `
                <div class="comp-vocab-target-chip">
                  <span class="ru-text" style="font-size:1.12rem; font-weight:800;">${escapeHtml(w.lemma)}</span>
                  <span class="pos-pill">${escapeHtml(w.posLabel || '')}</span>
                  <span style="font-size:0.86rem; color:var(--text-secondary); font-weight:700;">${escapeHtml(w.meaning)}</span>
                </div>
              `).join('')}
            </div>
            <div class="comp-hint-row">
              <button type="button" class="btn btn-ghost btn-xs" id="btn-comp-toggle-hint">
                ${state.showHint ? '💡 変化形ヒントを隠す' : '💡 使用単語ヒント（主要変化形を見る）'}
              </button>
            </div>
            ${state.showHint ? `
              <div class="comp-hint-box">
                ${state.vocabWords.map((w) => `
                  <span class="comp-hint-chip">
                    <strong class="ru-text">${escapeHtml(w.lemma)}</strong>
                    <span class="ru-text">${escapeHtml(w.forms || '変化形メモなし')}</span>
                  </span>
                `).join('')}
              </div>
            ` : ''}
          ` : `
            <p class="comp-prompt-ja">単語帳に単語がまだ登録されていません。先に単語を追加するか、テーマ別お題を試してください。</p>
          `}
        </div>
      `;
    }

    // Free 1-Sentence Diary Mode
    return `
      <div class="comp-prompt-card">
        <div class="puzzle-meta-row">
          <div class="puzzle-meta-left">
            <span class="badge badge-primary">自由作文・1文日記</span>
            <span class="pos-pill">言いたいことをロシア語で表現</span>
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label for="comp-free-ja-input">言いたい日本語の意味（任意・書くと意図に沿って添削されます）</label>
          <input type="text" id="comp-free-ja-input" value="${escapeHtml(state.freeJa)}" placeholder="例: 今日はカフェで友達と紅茶を飲みました。" />
        </div>
      </div>
    `;
  }

  function renderGradingResult() {
    if (!state.result) return '';
    const r = state.result;
    const vm = verdictMeta(r.verdict);

    return `
      <div class="comp-result-card" id="comp-result-card">
        <div class="comp-result-head">
          <span class="verdict-badge ${vm.cls}">${vm.label}</span>
          <button type="button" class="btn ${state.savedResult ? 'btn-ghost' : 'btn-emerald'} btn-sm" id="btn-comp-save-vocab" ${state.savedResult ? 'disabled' : ''}>
            ${state.savedResult ? '✓ 単語帳に保存済み' : '＋ この文を単語帳・復習に保存'}
          </button>
        </div>

        <div class="comp-natural-box">
          <div class="fc-info-label">自然なロシア語解答</div>
          <div class="full-sentence-reveal" style="margin-bottom:4px;">
            <span class="full-sentence-ru ru-text">${escapeHtml(r.naturalRu)}</span>
            <button type="button" class="speak-btn" data-comp-speak="${escapeHtml(r.naturalRu)}" aria-label="自然な解答を読み上げ">🔊 発音</button>
          </div>
          ${r.naturalJa ? `<div class="fc-example-ja">${escapeHtml(r.naturalJa)}</div>` : ''}
        </div>

        ${Array.isArray(r.grammarPoints) && r.grammarPoints.length ? `
          <div class="comp-grammar-box">
            <div class="fc-info-label">文法・格変化の解説</div>
            <ul class="comp-grammar-list">
              ${r.grammarPoints.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}

        ${r.alternativeRu ? `
          <div class="comp-alt-box">
            <div class="fc-info-label" style="color:var(--ai);">✨ ネイティブの別表現</div>
            <div class="fc-example-row">
              <div>
                <div class="fc-example-ru ru-text">${escapeHtml(r.alternativeRu)}</div>
                ${r.alternativeNote ? `<div class="fc-ai-note">💡 ${escapeHtml(r.alternativeNote)}</div>` : ''}
              </div>
              <button type="button" class="speak-btn speak-btn-icon" data-comp-speak="${escapeHtml(r.alternativeRu)}" aria-label="別表現を読み上げ">🔊</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderHistory() {
    const hist = loadHistory();
    if (!hist.length) return '';
    return `
      <div class="comp-history-section">
        <div class="comp-history-title">🕒 最近の添削履歴（最新${hist.length}件）</div>
        <div class="comp-history-list">
          ${hist.map((h) => {
            const vm = verdictMeta(h.verdict);
            return `
              <div class="comp-history-item">
                <div class="comp-history-top">
                  <span class="verdict-badge verdict-sm ${vm.cls}">${vm.label}</span>
                  <button type="button" class="speak-btn speak-btn-icon" data-comp-speak="${escapeHtml(h.naturalRu)}" title="読み上げ" aria-label="履歴の解答を読み上げ">🔊</button>
                </div>
                <div class="comp-history-ru ru-text">${escapeHtml(h.naturalRu)}</div>
                <div class="comp-history-ja">${escapeHtml(h.naturalJa || '')}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function render() {
    if (!stageEl) return;

    stageEl.innerHTML = `
      ${renderPromptCard()}

      <div class="comp-editor-card">
        <label for="comp-ru-input" class="comp-editor-label">ロシア語で入力（アクセント記号なしでOK・スマホ標準のロシア語キーボード対応）</label>
        <textarea
          id="comp-ru-input"
          class="comp-textarea ru-text"
          lang="ru"
          rows="3"
          autocomplete="off"
          autocorrect="off"
          spellcheck="false"
          placeholder="例: Я каждое утро пью горячий кофе в кафе."
        >${escapeHtml(state.userRu)}</textarea>
        <div class="comp-editor-actions">
          <button type="button" class="btn btn-ghost btn-sm" id="btn-comp-clear">クリア</button>
          <button type="button" class="btn btn-ai" id="btn-comp-submit" ${state.isGrading ? 'disabled' : ''}>
            ${state.isGrading ? '<span class="spinner"></span> Geminiが添削中…' : '✨ AIに添削してもらう'}
          </button>
        </div>
      </div>

      ${renderGradingResult()}
      ${renderHistory()}
    `;

    // Bind events
    stageEl.querySelector('#comp-theme-bar')?.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-comp-theme]');
      if (!pill) return;
      play('tap');
      state.theme = pill.dataset.compTheme;
      state.currentPrompt = { ...STARTER_PROMPTS[state.theme] };
      state.showHint = false;
      state.result = null;
      state.savedResult = false;
      render();
    });

    stageEl.querySelector('#btn-comp-new-prompt')?.addEventListener('click', handleGenerateThemePrompt);

    stageEl.querySelector('#btn-comp-reroll-vocab')?.addEventListener('click', () => {
      play('flip');
      pickVocabPromptWords();
      render();
    });

    stageEl.querySelector('#btn-comp-toggle-hint')?.addEventListener('click', () => {
      play('tap');
      state.showHint = !state.showHint;
      render();
    });

    stageEl.querySelector('#comp-ru-input')?.addEventListener('input', (e) => {
      state.userRu = e.target.value;
    });

    stageEl.querySelector('#comp-free-ja-input')?.addEventListener('input', (e) => {
      state.freeJa = e.target.value;
    });

    stageEl.querySelector('#btn-comp-clear')?.addEventListener('click', () => {
      play('remove');
      state.userRu = '';
      state.result = null;
      state.savedResult = false;
      render();
    });

    stageEl.querySelector('#btn-comp-submit')?.addEventListener('click', handleGradeSubmit);
    stageEl.querySelector('#btn-comp-save-vocab')?.addEventListener('click', handleSaveResultToVocab);

    stageEl.querySelectorAll('[data-comp-speak]').forEach((btn) => {
      btn.addEventListener('click', () => {
        play('tap');
        const res = speakRussian(btn.dataset.compSpeak, loadSettings().speechRate);
        if (!res.supported) showToast('お使いのブラウザは音声読み上げに未対応です', 'info');
      });
    });
  }

  // Mode bar switcher
  modeBarEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-comp-mode]');
    if (!btn) return;
    const next = btn.dataset.compMode;
    if (state.mode === next) return;
    play('tap');
    state.mode = next;
    state.showHint = false;
    state.result = null;
    state.savedResult = false;
    if (next === 'vocab') pickVocabPromptWords();
    modeBarEl.querySelectorAll('[data-comp-mode]').forEach((b) => b.classList.toggle('is-active', b === btn));
    render();
  });

  return {
    init() {
      pickVocabPromptWords();
      render();
    },
    refresh() {
      if (state.mode === 'vocab' && !state.vocabWords.length) {
        pickVocabPromptWords();
      }
      render();
    }
  };
}
