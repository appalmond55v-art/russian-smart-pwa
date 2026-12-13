// Main Application Bootstrapper — Navigation, PWA Registration, Shared Modals & State Coordination

import { playHapticSound, speakRussian } from './sound.js';
import {
  formatIntervalLabel,
  getStatusMeta,
  loadSettings,
  loadStats,
  loadVocab,
  seedPresetVocabFromQuestions
} from './storage.js';
import { createPuzzleController } from './puzzle.js';
import { createVocabController } from './vocab.js';
import { createSettingsController } from './settings.js';
import { initCheatSheetDrawer } from './cheatsheet.js';
import { createDrillController } from './drill.js';
import { createConversationController } from './conversation.js';
import { createCompositionController } from './composition.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const VIEW_TITLES = {
  drill: '基礎ドリル',
  puzzle: '文脈パズル演習',
  conversation: '日常会話・挨拶',
  composition: 'AI露作文練習',
  vocab: 'マイ単語帳',
  settings: '設定・データ移行'
};

let baseQuestions = [];
let drillCtrl = null;
let puzzleCtrl = null;
let convCtrl = null;
let compCtrl = null;
let vocabCtrl = null;
let settingsCtrl = null;

// --- Toast Notification ---

function showToast(message, variant = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast toast-${variant}`;
  el.textContent = message;
  container.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'opacity 0.2s, transform 0.2s';
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

// --- Theme Management ---

function applyTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved === 'dark' ? '#171D2B' : '#254EDB');
  }
}

// --- Badges & Sidebar Stats ---

function refreshGlobalIndicators({ animateBadge = false } = {}) {
  const vocab = loadVocab();
  const stats = loadStats();
  const total = vocab.length;
  const mastered = vocab.filter((w) => w.srs?.status === 'mastered').length;
  const pct = total ? Math.round((mastered / total) * 100) : 0;

  const sidebarBadge = document.getElementById('sidebar-vocab-badge');
  const bottomBadge = document.getElementById('bottom-vocab-badge');
  if (sidebarBadge) sidebarBadge.textContent = String(total);
  if (bottomBadge) bottomBadge.textContent = String(total);

  if (animateBadge) {
    [sidebarBadge, bottomBadge].forEach((el) => {
      if (!el) return;
      el.classList.remove('is-popping');
      void el.offsetWidth;
      el.classList.add('is-popping');
      setTimeout(() => el.classList.remove('is-popping'), 320);
    });
  }

  const todayCount = String(stats.todayReviewed || 0);
  const sideToday = document.getElementById('sidebar-today-count');
  const mobToday = document.getElementById('mobile-today-count');
  const sideStreak = document.getElementById('sidebar-streak-count');
  const sideRatio = document.getElementById('sidebar-mastered-ratio');

  if (sideToday) sideToday.textContent = todayCount;
  if (mobToday) mobToday.textContent = todayCount;
  if (sideStreak) sideStreak.textContent = String(stats.streakDays || 1);
  if (sideRatio) sideRatio.textContent = `${pct}%`;
}

// --- Navigation Controller ---

function navigateTo(viewName) {
  if (!VIEW_TITLES[viewName]) return;
  playHapticSound('tap', loadSettings().soundEnabled);

  document.querySelectorAll('.view').forEach((v) => {
    v.classList.toggle('is-active', v.id === `view-${viewName}`);
  });

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.nav === viewName);
  });
  document.getElementById('mobile-settings-shortcut')?.classList.toggle('is-active-icon', viewName === 'settings');

  const mobileTitle = document.getElementById('mobile-header-title');
  if (mobileTitle) mobileTitle.textContent = VIEW_TITLES[viewName];

  if (viewName === 'vocab' && vocabCtrl) {
    vocabCtrl.refresh();
  } else if (viewName === 'puzzle' && puzzleCtrl) {
    puzzleCtrl.refreshStockChipsOnly();
  } else if (viewName === 'conversation' && convCtrl) {
    convCtrl.refresh();
  } else if (viewName === 'composition' && compCtrl) {
    compCtrl.refresh();
  } else if (viewName === 'settings' && settingsCtrl) {
    settingsCtrl.refresh();
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
}

// --- Word Quick-Detail Modal (when tapping an already-stocked word chip) ---

function openWordDetail(word) {
  const modal = document.getElementById('modal-word-detail');
  const lemmaEl = document.getElementById('modal-detail-lemma');
  const posEl = document.getElementById('modal-detail-pos');
  const bodyEl = document.getElementById('modal-detail-body');

  const statusMeta = getStatusMeta(word.srs?.status || 'new');
  lemmaEl.textContent = word.lemma;
  lemmaEl.className = 'ru-text';
  posEl.textContent = word.posLabel || '';

  bodyEl.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:12px;">
      <div style="font-size:1.18rem; font-weight:800; color:var(--primary);">${escapeHtml(word.meaning)}</div>
      <button type="button" class="speak-btn" id="btn-detail-speak">🔊 発音</button>
    </div>

    <div style="display:flex; gap:8px; margin-bottom:12px;">
      <span class="status-pill ${statusMeta.className}">${statusMeta.label}</span>
      <span class="badge">${formatIntervalLabel(word.srs)}</span>
    </div>

    <div class="fc-info-box">
      <div class="fc-info-label">主要変化形・活用</div>
      <div class="fc-forms-text ru-text">${escapeHtml(word.forms || '未設定')}</div>
    </div>

    ${word.contextSentence ? `
      <div class="fc-info-box">
        <div class="fc-info-label">登録時の文脈例文</div>
        <div class="fc-example-ru ru-text">${escapeHtml(word.contextSentence)}</div>
        ${word.contextJa ? `<div class="fc-example-ja">${escapeHtml(word.contextJa)}</div>` : ''}
      </div>
    ` : ''}

    <div class="modal-footer">
      <button type="button" class="btn btn-ghost" data-close-modal="modal-word-detail">閉じる</button>
      <button type="button" class="btn btn-primary" id="btn-detail-open-in-vocab">単語帳カードで復習</button>
    </div>
  `;

  bodyEl.querySelector('#btn-detail-speak')?.addEventListener('click', () => {
    playHapticSound('tap', loadSettings().soundEnabled);
    speakRussian(word.lemma, loadSettings().speechRate);
  });

  bodyEl.querySelector('#btn-detail-open-in-vocab')?.addEventListener('click', () => {
    modal.classList.add('is-hidden');
    navigateTo('vocab');
    vocabCtrl?.jumpToWordCard(word.id);
  });

  bodyEl.querySelector('[data-close-modal="modal-word-detail"]')?.addEventListener('click', () => {
    modal.classList.add('is-hidden');
  });

  modal.classList.remove('is-hidden');
}

