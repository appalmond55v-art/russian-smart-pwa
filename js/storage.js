// LocalStorage persistence, SM-2 SRS scheduler, vocabulary store & unified JSON backup/restore

import { stripStressMarks } from './sound.js';

export const STORAGE_KEYS = {
  VOCAB: 'rl_vocab_v1',
  VOCAB_INIT: 'rl_vocab_initialized_v1',
  QUESTION_SRS: 'rl_question_srs_v1',
  CUSTOM_QUESTIONS: 'rl_custom_questions_v1',
  SETTINGS: 'rl_settings_v1',
  STATS: 'rl_stats_v1'
};

export const DEFAULT_SETTINGS = {
  apiKey: '',
  model: 'gemini-4-hydrogen',
  soundEnabled: true,
  speechRate: 0.9,
  theme: 'light',
  vocabDirection: 'ru-ja', // 'ru-ja' | 'ja-ru'
  vocabShuffle: false
};

export function normalizeLemma(text) {
  return stripStressMarks(String(text || ''))
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// --- Settings ---

export function loadSettings() {
  return { ...DEFAULT_SETTINGS, ...readJson(STORAGE_KEYS.SETTINGS, {}) };
}

export function saveSettings(partial) {
  const merged = { ...loadSettings(), ...partial };
  writeJson(STORAGE_KEYS.SETTINGS, merged);
  return merged;
}

// --- Daily Stats ---

export function loadStats() {
  const raw = readJson(STORAGE_KEYS.STATS, {
    todayDate: todayKey(),
    todayReviewed: 0,
    streakDays: 1,
    lastActiveDate: todayKey()
  });
  const today = todayKey();
  if (raw.todayDate !== today) {
    // Compute streak continuation
    const prev = new Date(`${raw.lastActiveDate || today}T00:00:00`);
    const curr = new Date(`${today}T00:00:00`);
    const diffDays = Math.round((curr - prev) / 86400000);
    const streakDays = diffDays === 1 ? (raw.streakDays || 1) + 1 : diffDays === 0 ? raw.streakDays || 1 : 1;
    const updated = {
      todayDate: today,
      todayReviewed: 0,
      streakDays,
      lastActiveDate: today
    };
    writeJson(STORAGE_KEYS.STATS, updated);
    return updated;
  }
  return raw;
}

export function recordActivity(count = 1) {
  const stats = loadStats();
  stats.todayReviewed = (stats.todayReviewed || 0) + count;
  stats.lastActiveDate = todayKey();
  writeJson(STORAGE_KEYS.STATS, stats);
  return stats;
}

// --- SM-2 Inspired SRS Scheduler ---

export function createInitialSrs(initialStatus = 'new') {
  const now = Date.now();
  if (initialStatus === 'mastered') {
    return {
      reps: 3,
      intervalDays: 7,
      ease: 2.5,
      status: 'mastered',
      nextReviewAt: now + 7 * 86400000,
      lastReviewedAt: now - 86400000,
      goodCount: 3,
      againCount: 0
    };
  }
  if (initialStatus === 'learning') {
    return {
      reps: 1,
      intervalDays: 1,
      ease: 2.3,
      status: 'learning',
      nextReviewAt: now,
      lastReviewedAt: now - 86400000,
      goodCount: 1,
      againCount: 0
    };
  }
  if (initialStatus === 'review') {
    return {
      reps: 0,
      intervalDays: 0,
      ease: 2.0,
      status: 'review',
      nextReviewAt: now,
      lastReviewedAt: now - 3600000,
      goodCount: 0,
      againCount: 1
    };
  }
  return {
    reps: 0,
    intervalDays: 0,
    ease: 2.3,
    status: 'new',
    nextReviewAt: now,
    lastReviewedAt: null,
    goodCount: 0,
    againCount: 0
  };
}

// rating: 'again' | 'hard' | 'good' | 'easy'（演習パズルは 'again' / 'good' の2段階を使用）
export function computeNextSrs(current, rating) {
  const now = Date.now();
  const base = current || createInitialSrs('new');
  const prevInterval = base.intervalDays || 0;
  const prevEase = base.ease || 2.3;

  if (rating === 'hard') {
    const reps = Math.max(1, base.reps || 0);
    const intervalDays = prevInterval <= 1
      ? 1
      : Math.min(180, Math.max(prevInterval + 1, Math.round(prevInterval * 1.2)));
    return {
      reps,
      intervalDays,
      ease: Math.max(1.3, Number((prevEase - 0.15).toFixed(2))),
      status: 'learning',
      nextReviewAt: now + intervalDays * 86400000,
      lastReviewedAt: now,
      lastRating: 'hard',
      goodCount: base.goodCount || 0,
      againCount: base.againCount || 0
    };
  }

  if (rating === 'easy') {
    const reps = (base.reps || 0) + 1;
    const ease = Math.min(3.0, Number((prevEase + 0.15).toFixed(2)));
    const intervalDays = reps === 1
      ? 4
      : Math.min(240, Math.max(prevInterval + 2, Math.round(Math.max(prevInterval, 2) * ease * 1.3)));
    return {
      reps,
      intervalDays,
      ease,
      status: 'mastered',
      nextReviewAt: now + intervalDays * 86400000,
      lastReviewedAt: now,
      lastRating: 'easy',
      goodCount: (base.goodCount || 0) + 1,
      againCount: base.againCount || 0
    };
  }

  if (rating === 'good') {
    const reps = (base.reps || 0) + 1;
    const ease = Math.min(2.8, Number(((base.ease || 2.3) + 0.1).toFixed(2)));
    let intervalDays;
    if (reps === 1) intervalDays = 1;
    else if (reps === 2) intervalDays = 3;
    else intervalDays = Math.min(180, Math.max(4, Math.round((base.intervalDays || 3) * ease)));

    return {
      reps,
      intervalDays,
      ease,
      status: reps >= 2 ? 'mastered' : 'learning',
      nextReviewAt: now + intervalDays * 86400000,
      lastReviewedAt: now,
      lastRating: 'good',
      goodCount: (base.goodCount || 0) + 1,
      againCount: base.againCount || 0
    };
  }

  // rating === 'again'
  return {
    reps: 0,
    intervalDays: 0,
    ease: Math.max(1.5, Number(((base.ease || 2.3) - 0.2).toFixed(2))),
    status: 'review',
    nextReviewAt: now,
    lastReviewedAt: now,
    lastRating: 'again',
    goodCount: base.goodCount || 0,
    againCount: (base.againCount || 0) + 1
  };
}

// 評価ボタンに表示する「次回の復習タイミング」プレビュー
export function previewNextIntervalLabel(srs, rating) {
  const next = computeNextSrs(srs, rating);
  const d = next.intervalDays || 0;
  if (d === 0) return '今日中';
  if (d < 30) return `${d}日後`;
  if (d < 365) return `${Math.round(d / 30)}か月後`;
  return '1年後';
}

export function formatIntervalLabel(srs) {
  if (!srs || srs.status === 'new') return '新規';
  if (srs.status === 'review' || !srs.intervalDays) return '今日復習';
  if (srs.intervalDays === 1) return '次回 1日後';
  return `次回 ${srs.intervalDays}日後`;
}

export function getStatusMeta(status) {
  switch (status) {
    case 'mastered':
      return { label: '定着済', className: 'status-mastered' };
    case 'learning':
      return { label: '学習中', className: 'status-learning' };
    case 'review':
      return { label: '要復習', className: 'status-review' };
    default:
      return { label: '未学習', className: 'status-new' };
  }
}

// --- Question SRS & Custom Questions ---

export function loadQuestionSrs() {
  return readJson(STORAGE_KEYS.QUESTION_SRS, {});
}

export function updateQuestionSrs(questionId, rating) {
  const map = loadQuestionSrs();
  map[questionId] = computeNextSrs(map[questionId], rating);
  writeJson(STORAGE_KEYS.QUESTION_SRS, map);
  recordActivity(1);
  return map[questionId];
}

export function loadCustomQuestions() {
  return readJson(STORAGE_KEYS.CUSTOM_QUESTIONS, []);
}

export function addCustomQuestion(question) {
  const list = loadCustomQuestions();
  const normalized = {
    ...question,
    id: question.id || generateId('aiq'),
    isCustom: true,
    createdAt: question.createdAt || new Date().toISOString()
  };
  list.unshift(normalized);
  writeJson(STORAGE_KEYS.CUSTOM_QUESTIONS, list);
  return normalized;
}

// --- Smart Vocabulary Book ---

export function loadVocab() {
  return readJson(STORAGE_KEYS.VOCAB, []);
}

export function saveVocab(list) {
  writeJson(STORAGE_KEYS.VOCAB, list);
  return list;
}

export function seedPresetVocabFromQuestions(questions) {
  if (localStorage.getItem(STORAGE_KEYS.VOCAB_INIT) === '1') {
    return loadVocab();
  }
  const existing = loadVocab();
  if (existing.length > 0) {
    localStorage.setItem(STORAGE_KEYS.VOCAB_INIT, '1');
    return existing;
  }

  const seeded = [];
  const seen = new Set();
  for (const q of questions) {
    for (const w of q.words || []) {
      if (!w.preset) continue;
      const key = normalizeLemma(w.lemma);
      if (seen.has(key)) continue;
      seen.add(key);
      seeded.push({
        id: `preset_${q.id}_${seeded.length + 1}`,
        lemma: w.lemma,
        meaning: w.meaning,
        pos: w.pos || 'other',
        posLabel: w.posLabel || '語句',
        forms: w.forms || '',
        contextSentence: q.fullSentence,
        contextJa: q.promptJa,
        sourceQuestionId: q.id,
        aiExamples: [],
        srs: createInitialSrs(w.initialStatus || 'new'),
        createdAt: new Date(Date.now() - (15 - seeded.length) * 3600000).toISOString()
      });
    }
  }

  saveVocab(seeded);
  localStorage.setItem(STORAGE_KEYS.VOCAB_INIT, '1');
  return seeded;
}

export function findVocabByLemma(lemma) {
  const target = normalizeLemma(lemma);
  if (!target) return null;
  return loadVocab().find((item) => normalizeLemma(item.lemma) === target) || null;
}

export function upsertVocabWord(wordInput) {
  const list = loadVocab();
  const targetKey = normalizeLemma(wordInput.lemma);
  const existingIdx = wordInput.id
    ? list.findIndex((item) => item.id === wordInput.id)
    : list.findIndex((item) => normalizeLemma(item.lemma) === targetKey);

  if (existingIdx >= 0) {
    const updated = {
      ...list[existingIdx],
      lemma: wordInput.lemma.trim(),
      meaning: wordInput.meaning.trim(),
      pos: wordInput.pos || list[existingIdx].pos || 'other',
      posLabel: wordInput.posLabel || list[existingIdx].posLabel || '語句',
      forms: wordInput.forms ?? list[existingIdx].forms ?? '',
      contextSentence: wordInput.contextSentence ?? list[existingIdx].contextSentence ?? '',
      contextJa: wordInput.contextJa ?? list[existingIdx].contextJa ?? '',
      sourceQuestionId: wordInput.sourceQuestionId ?? list[existingIdx].sourceQuestionId ?? null,
      aiExamples: Array.isArray(wordInput.aiExamples) ? wordInput.aiExamples : (list[existingIdx].aiExamples || []),
      updatedAt: new Date().toISOString()
    };
    list[existingIdx] = updated;
    saveVocab(list);
    return { word: updated, isNew: false };
  }

  const created = {
    id: generateId('word'),
    lemma: wordInput.lemma.trim(),
    meaning: wordInput.meaning.trim(),
    pos: wordInput.pos || 'other',
    posLabel: wordInput.posLabel || inferPosLabel(wordInput.pos),
    forms: wordInput.forms || '',
    contextSentence: wordInput.contextSentence || '',
    contextJa: wordInput.contextJa || '',
    sourceQuestionId: wordInput.sourceQuestionId || null,
    aiExamples: Array.isArray(wordInput.aiExamples) ? wordInput.aiExamples : [],
    srs: createInitialSrs('new'),
    createdAt: new Date().toISOString()
  };
  list.unshift(created);
  saveVocab(list);
  return { word: created, isNew: true };
}

export function inferPosLabel(pos) {
  switch (pos) {
    case 'noun': return '名';
    case 'verb': return '動';
    case 'adj': return '形';
    default: return 'その他';
  }
}

export function updateVocabSrs(wordId, rating) {
  const list = loadVocab();
  const idx = list.findIndex((w) => w.id === wordId);
  if (idx < 0) return null;
  list[idx].srs = computeNextSrs(list[idx].srs, rating);
  saveVocab(list);
  recordActivity(1);
  return list[idx];
}

export function appendVocabAiExamples(wordId, examples) {
  const list = loadVocab();
  const idx = list.findIndex((w) => w.id === wordId);
  if (idx < 0) return null;
  const current = Array.isArray(list[idx].aiExamples) ? list[idx].aiExamples : [];
  const stamped = examples.map((ex) => ({
    ru: ex.ru,
    ja: ex.ja,
    note: ex.note || '',
    createdAt: new Date().toISOString()
  }));
  // Keep latest examples at top (up to 6 saved)
  list[idx].aiExamples = [...stamped, ...current].slice(0, 6);
  saveVocab(list);
  return list[idx];
}

export function deleteVocabWord(wordId) {
  const list = loadVocab().filter((w) => w.id !== wordId);
  saveVocab(list);
  return list;
}

// --- Unified Backup Export & Import (iPhone ⇄ iPad) ---

export function buildBackupPayload({ includeApiKey = false } = {}) {
  const settings = loadSettings();
  const safeSettings = { ...settings };
  if (!includeApiKey) {
    delete safeSettings.apiKey;
  }
  return {
    app: 'russkiy-lab',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    vocab: loadVocab(),
    questionSrs: loadQuestionSrs(),
    customQuestions: loadCustomQuestions(),
    stats: loadStats(),
    settings: safeSettings
  };
}

export function restoreFromBackupJson(rawText, { mode = 'replace' } = {}) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('JSONの形式が正しくありません。テキスト全体がコピーされているか確認してください。');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('有効なバックアップデータではありません。');
  }

  const hasValidField =
    Array.isArray(parsed.vocab) ||
    (parsed.questionSrs && typeof parsed.questionSrs === 'object') ||
    Array.isArray(parsed.customQuestions);

  if (!hasValidField) {
    throw new Error('単語帳・SRS履歴・追加問題のいずれもJSONに含まれていません。');
  }

  // 1. Vocab
  let nextVocab = loadVocab();
  if (Array.isArray(parsed.vocab)) {
    const sanitizedVocab = parsed.vocab
      .filter((w) => w && typeof w.lemma === 'string' && w.lemma.trim())
      .map((w) => ({
        id: w.id || generateId('word'),
        lemma: w.lemma.trim(),
        meaning: String(w.meaning || '').trim(),
        pos: ['noun', 'verb', 'adj', 'other'].includes(w.pos) ? w.pos : 'other',
        posLabel: String(w.posLabel || inferPosLabel(w.pos)),
        forms: String(w.forms || ''),
        contextSentence: String(w.contextSentence || ''),
        contextJa: String(w.contextJa || ''),
        sourceQuestionId: w.sourceQuestionId || null,
        aiExamples: Array.isArray(w.aiExamples) ? w.aiExamples : [],
        srs: w.srs && typeof w.srs === 'object' ? w.srs : createInitialSrs('new'),
        createdAt: w.createdAt || new Date().toISOString()
      }));

    if (mode === 'replace') {
      nextVocab = sanitizedVocab;
    } else {
      const byKey = new Map(nextVocab.map((w) => [normalizeLemma(w.lemma), w]));
      for (const incoming of sanitizedVocab) {
        byKey.set(normalizeLemma(incoming.lemma), incoming);
      }
      nextVocab = Array.from(byKey.values());
    }
    saveVocab(nextVocab);
    localStorage.setItem(STORAGE_KEYS.VOCAB_INIT, '1');
  }

  // 2. Question SRS
  let nextSrs = loadQuestionSrs();
  if (parsed.questionSrs && typeof parsed.questionSrs === 'object') {
    nextSrs = mode === 'replace' ? { ...parsed.questionSrs } : { ...nextSrs, ...parsed.questionSrs };
    writeJson(STORAGE_KEYS.QUESTION_SRS, nextSrs);
  }

  // 3. Custom Questions
  let nextCustom = loadCustomQuestions();
  if (Array.isArray(parsed.customQuestions)) {
    const validCustom = parsed.customQuestions.filter((q) => q && q.id && Array.isArray(q.blanks));
    if (mode === 'replace') {
      nextCustom = validCustom;
    } else {
      const map = new Map(nextCustom.map((q) => [q.id, q]));
      for (const q of validCustom) map.set(q.id, q);
      nextCustom = Array.from(map.values());
    }
    writeJson(STORAGE_KEYS.CUSTOM_QUESTIONS, nextCustom);
  }

  // 4. Stats
  if (parsed.stats && typeof parsed.stats === 'object') {
    writeJson(STORAGE_KEYS.STATS, { ...loadStats(), ...parsed.stats });
  }

  // 5. Settings (never wipe existing local API key unless incoming explicitly provides a non-empty key)
  if (parsed.settings && typeof parsed.settings === 'object') {
    const currentSettings = loadSettings();
    const incomingSettings = { ...parsed.settings };
    if (!incomingSettings.apiKey) {
      delete incomingSettings.apiKey;
    }
    saveSettings({ ...currentSettings, ...incomingSettings });
  }

  return {
    vocabCount: nextVocab.length,
    srsCount: Object.keys(nextSrs).length,
    customQuestionsCount: nextCustom.length
  };
}

export function resetAllData(questions) {
  localStorage.removeItem(STORAGE_KEYS.VOCAB);
  localStorage.removeItem(STORAGE_KEYS.VOCAB_INIT);
  localStorage.removeItem(STORAGE_KEYS.QUESTION_SRS);
  localStorage.removeItem(STORAGE_KEYS.CUSTOM_QUESTIONS);
  localStorage.removeItem(STORAGE_KEYS.STATS);
  return seedPresetVocabFromQuestions(questions);
}
