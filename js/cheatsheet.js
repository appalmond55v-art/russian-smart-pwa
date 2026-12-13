// Quick Inflection Cheat-Sheet Slide-In Drawer (4 Compact Reference Tabs)

import { playHapticSound } from './sound.js';
import { loadSettings } from './storage.js';

const TABS = [
  { id: 'nouns', label: '名詞6格' },
  { id: 'pronouns', label: '代名詞' },
  { id: 'prepositions', label: '前置詞' },
  { id: 'verbs', label: '動詞活用' }
];

function renderTabContent(tabId) {
  switch (tabId) {
    case 'nouns':
      return `
        <div class="cs-section">
          <div class="cs-section-title">単数・複数の格変化語尾（硬変化 / 軟変化）</div>
          <div class="cs-table-wrap">
            <table class="cs-table">
              <thead>
                <tr>
                  <th>格</th>
                  <th>男性</th>
                  <th>中性</th>
                  <th>女性</th>
                  <th>複数</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>主格</th>
                  <td class="ru-text">∅ / -й, -ь</td>
                  <td class="ru-text">-о / -е</td>
                  <td class="ru-text">-а / -я, -ь</td>
                  <td class="ru-text">-ы(-и) / -а(-я)</td>
                </tr>
                <tr>
                  <th>生格</th>
                  <td class="ru-text">-а / -я</td>
                  <td class="ru-text">-а / -я</td>
                  <td class="ru-text">-ы / -и</td>
                  <td class="ru-text">-ов / -ей / ∅</td>
                </tr>
                <tr>
                  <th>与格</th>
                  <td class="ru-text">-у / -ю</td>
                  <td class="ru-text">-у / -ю</td>
                  <td class="ru-text">-е / -и</td>
                  <td class="ru-text">-ам / -ям</td>
                </tr>
                <tr>
                  <th>対格</th>
                  <td class="ru-text">=主 / =生*</td>
                  <td class="ru-text">=主格</td>
                  <td class="ru-text">-у / -ю / -ь</td>
                  <td class="ru-text">=主 / =生*</td>
                </tr>
                <tr>
                  <th>造格</th>
                  <td class="ru-text">-ом / -ем</td>
                  <td class="ru-text">-ом / -ем</td>
                  <td class="ru-text">-ой / -ей / -ью</td>
                  <td class="ru-text">-ами / -ями</td>
                </tr>
                <tr>
                  <th>前置格</th>
                  <td class="ru-text">-е (-и́и/-у́)</td>
                  <td class="ru-text">-е (-ии)</td>
                  <td class="ru-text">-е / -и</td>
                  <td class="ru-text">-ах / -ях</td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul class="cs-notes">
            <li><strong>*活動体（人・動物）の対格</strong>：男性単数と複数すべてで<strong>生格と同形</strong>になります（例: <span class="ru-text">преподава́теля</span>）。</li>
            <li><strong>アクセント移動の注意</strong>：男性単音節や語尾ストレス語（<span class="ru-text">стол → стола́, врач → врачо́м, эта́ж → этаже́</span>）は格変化で語尾へアクセントが移ることがあります。また <span class="ru-text">-а́/-я́</span> で終わる女性名詞は複数主格で語幹へ戻るものがあります（<span class="ru-text">сестра́ → сёстры</span>）。</li>
            <li><strong>特殊語尾</strong>：<span class="ru-text">-ий / -ия / -ие</span> の前置格は <strong>-ии</strong>（<span class="ru-text">в зда́нии</span>）。正書法規則により <strong>г, к, х, ж, ч, ш, щ</strong> の直後は ы→и、造格・前置格の о→е（非アクセント時）。</li>
          </ul>
        </div>
      `;

    case 'pronouns':
      return `
        <div class="cs-section">
          <div class="cs-section-title">人称代名詞の6格一覧</div>
          <div class="cs-table-wrap">
            <table class="cs-table cs-table-compact">
              <thead>
                <tr>
                  <th>主</th>
                  <th>生 / 対</th>
                  <th>与</th>
                  <th>造</th>
                  <th>前</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th class="ru-text">я</th>
                  <td class="ru-text">меня́</td>
                  <td class="ru-text">мне</td>
                  <td class="ru-text">мно́й</td>
                  <td class="ru-text">(обо) мне</td>
                </tr>
                <tr>
                  <th class="ru-text">ты</th>
                  <td class="ru-text">тебя́</td>
                  <td class="ru-text">тебе́</td>
                  <td class="ru-text">тобо́й</td>
                  <td class="ru-text">(о) тебе́</td>
                </tr>
                <tr>
                  <th class="ru-text">он / оно́</th>
                  <td class="ru-text">(н)его́</td>
                  <td class="ru-text">(н)ему́</td>
                  <td class="ru-text">(н)им</td>
                  <td class="ru-text">(о) нём</td>
                </tr>
                <tr>
                  <th class="ru-text">она́</th>
                  <td class="ru-text">(н)её</td>
                  <td class="ru-text">(н)ей</td>
                  <td class="ru-text">(н)ей</td>
                  <td class="ru-text">(о) ней</td>
                </tr>
                <tr>
                  <th class="ru-text">мы</th>
                  <td class="ru-text">нас</td>
                  <td class="ru-text">нам</td>
                  <td class="ru-text">на́ми</td>
                  <td class="ru-text">(о) нас</td>
                </tr>
                <tr>
                  <th class="ru-text">вы</th>
                  <td class="ru-text">вас</td>
                  <td class="ru-text">вам</td>
                  <td class="ru-text">ва́ми</td>
                  <td class="ru-text">(о) вас</td>
                </tr>
                <tr>
                  <th class="ru-text">они́</th>
                  <td class="ru-text">(н)их</td>
                  <td class="ru-text">(н)им</td>
                  <td class="ru-text">(н)и́ми</td>
                  <td class="ru-text">(о) них</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="cs-tip">前置詞の直後では 3人称（он, она́, они́）の頭に <strong>н-</strong> が付きます（例: <span class="ru-text">у него́, к ней, с ни́ми</span>）。</p>

          <div class="cs-section-title" style="margin-top:14px;">主要所有代名詞（мой / наш）</div>
          <div class="cs-table-wrap">
            <table class="cs-table cs-table-compact">
              <thead>
                <tr>
                  <th>格</th>
                  <th>男性 / 中性</th>
                  <th>女性</th>
                  <th>複数</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>主</th>
                  <td class="ru-text">мой / моё</td>
                  <td class="ru-text">моя́</td>
                  <td class="ru-text">мои́</td>
                </tr>
                <tr>
                  <th>生</th>
                  <td class="ru-text">моего́</td>
                  <td class="ru-text">мое́й</td>
                  <td class="ru-text">мои́х</td>
                </tr>
                <tr>
                  <th>与</th>
                  <td class="ru-text">моему́</td>
                  <td class="ru-text">мое́й</td>
                  <td class="ru-text">мои́м</td>
                </tr>
                <tr>
                  <th>対</th>
                  <td class="ru-text">=主 / =生*</td>
                  <td class="ru-text">мою́</td>
                  <td class="ru-text">=主 / =生*</td>
                </tr>
                <tr>
                  <th>造</th>
                  <td class="ru-text">мои́м</td>
                  <td class="ru-text">мое́й</td>
                  <td class="ru-text">мои́ми</td>
                </tr>
                <tr>
                  <th>前</th>
                  <td class="ru-text">моём</td>
                  <td class="ru-text">мое́й</td>
                  <td class="ru-text">мои́х</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="cs-tip"><span class="ru-text">твой, свой</span> も <span class="ru-text">мой</span> と同じ変化。<span class="ru-text">наш / ваш</span> は <span class="ru-text">на́шего, на́шему, на́шей...</span> となります。</p>
        </div>
      `;

    case 'prepositions':
      return `
        <div class="cs-section">
          <div class="cs-section-title">主要前置詞と要求格（＋よく出る表現）</div>
          <div class="cs-prep-list">
            <div class="cs-prep-card">
              <div class="cs-prep-head">
                <span class="cs-prep-word ru-text">в / на</span>
                <span class="pos-pill pos-noun">対格（方向） / 前置格（場所）</span>
              </div>
              <div class="cs-prep-desc">移動の行き先「〜へ」は<strong>対格</strong>（<span class="ru-text">в го́род, на рабо́ту</span>）、静止の場所「〜で・に」は<strong>前置格</strong>（<span class="ru-text">в больни́це, на пя́том этаже́</span>）。</div>
            </div>

            <div class="cs-prep-card">
              <div class="cs-prep-head">
                <span class="cs-prep-word ru-text">у / из / от / до / без</span>
                <span class="pos-pill pos-verb">生格</span>
              </div>
              <div class="cs-prep-desc">所有（<span class="ru-text">у меня́ есть</span>）、出所「〜から」（<span class="ru-text">из Москвы́, от подру́ги</span>）、到達「〜まで」（<span class="ru-text">до ста́нции</span>）、欠如「〜なしで」（<span class="ru-text">без са́хара</span>）。</div>
            </div>

            <div class="cs-prep-card">
              <div class="cs-prep-head">
                <span class="cs-prep-word ru-text">с (со)</span>
                <span class="pos-pill pos-adj">造格（〜と/入り） / 生格（〜から）</span>
              </div>
              <div class="cs-prep-desc">同伴・内容物「〜と一緒に／〜入り」は<strong>造格</strong>（<span class="ru-text">чай с лимо́ном, ко́фе с молоко́м</span>）。<span class="ru-text">на</span> の対義「〜から降りる・始まる」は<strong>生格</strong>（<span class="ru-text">с утра́</span>）。</div>
            </div>

            <div class="cs-prep-card">
              <div class="cs-prep-head">
                <span class="cs-prep-word ru-text">к (ко) / по</span>
                <span class="pos-pill pos-other">与格</span>
              </div>
              <div class="cs-prep-desc"><strong>к</strong> は人・場所の方向「〜のもとへ」（<span class="ru-text">к дру́гу, к врачу́</span>）。<strong>по</strong> は手段・領域・曜日反復（<span class="ru-text">по телеви́зору, по утра́м</span>）。</div>
            </div>

            <div class="cs-prep-card">
              <div class="cs-prep-head">
                <span class="cs-prep-word ru-text">о (об, о́бо) / при</span>
                <span class="pos-pill pos-noun">前置格</span>
              </div>
              <div class="cs-prep-desc"><strong>о</strong> は話題「〜について」（<span class="ru-text">ду́мать о культу́ре</span>）。母音の前では <span class="ru-text">об</span>（<span class="ru-text">об э́том</span>）。</div>
            </div>

            <div class="cs-prep-card">
              <div class="cs-prep-head">
                <span class="cs-prep-word ru-text">че́рез / про / за</span>
                <span class="pos-pill pos-verb">対格（時間・経由・対象）</span>
              </div>
              <div class="cs-prep-desc"><span class="ru-text">че́рез неде́лю</span>（1週間後に）、<span class="ru-text">че́рез у́лицу</span>（通りを横切って）。</div>
            </div>
          </div>
        </div>
      `;

    case 'verbs':
      return `
        <div class="cs-section">
          <div class="cs-section-title">動詞の現在人称変化パターン（不完了体現在 / 完了体未来）</div>
          <div class="cs-table-wrap">
            <table class="cs-table">
              <thead>
                <tr>
                  <th>人称</th>
                  <th>第1変化（-ать / -ять / -еть）</th>
                  <th>第2変化（-ить / -еть一部）</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th class="ru-text">я</th>
                  <td class="ru-text"><strong>-ю (-у)</strong> <span class="cs-ex">чита́ю</span></td>
                  <td class="ru-text"><strong>-ю (-у)</strong> <span class="cs-ex">говорю́</span></td>
                </tr>
                <tr>
                  <th class="ru-text">ты</th>
                  <td class="ru-text"><strong>-ешь (-ёшь)</strong> <span class="cs-ex">чита́ешь</span></td>
                  <td class="ru-text"><strong>-ишь</strong> <span class="cs-ex">говори́шь</span></td>
                </tr>
                <tr>
                  <th class="ru-text">он / она́</th>
                  <td class="ru-text"><strong>-ет (-ёт)</strong> <span class="cs-ex">чита́ет</span></td>
                  <td class="ru-text"><strong>-ит</strong> <span class="cs-ex">говори́т</span></td>
                </tr>
                <tr>
                  <th class="ru-text">мы</th>
                  <td class="ru-text"><strong>-ем (-ём)</strong> <span class="cs-ex">чита́ем</span></td>
                  <td class="ru-text"><strong>-им</strong> <span class="cs-ex">говори́м</span></td>
                </tr>
                <tr>
                  <th class="ru-text">вы</th>
                  <td class="ru-text"><strong>-ете (-ёте)</strong> <span class="cs-ex">чита́ете</span></td>
                  <td class="ru-text"><strong>-ите</strong> <span class="cs-ex">говори́те</span></td>
                </tr>
                <tr>
                  <th class="ru-text">они́</th>
                  <td class="ru-text"><strong>-ют (-ут)</strong> <span class="cs-ex">чита́ют</span></td>
                  <td class="ru-text"><strong>-ят (-ат)</strong> <span class="cs-ex">говоря́т</span></td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul class="cs-notes">
            <li><strong>正書法規則（ч, ж, ш, щ の後）</strong>：я で <strong>-у</strong>、они́ で <strong>-ат</strong> を書きます（<span class="ru-text">учи́ть → я учу́, они́ у́чат</span>）。</li>
            <li><strong>第2変化の1人称単数のみの子音交替</strong>：<span class="ru-text">б→бл</span>（<span class="ru-text">люби́ть → люблю́ / лю́бят</span>）、<span class="ru-text">д→ж</span>（<span class="ru-text">ходи́ть → хожу́ / хо́дят</span>）、<span class="ru-text">т→ч</span>（<span class="ru-text">встре́тить → встре́чу / встре́тят</span>）。</li>
            <li><strong>第1変化の全人称子音交替</strong>：<span class="ru-text">писа́ть → пишу́, пи́шешь, пи́шет, пи́шут</span>（с→ш）。</li>
            <li><strong>最重要不規則動詞</strong>：<span class="ru-text">хоте́ть</span>（<span class="ru-text">хочу́, хо́чешь, хо́чет / хоти́м, хоти́те, хотя́т</span>）、<span class="ru-text">мочь</span>（<span class="ru-text">могу́, мо́жешь... мо́гут</span>）。</li>
          </ul>
        </div>
      `;

    default:
      return '';
  }
}