// --- Modal Close Bindings ---

function setupModalDismissals() {
  document.addEventListener('click', (e) => {
    const closeTrigger = e.target.closest('[data-close-modal]');
    if (closeTrigger) {
      const targetId = closeTrigger.dataset.closeModal;
      document.getElementById(targetId)?.classList.add('is-hidden');
      return;
    }
    if (e.target.classList.contains('modal-backdrop')) {
      e.target.classList.add('is-hidden');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop:not(.is-hidden)').forEach((m) => m.classList.add('is-hidden'));
    }
  });
}

// --- Service Worker Registration (PWA) ---

function registerServiceWorker() {
  const pill = document.getElementById('pwa-status-pill');
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then(() => {
        if (pill) pill.textContent = 'PWA オフライン準備完了';
      })
      .catch(() => {
        if (pill) pill.textContent = 'PWA スタンドアロン対応';
      });
  }
}

// --- Bootstrap ---

async function initApp() {
  applyTheme(loadSettings().theme);
  setupModalDismissals();

  // Load questions.json
  try {
    const res = await fetch('./questions.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    baseQuestions = await res.json();
  } catch (err) {
    console.error('Failed to load questions.json:', err);
    baseQuestions = [];
    showToast('questions.json の読み込みに失敗しました', 'error');
  }

  // Seed initial 15 sample words synchronized with questions.json
  seedPresetVocabFromQuestions(baseQuestions);

  // Initialize controllers
  drillCtrl = createDrillController({
    onStatsChanged: () => {
      refreshGlobalIndicators();
      settingsCtrl?.refresh();
    },
    showToast
  });

  puzzleCtrl = createPuzzleController({
    getBaseQuestions: () => baseQuestions,
    onVocabChanged: (opts) => {
      refreshGlobalIndicators(opts);
      settingsCtrl?.refresh();
    },
    onStatsChanged: () => {
      refreshGlobalIndicators();
      settingsCtrl?.refresh();
    },
    showToast,
    openWordDetail,
    navigateTo
  });

  convCtrl = createConversationController({
    onVocabChanged: (opts) => {
      refreshGlobalIndicators(opts);
      puzzleCtrl?.refreshStockChipsOnly();
      settingsCtrl?.refresh();
    },
    onStatsChanged: () => {
      refreshGlobalIndicators();
      settingsCtrl?.refresh();
    },
    showToast,
    openWordDetail
  });

  compCtrl = createCompositionController({
    onVocabChanged: (opts) => {
      refreshGlobalIndicators(opts);
      puzzleCtrl?.refreshStockChipsOnly();
      settingsCtrl?.refresh();
    },
    onStatsChanged: () => {
      refreshGlobalIndicators();
      settingsCtrl?.refresh();
    },
    showToast,
    navigateTo
  });

  vocabCtrl = createVocabController({
    onVocabChanged: (opts) => {
      refreshGlobalIndicators(opts);
      puzzleCtrl?.refreshStockChipsOnly();
      settingsCtrl?.refresh();
    },
    onStatsChanged: () => {
      refreshGlobalIndicators();
      settingsCtrl?.refresh();
    },
    showToast,
    navigateTo
  });

  settingsCtrl = createSettingsController({
    getBaseQuestions: () => baseQuestions,
    onDataRestored: () => {
      applyTheme(loadSettings().theme);
      refreshGlobalIndicators({ animateBadge: true });
      puzzleCtrl?.refresh();
      vocabCtrl?.refresh();
    },
    onThemeChanged: (theme) => applyTheme(theme),
    showToast
  });

  // Navigation buttons (sidebar + bottom nav + mobile header gear shortcut)
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
  });
  document.getElementById('mobile-settings-shortcut')?.addEventListener('click', () => navigateTo('settings'));

  drillCtrl.init();
  puzzleCtrl.init();
  convCtrl.init();
  compCtrl.init();
  vocabCtrl.init();
  settingsCtrl.init();
  initCheatSheetDrawer();
  refreshGlobalIndicators();
  registerServiceWorker();
}

initApp();
