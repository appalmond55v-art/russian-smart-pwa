// Settings & Unified JSON Backup / Restore Controller (iPhone <-> iPad migration)

import { playHapticSound, speakRussian } from './sound.js';
import {
  buildBackupPayload,
  loadCustomQuestions,
  loadQuestionSrs,
  loadSettings,
  loadVocab,
  resetAllData,
  restoreFromBackupJson,
  saveSettings
} from './storage.js';
import { testGeminiConnection } from './gemini.js';

export function createSettingsController({ getBaseQuestions, onDataRestored, onThemeChanged, showToast }) {
  const apiKeyEl = document.getElementById('setting-api-key');
  const toggleApiVisBtn = document.getElementById('btn-toggle-api-visibility');
  const modelSelectEl = document.getElementById('setting-model');
  const saveApiBtn = document.getElementById('btn-save-api-settings');
  const testApiBtn = document.getElementById('btn-test-api');
  const apiTestStatusEl = document.getElementById('api-test-status');

  const soundToggleEl = document.getElementById('setting-sound-enabled');
  const speechRateEl = document.getElementById('setting-speech-rate');
  const rateValEl = document.getElementById('setting-rate-val');
  const testSpeechBtn = document.getElementById('btn-test-speech');
  const themeBtns = document.querySelectorAll('[data-theme-choice]');

  const invVocabEl = document.getElementById('inv-vocab-count');
  const invSrsEl = document.getElementById('inv-srs-count');
  const invCustomEl = document.getElementById('inv-custom-count');
  const includeApiKeyEl = document.getElementById('export-include-apikey');
  const exportCopyBtn = document.getElementById('btn-export-copy');
  const exportDownloadBtn = document.getElementById('btn-export-download');
  const exportTextareaEl = document.getElementById('backup-export-textarea');

  const importTextareaEl = document.getElementById('backup-import-textarea');
  const importRestoreBtn = document.getElementById('btn-import-restore');
  const fileInputEl = document.getElementById('backup-file-input');
  const resetBtn = document.getElementById('btn-reset-all-data');

  function play(kind) {
    playHapticSound(kind, loadSettings().soundEnabled);
  }

  function syncUi() {
    const s = loadSettings();
    apiKeyEl.value = s.apiKey || '';
    modelSelectEl.value = s.model || 'gemini-4-hydrogen';
    soundToggleEl.checked = Boolean(s.soundEnabled);
    speechRateEl.value = String(s.speechRate ?? 0.9);
    rateValEl.textContent = `${Number(s.speechRate ?? 0.9).toFixed(1)}x`;

    themeBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.themeChoice === (s.theme || 'light'));
    });

    updateInventory();
  }

  function updateInventory() {
    invVocabEl.textContent = String(loadVocab().length);
    invSrsEl.textContent = String(Object.keys(loadQuestionSrs()).length);
    invCustomEl.textContent = String(loadCustomQuestions().length);
  }

  toggleApiVisBtn.addEventListener('click', () => {
    const isPass = apiKeyEl.type === 'password';
    apiKeyEl.type = isPass ? 'text' : 'password';
    toggleApiVisBtn.textContent = isPass ? '隠す' : '表示';
  });

  saveApiBtn.addEventListener('click', () => {
    saveSettings({
      apiKey: apiKeyEl.value.trim(),
      model: modelSelectEl.value
    });
    play('correct');
    apiTestStatusEl.className = 'inline-status is-success';
    apiTestStatusEl.textContent = '✓ API設定を保存しました。';
    showToast('Gemini API設定を保存しました', 'success');
  });

  testApiBtn.addEventListener('click', async () => {
    const key = apiKeyEl.value.trim();
    const model = modelSelectEl.value;
    if (!key) {
      apiTestStatusEl.className = 'inline-status is-error';
      apiTestStatusEl.textContent = '先にAPIキーを入力してください。';
      return;
    }
    testApiBtn.disabled = true;
    apiTestStatusEl.className = 'inline-status is-info';
    apiTestStatusEl.innerHTML = '<span class="spinner"></span> Gemini API へ接続確認中…';
    try {
      const res = await testGeminiConnection(key, model);
      saveSettings({ apiKey: key, model });
      apiTestStatusEl.className = 'inline-status is-success';
      apiTestStatusEl.textContent = `✓ 接続成功！（応答: ${res.greeting || 'Приве́т!'}）`;
      play('correct');
    } catch (err) {
      apiTestStatusEl.className = 'inline-status is-error';
      apiTestStatusEl.textContent = err.message || '接続テストに失敗しました。';
      play('wrong');
    } finally {
      testApiBtn.disabled = false;
    }
  });

  soundToggleEl.addEventListener('change', () => {
    const enabled = soundToggleEl.checked;
    saveSettings({ soundEnabled: enabled });
    if (enabled) playHapticSound('stock', true);
  });

  speechRateEl.addEventListener('input', () => {
    const rate = Number(speechRateEl.value);
    rateValEl.textContent = `${rate.toFixed(1)}x`;
    saveSettings({ speechRate: rate });
  });

  testSpeechBtn.addEventListener('click', () => {
    play('tap');
    const rate = Number(speechRateEl.value);
    const res = speakRussian('Приве́т! Я изуча́ю ру́сский язы́к.', rate);
    if (!res.supported) {
      showToast('お使いのブラウザは音声読み上げに未対応です', 'info');
    }
  });

  themeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const choice = btn.dataset.themeChoice;
      saveSettings({ theme: choice });
      play('tap');
      onThemeChanged(choice);
      syncUi();
    });
  });

  // Unified Export: Copy JSON
  exportCopyBtn.addEventListener('click', async () => {
    const payload = buildBackupPayload({ includeApiKey: includeApiKeyEl.checked });
    const jsonStr = JSON.stringify(payload, null, 2);
    exportTextareaEl.value = jsonStr;
    exportTextareaEl.select();

    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(jsonStr);
        copied = true;
      }
    } catch {
      copied = false;
    }

    play('stock');
    showToast(
      copied
        ? `JSONをクリップボードにコピーしました（単語${payload.vocab.length}語・SRS${Object.keys(payload.questionSrs).length}件）`
        : `バックアップJSONを生成しました（下のテキスト欄からコピーできます）`,
      'success'
    );
  });

  // Unified Export: Download JSON file
  exportDownloadBtn.addEventListener('click', () => {
    const payload = buildBackupPayload({ includeApiKey: includeApiKeyEl.checked });
    const jsonStr = JSON.stringify(payload, null, 2);
    exportTextareaEl.value = jsonStr;
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `russkiy-lab-backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    play('stock');
    showToast('バックアップJSONファイルを保存しました', 'success');
  });

  // Unified Import: Restore from pasted JSON
  importRestoreBtn.addEventListener('click', () => {
    const raw = importTextareaEl.value.trim();
    if (!raw) {
      showToast('復元するJSONテキストを貼り付けてください', 'error');
      importTextareaEl.focus();
      return;
    }
    const modeRadio = document.querySelector('input[name="restore-mode"]:checked');
    const mode = modeRadio ? modeRadio.value : 'replace';

    try {
      const summary = restoreFromBackupJson(raw, { mode });
      play('correct');
      syncUi();
      onDataRestored();
      showToast(
        `復元完了！単語帳 ${summary.vocabCount}語 / 演習SRS ${summary.srsCount}件 / AI問題 ${summary.customQuestionsCount}問`,
        'success'
      );
    } catch (err) {
      play('wrong');
      showToast(err.message || '復元に失敗しました', 'error');
    }
  });

  // File upload into import textarea
  fileInputEl.addEventListener('change', async () => {
    const file = fileInputEl.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importTextareaEl.value = text;
      play('tap');
      showToast(`「${file.name}」を読み込みました。「JSONから復元」を押して反映してください`, 'info');
    } catch {
      showToast('ファイルの読み込みに失敗しました', 'error');
    } finally {
      fileInputEl.value = '';
    }
  });

  // Reset all learning data to initial 15 presets
  resetBtn.addEventListener('click', () => {
    if (!window.confirm('SRS履歴・追加問題・単語帳を初期状態（プリセット15語）に戻しますか？（APIキーは保持されます）')) {
      return;
    }
    resetAllData(getBaseQuestions());
    exportTextareaEl.value = '';
    play('remove');
    syncUi();
    onDataRestored();
    showToast('学習データを初期状態（サンプル15語）にリセットしました', 'info');
  });

  return {
    init() {
      syncUi();
    },
    refresh() {
      syncUi();
    }
  };
}