export function initCheatSheetDrawer() {
  const drawerBackdrop = document.getElementById('cheatsheet-backdrop');
  const drawerPanel = document.getElementById('cheatsheet-drawer');
  const tabsEl = document.getElementById('cheatsheet-tabs');
  const contentEl = document.getElementById('cheatsheet-content');
  const closeBtn = document.getElementById('btn-close-cheatsheet');

  if (!drawerBackdrop || !drawerPanel || !tabsEl || !contentEl) return null;

  let activeTab = 'nouns';
  let isOpen = false;

  function play(kind) {
    playHapticSound(kind, loadSettings().soundEnabled);
  }

  function render() {
    tabsEl.innerHTML = TABS.map((t) => `
      <button type="button" class="cs-tab-btn${t.id === activeTab ? ' is-active' : ''}" data-cs-tab="${t.id}" role="tab" aria-selected="${t.id === activeTab}">${t.label}</button>
    `).join('');
    contentEl.innerHTML = renderTabContent(activeTab);
    contentEl.scrollTop = 0;
  }

  function open(tabId = null) {
    if (tabId && TABS.some((t) => t.id === tabId)) {
      activeTab = tabId;
    }
    render();
    isOpen = true;
    drawerBackdrop.classList.remove('is-hidden');
    requestAnimationFrame(() => {
      drawerBackdrop.classList.add('is-open');
    });
    play('flip');
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    drawerBackdrop.classList.remove('is-open');
    play('tap');
    setTimeout(() => {
      if (!isOpen) drawerBackdrop.classList.add('is-hidden');
    }, 240);
  }

  // Trigger buttons (puzzle header + mobile header)
  document.querySelectorAll('[data-open-cheatsheet]').forEach((btn) => {
    btn.addEventListener('click', () => open());
  });

  // Tab switch
  tabsEl.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-cs-tab]');
    if (!tabBtn) return;
    activeTab = tabBtn.dataset.csTab;
    play('tap');
    render();
  });

  // Close via X, backdrop click, or Escape
  closeBtn?.addEventListener('click', close);
  drawerBackdrop.addEventListener('click', (e) => {
    if (e.target === drawerBackdrop) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) close();
  });

  // Touch swipe gestures on mobile: left-swipe from right screen edge opens; right-swipe on drawer closes
  let edgeStartX = null;
  let edgeStartY = null;
  document.addEventListener('touchstart', (e) => {
    if (isOpen || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (t.clientX >= window.innerWidth - 28) {
      edgeStartX = t.clientX;
      edgeStartY = t.clientY;
    } else {
      edgeStartX = null;
    }
  }, { passive: true });

  document.addEventListener('touchend', (e) => {
    if (edgeStartX === null || isOpen || !e.changedTouches.length) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - edgeStartX;
    const dy = Math.abs(t.clientY - edgeStartY);
    edgeStartX = null;
    if (dx < -45 && dy < 40) {
      open();
    }
  }, { passive: true });

  let drawerStartX = null;
  let drawerStartY = null;
  drawerPanel.addEventListener('touchstart', (e) => {
    if (!isOpen || e.touches.length !== 1) return;
    drawerStartX = e.touches[0].clientX;
    drawerStartY = e.touches[0].clientY;
  }, { passive: true });

  drawerPanel.addEventListener('touchend', (e) => {
    if (drawerStartX === null || !isOpen || !e.changedTouches.length) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - drawerStartX;
    const dy = Math.abs(t.clientY - drawerStartY);
    drawerStartX = null;
    if (dx > 65 && dy < 45) {
      close();
    }
  }, { passive: true });

  return { open, close };
}
