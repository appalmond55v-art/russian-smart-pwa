// Daily Conversation & Greetings Skill Controller
// 30 CEFR A1-A2 Phrase Sets (Formal вы <-> Casual ты), Pronunciation Gap Notes, Shadowing Cards & Chunk Ordering Quiz

import { playHapticSound, speakRussian } from './sound.js';
import {
  findVocabByLemma,
  loadSettings,
  recordActivity,
  upsertVocabWord
} from './storage.js';

const CONV_STATUS_KEY = 'rl_conv_status_v1';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function loadConvStatus() {
  try {
    return JSON.parse(localStorage.getItem(CONV_STATUS_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveConvStatus(map) {
  localStorage.setItem(CONV_STATUS_KEY, JSON.stringify(map));
}

export const CONVERSATION_CATEGORIES = [
  { id: 'all', label: 'すべて' },
  { id: 'greetings', label: '挨拶・別れ' },
  { id: 'gratitude', label: '感謝・謝罪' },
  { id: 'cafe', label: 'カフェ・買い物' },
  { id: 'directions', label: '道案内・移動' },
  { id: 'feelings', label: '体調・感情' },
  { id: 'reactions', label: '相槌・聞き返し' }
];

// 30 Curated CEFR A1-A2 Russian Phrase Sets (Formal вы <-> Casual ты)
export const CONVERSATION_PHRASES = [
  // --- 1. 挨拶・別れ (5) ---
  {
    id: 'c01',
    category: 'greetings',
    categoryLabel: '挨拶・別れ',
    ja: 'こんにちは！（初対面・目上／友人）',
    formal: {
      ru: 'Здра́вствуйте! Рад вас ви́деть.',
      kana: 'ズドラーストヴイチェ！ラート ヴァス ヴィージェチ',
      pronNote: 'Здра́вствуйте の最初の「в」は黙字で発音しません。語末の д は無声化して「ト」になります。',
      chunks: ['Здра́вствуйте!', 'Рад', 'вас ви́деть.']
    },
    casual: {
      ru: 'Приве́т! Рад тебя́ ви́деть!',
      kana: 'プリヴェート！ラート チビャー ヴィージェチ',
      pronNote: 'тебя́ の無強勢の е は「イ」に近く弱化（イーカニエ）します。',
      chunks: ['Приве́т!', 'Рад', 'тебя́ ви́деть!']
    },
    words: [
      { lemma: 'здра́вствуйте', meaning: 'こんにちは（丁寧）', pos: 'other', posLabel: '感', forms: '不変化（挨拶）' },
      { lemma: 'ви́деть', meaning: '見る・会う', pos: 'verb', posLabel: '動・不完', forms: 'я ви́жу / они́ ви́дят' }
    ]
  },
  {
    id: 'c02',
    category: 'greetings',
    categoryLabel: '挨拶・別れ',
    ja: 'お元気ですか？／調子はどう？',
    formal: {
      ru: 'Как у вас дела́ сего́дня?',
      kana: 'カーク ウ ヴァス ジラー シヴォードニャ',
      pronNote: 'сего́дня の「г」は「ヴ」と発音します（生格語尾 -ого/-его と同じ読み方）。',
      chunks: ['Как', 'у вас дела́', 'сего́дня?']
    },
    casual: {
      ru: 'Как у тебя́ дела́?',
      kana: 'カーク ウ チビャー ジラー',
      pronNote: 'дела́ の無強勢 е は「イ」寄りの「ジラー」に聞こえます。',
      chunks: ['Как', 'у тебя́', 'дела́?']
    },
    words: [
      { lemma: 'де́ло', meaning: 'こと・用事・調子（複: дела́）', pos: 'noun', posLabel: '名・中', forms: '生: де́ла / 複主: дела́' }
    ]
  },
  {
    id: 'c03',
    category: 'greetings',
    categoryLabel: '挨拶・別れ',
    ja: 'おはようございます！よく眠れましたか？',
    formal: {
      ru: 'До́брое у́тро! Как вы спа́ли?',
      kana: 'ドーブラエ ウートラ！カーク ヴィ スパーリ',
      pronNote: 'До́брое の2つ目の о は無強勢で「ア」に弱化（アーカニエ）します。',
      chunks: ['До́брое у́тро!', 'Как', 'вы спа́ли?']
    },
    casual: {
      ru: 'До́брое у́тро! Хорошо́ вы́спался?',
      kana: 'ドーブラエ ウートラ！ハラショー ヴィースパルシャ',
      pronNote: 'Хорошо́ は最後の о に強勢があるため前の2つの о は「ア」になり「ハラショー」と読みます。',
      chunks: ['До́брое у́тро!', 'Хорошо́', 'вы́спался?']
    },
    words: [
      { lemma: 'у́тро', meaning: '朝', pos: 'noun', posLabel: '名・中', forms: '生: у́тра / 対: у́тро（副: у́тром）' },
      { lemma: 'спать', meaning: '眠る', pos: 'verb', posLabel: '動・不完', forms: 'я сплю / они́ спят' }
    ]
  },
  {
    id: 'c04',
    category: 'greetings',
    categoryLabel: '挨拶・別れ',
    ja: 'はじめまして、お会いできて嬉しいです。',
    formal: {
      ru: 'О́чень прия́тно с ва́ми познако́миться.',
      kana: 'オーチン プリヤートナ ス ヴァーミ パズナコーミッツァ',
      pronNote: '語尾 -ться はつづりと異なり「ッツァ」と硬く発音します。',
      chunks: ['О́чень прия́тно', 'с ва́ми', 'познако́миться.']
    },
    casual: {
      ru: 'О́чень рад с тобо́й познако́миться!',
      kana: 'オーチン ラート ス タボーイ パズナコーミッツァ',
      pronNote: 'тобо́й の最初の о は無強勢で「ア」になり「タボーイ」と読みます。',
      chunks: ['О́чень рад', 'с тобо́й', 'познако́миться!']
    },
    words: [
      { lemma: 'познако́миться', meaning: '知り合う（＋с 造格）', pos: 'verb', posLabel: '動・完', forms: 'я познако́млюсь / они́ познако́мятся' }
    ]
  },
  {
    id: 'c05',
    category: 'greetings',
    categoryLabel: '挨拶・別れ',
    ja: 'さようなら、ごきげんよう！／じゃあね、またね！',
    formal: {
      ru: 'До свида́ния! Всего́ вам до́брого!',
      kana: 'ダ スヴィダーニヤ！フシヴォー ヴァム ドーブラヴァ',
      pronNote: 'Всего́ と до́брого の「г」はいずれも「ヴ」と発音します。',
      chunks: ['До свида́ния!', 'Всего́ вам', 'до́брого!']
    },
    casual: {
      ru: 'Пока́! Уви́димся за́втра!',
      kana: 'パカー！ウヴィージムシャ ザフトラ',
      pronNote: 'за́втра の「в」は無声子音 т の前で無声化し「フ」になります。',
      chunks: ['Пока́!', 'Уви́димся', 'за́втра!']
    },
    words: [
      { lemma: 'за́втра', meaning: '明日', pos: 'other', posLabel: '副', forms: '不変化（副詞）' }
    ]
  },

  // --- 2. 感謝・謝罪 (5) ---
  {
    id: 'c06',
    category: 'gratitude',
    categoryLabel: '感謝・謝罪',
    ja: '本当にありがとうございます！／すごくありがとう！',
    formal: {
      ru: 'Большо́е вам спаси́бо за всё!',
      kana: 'バリショーエ ヴァム スパシーバ ザ フショ',
      pronNote: 'Большо́е の語末 -ое は軽く「アエ」、спаси́бо の末尾 о は「ア」に弱化します。',
      chunks: ['Большо́е вам', 'спаси́бо', 'за всё!']
    },
    casual: {
      ru: 'Спаси́бо тебе́ огро́мное!',
      kana: 'スパシーバ チベー アグロームナエ',
      pronNote: 'огро́мное の最初の о は無強勢で「ア」になります。',
      chunks: ['Спаси́бо', 'тебе́', 'огро́мное!']
    },
    words: [
      { lemma: 'спаси́бо', meaning: 'ありがとう', pos: 'other', posLabel: '感', forms: '不変化（感謝）' }
    ]
  },
  {
    id: 'c07',
    category: 'gratitude',
    categoryLabel: '感謝・謝罪',
    ja: 'どういたしまして、お気になさらず。',
    formal: {
      ru: 'Пожа́луйста, не́ за что.',
      kana: 'パジャールスタ ネー ザ シュタ',
      pronNote: 'Пожа́луйста の「уй」は日常会話で脱落し「パジャールスタ」のように聞こえます。что は「シュト」。',
      chunks: ['Пожа́луйста,', 'не́ за', 'что.']
    },
    casual: {
      ru: 'Не́ за что, всегда́ рад помо́чь!',
      kana: 'ネー ザ シュタ フシグダー ラート パモーチ',
      pronNote: 'всегда́ の в は с の前で無声化し「フシグダー」と発音します。',
      chunks: ['Не́ за что,', 'всегда́ рад', 'помо́чь!']
    },
    words: [
      { lemma: 'пожа́луйста', meaning: 'どういたしまして・お願いします', pos: 'other', posLabel: '助', forms: '不変化' },
      { lemma: 'помо́чь', meaning: '助ける・手伝う（完了体）', pos: 'verb', posLabel: '動・完', forms: 'я помогу́ / они́ помо́гут' }
    ]
  },
  {
    id: 'c08',
    category: 'gratitude',
    categoryLabel: '感謝・謝罪',
    ja: '遅れて申し訳ありません／遅れてごめん！',
    formal: {
      ru: 'Извини́те, пожа́луйста, за опозда́ние.',
      kana: 'イズヴィニーチェ パジャールスタ ザ アパズダーニエ',
      pronNote: 'опозда́ние の前半の о は2つとも無強勢で「ア」になります。',
      chunks: ['Извини́те,', 'пожа́луйста,', 'за опозда́ние.']
    },
    casual: {
      ru: 'Прости́, что я опозда́л!',
      kana: 'プラスチー シュト ヤー アパズダール',
      pronNote: '接続詞 что はつづり通り「チト」ではなく必ず「シュト」と読みます。',
      chunks: ['Прости́,', 'что я', 'опозда́л!']
    },
    words: [
      { lemma: 'опозда́ть', meaning: '遅刻する・遅れる', pos: 'verb', posLabel: '動・完', forms: 'я опозда́ю / они́ опозда́ют' }
    ]
  },
  {
    id: 'c09',
    category: 'gratitude',
    categoryLabel: '感謝・謝罪',
    ja: '失礼しました、通してもいいですか？',
    formal: {
      ru: 'Прости́те, разреши́те пройти́.',
      kana: 'プラスチーチェ ラズリシーチェ プライチー',
      pronNote: 'пройти́ の無強勢 о は「ア」に弱化し「プライチー」となります。',
      chunks: ['Прости́те,', 'разреши́те', 'пройти́.']
    },
    casual: {
      ru: 'Ой, прости́, дай пройду́!',
      kana: 'オイ プラスチー ダイ プライドゥー',
      pronNote: 'прости́ の о は弱化して「ア」になり「プラスチー」と発音します。',
      chunks: ['Ой, прости́,', 'дай', 'пройду́!']
    },
    words: [
      { lemma: 'пройти́', meaning: '通る・通り抜ける', pos: 'verb', posLabel: '動・完', forms: 'я пройду́ / они́ пройду́т' }
    ]
  },
  {
    id: 'c10',
    category: 'gratitude',
    categoryLabel: '感謝・謝罪',
    ja: 'ご協力・お手伝いありがとうございます！',
    formal: {
      ru: 'Благодарю́ вас за по́мощь!',
      kana: 'ブラガダリュー ヴァス ザ ポーマシチ',
      pronNote: 'по́мощь の語末 щ は柔らかく長い「シチ（シュ）」の音です。',
      chunks: ['Благодарю́', 'вас', 'за по́мощь!']
    },
    casual: {
      ru: 'Спаси́бо, что ты мне помо́г!',
      kana: 'スパシーバ シュト ティ ムニェ パモーク',
      pronNote: 'помо́г の語末 г は無声化して「ク」になり「パモーク」と読みます。',
      chunks: ['Спаси́бо,', 'что ты', 'мне помо́г!']
    },
    words: [
      { lemma: 'по́мощь', meaning: '助け・援助', pos: 'noun', posLabel: '名・女', forms: '生: по́мощи / 対: по́мощь' }
    ]
  },

  // --- 3. カフェ・買い物 (5) ---
  {
    id: 'c11',
    category: 'cafe',
    categoryLabel: 'カフェ・買い物',
    ja: 'コーヒーを1杯いただけますか？',
    formal: {
      ru: 'Мо́жно, пожа́луйста, ча́шку ко́фе?',
      kana: 'モージュナ パジャールスタ チャーシュク コーフェ',
      pronNote: 'ко́фе は外来語なので е の前の ф はあまり軟音化せず「フェ」に近く読みます。',
      chunks: ['Мо́жно,', 'пожа́луйста,', 'ча́шку ко́фе?']
    },
    casual: {
      ru: 'Мне, пожа́луйста, оди́н ко́фе.',
      kana: 'ムニェ パジャールスタ アジーン コーフェ',
      pronNote: 'оди́н の語頭 о は無強勢で「ア」になり「アジーン」と発音します。',
      chunks: ['Мне,', 'пожа́луйста,', 'оди́н ко́фе.']
    },
    words: [
      { lemma: 'ча́шка', meaning: 'カップ・茶碗', pos: 'noun', posLabel: '名・女', forms: '生: ча́шки / 対: ча́шку' }
    ]
  },
  {
    id: 'c12',
    category: 'cafe',
    categoryLabel: 'カフェ・買い物',
    ja: 'これはいくらですか？',
    formal: {
      ru: 'Подскажи́те, ско́лько э́то сто́ит?',
      kana: 'パッツカジーチェ スコーリカ エータ ストーイト',
      pronNote: 'Подскажи́те の д は無声子音 с の前で無声化し「ツ」に近く聞こえます。',
      chunks: ['Подскажи́те,', 'ско́лько', 'э́то сто́ит?']
    },
    casual: {
      ru: 'Слу́шай, ско́лько э́то сто́ит?',
      kana: 'スルーシャイ スコーリカ エータ ストーイト',
      pronNote: 'сто́ит は強勢が最初にあると「〜の値段がする」、後ろ（стои́т）だと「立っている」になります！',
      chunks: ['Слу́шай,', 'ско́лько', 'э́то сто́ит?']
    },
    words: [
      { lemma: 'сто́ить', meaning: '（値段が）〜する・値する', pos: 'verb', posLabel: '動・不完', forms: 'он сто́ит / они́ сто́ят' }
    ]
  },
  {
    id: 'c13',
    category: 'cafe',
    categoryLabel: 'カフェ・買い物',
    ja: 'お会計をお願いします。',
    formal: {
      ru: 'Принеси́те, пожа́луйста, счёт.',
      kana: 'プリニシーチェ パジャールスタ シチョート',
      pronNote: 'счёт の「сч」は融合して長い「щ（シチ）」と同じ音になり「シチョート」と発音します。',
      chunks: ['Принеси́те,', 'пожа́луйста,', 'счёт.']
    },
    casual: {
      ru: 'Мо́жно счёт, пожа́луйста?',
      kana: 'モージュナ シチョート パジャールスタ',
      pronNote: 'счёт の ё は常に強勢があり、前の сч は「シチ」と1音のように読みます。',
      chunks: ['Мо́жно', 'счёт,', 'пожа́луйста?']
    },
    words: [
      { lemma: 'счёт', meaning: '勘定・お会計・口座', pos: 'noun', posLabel: '名・男', forms: '生: счёта / 対: счёт' }
    ]
  },
  {
    id: 'c14',
    category: 'cafe',
    categoryLabel: 'カフェ・買い物',
    ja: 'カードで支払ってもいいですか？',
    formal: {
      ru: 'Скажи́те, мо́жно оплати́ть ка́ртой?',
      kana: 'スカジーチェ モージュナ アプラチーチ カールタイ',
      pronNote: 'оплати́ть の語頭 о は「ア」、ка́ртой の語尾 ой は軽く「アイ」に弱化します。',
      chunks: ['Скажи́те,', 'мо́жно оплати́ть', 'ка́ртой?']
    },
    casual: {
      ru: 'Я бу́ду плати́ть ка́ртой.',
      kana: 'ヤー ブードゥ プラチーチ カールタイ',
      pronNote: 'ка́ртой は手段の造格「カードで」です。',
      chunks: ['Я бу́ду', 'плати́ть', 'ка́ртой.']
    },
    words: [
      { lemma: 'плати́ть', meaning: '支払う', pos: 'verb', posLabel: '動・不完', forms: 'я плачу́ / они́ пла́тят' },
      { lemma: 'ка́рта', meaning: 'カード・地図', pos: 'noun', posLabel: '名・女', forms: '生: ка́рты / 造: ка́ртой' }
    ]
  },
  {
    id: 'c15',
    category: 'cafe',
    categoryLabel: 'カフェ・買い物',
    ja: '持ち帰り（テイクアウト）にできますか？',
    formal: {
      ru: 'Сде́лайте, пожа́луйста, с собо́й.',
      kana: 'ズデーライチェ パジャールスタ ッ サボーイ',
      pronNote: 'Сде́лайте の с は有声子音 д の前で有声化し「ズ」に変わります。',
      chunks: ['Сде́лайте,', 'пожа́луйста,', 'с собо́й.']
    },
    casual: {
      ru: 'Мо́жно мне э́то с собо́й?',
      kana: 'モージュナ ムニェ エータ ッ サボーイ',
      pronNote: 'с собо́й は2つの с をつなげて少し長めの「ッサボーイ」と読みます。',
      chunks: ['Мо́жно мне', 'э́то', 'с собо́й?']
    },
    words: [
      { lemma: 'сде́лать', meaning: '作る・行う（完了体）', pos: 'verb', posLabel: '動・完', forms: 'я сде́лаю / они́ сде́лают' }
    ]
  },

  // --- 4. 道案内・移動 (5) ---
  {
    id: 'c16',
    category: 'directions',
    categoryLabel: '道案内・移動',
    ja: 'すみません、地下鉄の駅はどこにありますか？',
    formal: {
      ru: 'Извини́те, где нахо́дится ста́нция метро́?',
      kana: 'イズヴィニーチェ グヂェ ナホージッツァ スタンツィヤ ミトロー',
      pronNote: 'нахо́дится の語尾 -тся は「ッツァ」と発音します。метро́ は「ミトロー」。',
      chunks: ['Извини́те,', 'где нахо́дится', 'ста́нция метро́?']
    },
    casual: {
      ru: 'Подскажи́, где тут метро́?',
      kana: 'パッツカジー グヂェ トゥト ミトロー',
      pronNote: 'где の г は柔らかく喉の奥から出し、тут はカジュアルな「ここ」です。',
      chunks: ['Подскажи́,', 'где тут', 'метро́?']
    },
    words: [
      { lemma: 'находи́ться', meaning: '位置する・ある', pos: 'verb', posLabel: '動・不完', forms: 'он нахо́дится / они́ нахо́дятся' },
      { lemma: 'ста́нция', meaning: '駅・ステーション', pos: 'noun', posLabel: '名・女', forms: '生: ста́нции / 対: ста́нцию' }
    ]
  },
  {
    id: 'c17',
    category: 'directions',
    categoryLabel: '道案内・移動',
    ja: 'まっすぐ行って、それから左へ曲がってください。',
    formal: {
      ru: 'Иди́те пря́мо, пото́м нале́во.',
      kana: 'イジーチェ プリャーマ パトーム ナレーヴァ',
      pronNote: 'пото́м の最初の о と нале́во の語末 о はどちらも「ア」に弱化します。',
      chunks: ['Иди́те', 'пря́мо,', 'пото́м нале́во.']
    },
    casual: {
      ru: 'Иди́ пря́мо, а пото́м нале́во.',
      kana: 'イジー プリャーマ ア パトーム ナレーヴァ',
      pronNote: '命令形 иди́（ты向け）に -те を付けると丁寧な иди́те（вы向け）になります。',
      chunks: ['Иди́ пря́мо,', 'а пото́м', 'нале́во.']
    },
    words: [
      { lemma: 'пря́мо', meaning: 'まっすぐ', pos: 'other', posLabel: '副', forms: '不変化（副詞）' },
      { lemma: 'нале́во', meaning: '左へ（対: напра́во 右へ）', pos: 'other', posLabel: '副', forms: '不変化（副詞）' }
    ]
  },
  {
    id: 'c18',
    category: 'directions',
    categoryLabel: '道案内・移動',
    ja: '中心街へはどうやって行けばいいですか？',
    formal: {
      ru: 'Скажи́те, как дое́хать до це́нтра?',
      kana: 'スカジーチェ カーク ダイェーハチ ダ ツェントラ',
      pronNote: 'дое́хать の前綴り до- は無強勢で「ダ」、前置詞 до も「ダ」と軽く繋げます。',
      chunks: ['Скажи́те,', 'как дое́хать', 'до це́нтра?']
    },
    casual: {
      ru: 'На чём лу́чше дое́хать до це́нтра?',
      kana: 'ナ チョーム ルーチュシェ ダイェーハチ ダ ツェントラ',
      pronNote: 'лу́чше は「ルッチェ」ではなく「ルーチュシェ」のように ч を軽く響かせます。',
      chunks: ['На чём лу́чше', 'дое́хать', 'до це́нтра?']
    },
    words: [
      { lemma: 'дое́хать', meaning: '（乗り物で）到着する・行き着く', pos: 'verb', posLabel: '動・完', forms: 'я дое́ду / они́ дое́дут' }
    ]
  },
  {
    id: 'c19',
    category: 'directions',
    categoryLabel: '道案内・移動',
    ja: 'ここから遠いですか？歩いて行けますか？',
    formal: {
      ru: 'Э́то далеко́ отсю́да? Мо́жно дойти́ пешко́м?',
      kana: 'エータ ダリコー アツューダ？モージュナ ダイチー ピシュコーム',
      pronNote: 'отсю́да の тс は融合して「ツ」になり「アツューダ」と発音します。',
      chunks: ['Э́то далеко́', 'отсю́да?', 'Мо́жно дойти́', 'пешко́м?']
    },
    casual: {
      ru: 'Туда́ далеко́ идти́ пешко́м?',
      kana: 'トゥダー ダリコー イッチー ピシュコーム',
      pronNote: 'идти́ の д は т の前で同化し「イッチー」のように聞こえます。',
      chunks: ['Туда́', 'далеко́', 'идти́ пешко́м?']
    },
    words: [
      { lemma: 'далеко́', meaning: '遠くに（対: бли́зко 近くに）', pos: 'other', posLabel: '副', forms: '不変化（副詞）' }
    ]
  },
  {
    id: 'c20',
    category: 'directions',
    categoryLabel: '道案内・移動',
    ja: 'どの停留所で降りればいいですか？',
    formal: {
      ru: 'На како́й остано́вке мне выходи́ть?',
      kana: 'ナ カコーイ アスタノーフケ ムニェ ヴィハジーチ',
      pronNote: 'остано́вке の в は無声子音 к の前で無声化し「フ」になります。',
      chunks: ['На како́й', 'остано́вке', 'мне выходи́ть?']
    },
    casual: {
      ru: 'Подскажи́, где мне выходи́ть?',
      kana: 'パッツカジー グヂェ ムニェ ヴィハジーチ',
      pronNote: 'выходи́ть の無強勢 о は「ア」に弱化して「ヴィハジーチ」となります。',
      chunks: ['Подскажи́,', 'где мне', 'выходи́ть?']
    },
    words: [
      { lemma: 'остано́вка', meaning: '停留所・バス停', pos: 'noun', posLabel: '名・女', forms: '生: остано́вки / 前: остано́вке' },
      { lemma: 'выходи́ть', meaning: '外に出る・（乗り物から）降りる', pos: 'verb', posLabel: '動・不完', forms: 'я выхожу́ / они́ выхо́дят' }
    ]
  },

  // --- 5. 体調・感情 (5) ---
  {
    id: 'c21',
    category: 'feelings',
    categoryLabel: '体調・感情',
    ja: 'ありがとうございます、おかげさまで元気です。',
    formal: {
      ru: 'Спаси́бо, у меня́ всё хорошо́.',
      kana: 'スパシーバ ウ ミニャー フショ ハラショー',
      pronNote: 'всё の в は無声化して「フショ」と1音節で読みます。',
      chunks: ['Спаси́бо,', 'у меня́', 'всё хорошо́.']
    },
    casual: {
      ru: 'Норма́льно, всё про́сто отли́чно!',
      kana: 'ナルマーリナ フショ プロースタ アトリーチナ',
      pronNote: 'Норма́льно の語頭 о と語末 о はどちらも「ア」に弱化します。',
      chunks: ['Норма́льно,', 'всё про́сто', 'отли́чно!']
    },
    words: [
      { lemma: 'отли́чно', meaning: '素晴らしい・絶好調だ', pos: 'other', posLabel: '副', forms: '不変化（副詞）' }
    ]
  },
  {
    id: 'c22',
    category: 'feelings',
    categoryLabel: '体調・感情',
    ja: '今日は少し疲れました／今日はめちゃくちゃ疲れた。',
    formal: {
      ru: 'Я немно́го уста́л сего́дня.',
      kana: 'ヤー ニムノーガ ウスタール シヴォードニャ',
      pronNote: 'немно́го の語末 о は「ア」、сего́дня の г は「ヴ」と読みます。女性話者は уста́ла。',
      chunks: ['Я немно́го', 'уста́л', 'сего́дня.']
    },
    casual: {
      ru: 'Я ужа́сно уста́л сего́дня.',
      kana: 'ヤー ウジャースナ ウスタール シヴォードニャ',
      pronNote: 'ужа́сно は直訳「恐ろしく」ですが日常会話では「めちゃくちゃ」の意味でよく使います。',
      chunks: ['Я ужа́сно', 'уста́л', 'сего́дня.']
    },
    words: [
      { lemma: 'уста́ть', meaning: '疲れる（過去で「疲れた」）', pos: 'verb', posLabel: '動・完', forms: '過去: уста́л / уста́ла / уста́ли' }
    ]
  },
  {
    id: 'c23',
    category: 'feelings',
    categoryLabel: '体調・感情',
    ja: '少し頭が痛いです。',
    formal: {
      ru: 'У меня́ немно́го боли́т голова́.',
      kana: 'ウ ミニャー ニムノーガ バリート ガラヴァー',
      pronNote: 'голова́ は最後の а に強勢があるため、前の2つの о は「ア」になり「ガラヴァー」です。',
      chunks: ['У меня́', 'немно́го боли́т', 'голова́.']
    },
    casual: {
      ru: 'Что́-то у меня́ голова́ боли́т.',
      kana: 'シュトータ ウ ミニャー ガラヴァー バリート',
      pronNote: 'Что́-то は「なんだか・ちょっと」のニュアンスで、「シュトータ」と発音します。',
      chunks: ['Что́-то', 'у меня́', 'голова́ боли́т.']
    },
    words: [
      { lemma: 'боле́ть', meaning: '痛む・病気になる', pos: 'verb', posLabel: '動・不完', forms: '痛む: боли́т / боля́т' },
      { lemma: 'голова́', meaning: '頭', pos: 'noun', posLabel: '名・女', forms: '生: головы́ / 対: го́лову' }
    ]
  },
  {
    id: 'c24',
    category: 'feelings',
    categoryLabel: '体調・感情',
    ja: 'お会いできて本当に嬉しいです！',
    formal: {
      ru: 'Я о́чень рад сно́ва вас ви́деть!',
      kana: 'ヤー オーチン ラート スノーヴァ ヴァス ヴィージェチ',
      pronNote: '女性話者の場合は рад → ра́да（ラーダ）に変えます。',
      chunks: ['Я о́чень рад', 'сно́ва', 'вас ви́деть!']
    },
    casual: {
      ru: 'Как же я рад тебя́ ви́деть!',
      kana: 'カーク ジェ ヤー ラート チビャー ヴィージェチ',
      pronNote: '強意の小詞 же を添えると「なんて嬉しいんだろう！」と感情がこもります。',
      chunks: ['Как же', 'я рад', 'тебя́ ви́деть!']
    },
    words: [
      { lemma: 'сно́ва', meaning: '再び・また', pos: 'other', posLabel: '副', forms: '不変化（副詞）' }
    ]
  },
  {
    id: 'c25',
    category: 'feelings',
    categoryLabel: '体調・感情',
    ja: 'ご心配なく、きっとうまくいきますよ。',
    formal: {
      ru: 'Не волну́йтесь, всё бу́дет хорошо́.',
      kana: 'ニ ヴァルヌーイチェシ フショ ブーヂェト ハラショー',
      pronNote: 'волну́йтесь の語末 -сь は柔らかく「シ」と息を抜くように発音します。',
      chunks: ['Не волну́йтесь,', 'всё бу́дет', 'хорошо́.']
    },
    casual: {
      ru: 'Не пережива́й, всё бу́дет хорошо́!',
      kana: 'ニ ピリジヴァーイ フショ ブーヂェト ハラショー',
      pronNote: 'пережива́й は友人同士でよく使う「心配するな・くよくよするな」です。',
      chunks: ['Не пережива́й,', 'всё бу́дет', 'хорошо́!']
    },
    words: [
      { lemma: 'волнова́ться', meaning: '心配する・緊張する', pos: 'verb', posLabel: '動・不完', forms: 'я волну́юсь / они́ волну́ются' }
    ]
  },

  // --- 6. 相槌・聞き返し (5) ---
  {
    id: 'c26',
    category: 'reactions',
    categoryLabel: '相槌・聞き返し',
    ja: 'すみません、もう一度言っていただけますか？',
    formal: {
      ru: 'Повтори́те, пожа́луйста, ещё раз.',
      kana: 'パフタリーチェ パジャールスタ イショ ラス',
      pronNote: 'Повтори́те の в は無声子音 т の前で「フ」になり、ещё は「イショ」と読みます。',
      chunks: ['Повтори́те,', 'пожа́луйста,', 'ещё раз.']
    },
    casual: {
      ru: 'Повтори́ ещё раз, пожа́луйста.',
      kana: 'パフタリー イショ ラス パジャールスタ',
      pronNote: 'раз の語末 з は無声化して「ス」になり「ラス」と発音します。',
      chunks: ['Повтори́', 'ещё раз,', 'пожа́луйста.']
    },
    words: [
      { lemma: 'повтори́ть', meaning: '繰り返す・もう一度言う', pos: 'verb', posLabel: '動・完', forms: 'я повторю́ / они́ повторя́т' }
    ]
  },
  {
    id: 'c27',
    category: 'reactions',
    categoryLabel: '相槌・聞き返し',
    ja: 'もう少しゆっくり話していただけますか？',
    formal: {
      ru: 'Говори́те, пожа́луйста, поме́дленнее.',
      kana: 'ガヴァリーチェ パジャールスタ パメードリンニエ',
      pronNote: 'Говори́те の前半2つの о はどちらも無強勢で「ア」になり「ガヴァリーチェ」と読みます。',
      chunks: ['Говори́те,', 'пожа́луйста,', 'поме́дленнее.']
    },
    casual: {
      ru: 'Говори́ поме́дленнее, ла́дно?',
      kana: 'ガヴァリー パメードリンニエ ラードナ',
      pronNote: '文末の ла́дно? は親しい間柄で「いいよね？／わかった？」と確認する定番表現です。',
      chunks: ['Говори́', 'поме́дленнее,', 'ла́дно?']
    },
    words: [
      { lemma: 'ме́дленно', meaning: 'ゆっくりと（比較級: ме́дленнее）', pos: 'other', posLabel: '副', forms: '比較級: (по)ме́дленнее' }
    ]
  },
  {
    id: 'c28',
    category: 'reactions',
    categoryLabel: '相槌・聞き返し',
    ja: '本当ですか？それはとても面白いですね！',
    formal: {
      ru: 'Пра́вда? Э́то о́чень интере́сно!',
      kana: 'プラーヴダ？エータ オーチン インチェレースナ',
      pronNote: 'интере́сно の語末 о は「ア」に弱化します。疑問の Пра́вда? は語尾を鋭く上げます。',
      chunks: ['Пра́вда?', 'Э́то о́чень', 'интере́сно!']
    },
    casual: {
      ru: 'Серьёзно? Ка́к кру́то!',
      kana: 'シリョーズナ？カーク クルータ',
      pronNote: 'кру́то は若者・友人同士の定番リアクション「すごい！／かっこいい！」です。',
      chunks: ['Серьёзно?', 'Ка́к', 'кру́то!']
    },
    words: [
      { lemma: 'пра́вда', meaning: '本当・真実', pos: 'noun', posLabel: '名・女', forms: '生: пра́вды / 対: пра́вду' }
    ]
  },
  {
    id: 'c29',
    category: 'reactions',
    categoryLabel: '相槌・聞き返し',
    ja: 'おっしゃる通りです、完全に同意します。',
    formal: {
      ru: 'Я с ва́ми по́лностью согла́сен.',
      kana: 'ヤー ス ヴァーミ ポールナスチュ サグラーシン',
      pronNote: 'согла́сен（男性話者）／согла́сна（女性話者）。語頭 о は「ア」に弱化します。',
      chunks: ['Я с ва́ми', 'по́лностью', 'согла́сен.']
    },
    casual: {
      ru: 'То́чно! Я с тобо́й согла́сен.',
      kana: 'トーチナ！ヤー ス タボーイ サグラーシン',
      pronNote: 'То́чно! は「その通り！／まさに！」と強く共感するときの便利な相槌です。',
      chunks: ['То́чно!', 'Я с тобо́й', 'согла́сен.']
    },
    words: [
      { lemma: 'согла́сен', meaning: '賛成だ・同意する（女: согла́сна）', pos: 'adj', posLabel: '形・短', forms: '男: согла́сен / 女: согла́сна / 複: согла́сны' }
    ]
  },
  {
    id: 'c30',
    category: 'reactions',
    categoryLabel: '相槌・聞き返し',
    ja: 'すみません、よく分かりませんでした。',
    formal: {
      ru: 'Извини́те, я не совсе́м по́нял.',
      kana: 'イズヴィニーチェ ヤー ニ サフセーム ポーニャル',
      pronNote: 'совсе́м の в は無声化して「フ」に。女性話者は по́нял → поняла́（語尾強勢！）。',
      chunks: ['Извини́те,', 'я не совсе́м', 'по́нял.']
    },
    casual: {
      ru: 'Подожди́, я не по́нял.',
      kana: 'パダジュジー ヤー ニ ポーニャル',
      pronNote: 'Подожди́ は前の2つの о が「ア」になり「パダジュジー」と発音します。',
      chunks: ['Подожди́,', 'я не', 'по́нял.']
    },
    words: [
      { lemma: 'поня́ть', meaning: '理解する・わかる（完了体）', pos: 'verb', posLabel: '動・完', forms: '過去: по́нял / поняла́ / по́няли' }
    ]
  }
];

export function createConversationController({ onVocabChanged, onStatsChanged, showToast, openWordDetail }) {
  const stageEl = document.getElementById('conv-stage');
  const categoryBarEl = document.getElementById('conv-category-bar');
  const regFormalBtn = document.getElementById('btn-conv-formal');
  const regCasualBtn = document.getElementById('btn-conv-casual');
  const modeCardBtn = document.getElementById('btn-conv-mode-cards');
  const modeChunkBtn = document.getElementById('btn-conv-mode-chunks');

  const state = {
    category: 'all',
    register: 'formal', // 'formal' (вы) | 'casual' (ты)
    mode: 'cards',      // 'cards' | 'chunks'
    queue: [],
    index: 0,
    // Chunk quiz state
    shuffledChunks: [],
    placedChunks: [],   // array of { idx, text }
    quizChecked: false,
    quizCorrect: false,
    quizCombo: 0
  };

  function play(kind) {
    playHapticSound(kind, loadSettings().soundEnabled);
  }

  function buildQueue(keepId = null) {
    const filtered = CONVERSATION_PHRASES.filter(
      (p) => state.category === 'all' || p.category === state.category
    );
    state.queue = state.mode === 'chunks' ? shuffleArray(filtered) : filtered;
    if (keepId) {
      const idx = state.queue.findIndex((p) => p.id === keepId);
      state.index = idx >= 0 ? idx : 0;
    } else if (state.index >= state.queue.length) {
      state.index = 0;
    }
    resetChunkDraft();
  }

  function currentPhrase() {
    return state.queue[state.index] || null;
  }

  function getActiveVariant(phrase) {
    return state.register === 'casual' ? phrase.casual : phrase.formal;
  }

  function getAltVariant(phrase) {
    return state.register === 'casual' ? phrase.formal : phrase.casual;
  }

  function resetChunkDraft() {
    const p = currentPhrase();
    if (!p) {
      state.shuffledChunks = [];
      state.placedChunks = [];
      state.quizChecked = false;
      state.quizCorrect = false;
      return;
    }
    const v = getActiveVariant(p);
    // Ensure shuffled order differs from original when possible
    let shuffled = shuffleArray(v.chunks);
    if (v.chunks.length > 1 && shuffled.every((c, i) => c === v.chunks[i])) {
      shuffled = [...v.chunks.slice(1), v.chunks[0]];
    }
    state.shuffledChunks = shuffled;
    state.placedChunks = [];
    state.quizChecked = false;
    state.quizCorrect = false;
  }

  function handleWordStock(wordObj, phrase) {
    const existing = findVocabByLemma(wordObj.lemma);
    if (existing) {
      play('tap');
      openWordDetail(existing);
      return;
    }
    const active = getActiveVariant(phrase);
    const { word } = upsertVocabWord({
      lemma: wordObj.lemma,
      meaning: wordObj.meaning,
      pos: wordObj.pos,
      posLabel: wordObj.posLabel,
      forms: wordObj.forms,
      contextSentence: active.ru,
      contextJa: phrase.ja,
      sourceQuestionId: phrase.id
    });
    play('stock');
    onVocabChanged({ animateBadge: true });
    showToast(`「${word.lemma}」をマイ単語帳に追加しました`, 'success');
    render();
  }

  function renderWordChips(phrase) {
    const words = phrase.words || [];
    if (!words.length) return '';
    return `
      <div class="word-stock-section" style="margin-top:14px; margin-bottom:0;">
        <div class="word-stock-head">
          <span class="word-stock-title">📌 フレーズ内の重要語（タップで単語帳へ）</span>
        </div>
        <div class="word-chip-list">
          ${words.map((w) => {
            const stocked = Boolean(findVocabByLemma(w.lemma));
            return `
              <button type="button" class="word-chip word-chip-sm${stocked ? ' is-stocked' : ''}" data-conv-stock="${escapeHtml(w.lemma)}">
                <span class="word-chip-icon" aria-hidden="true">${stocked ? '✓' : '＋'}</span>
                <span class="word-chip-lemma">${escapeHtml(w.lemma)}</span>
                <span class="word-chip-pos">${escapeHtml(w.posLabel || '')}</span>
                <span class="word-chip-sub">${escapeHtml(w.meaning)}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function markPhraseStatus(phraseId, status) {
    const map = loadConvStatus();
    map[phraseId] = status;
    saveConvStatus(map);
    recordActivity(1);
    onStatsChanged();
    play(status === 'known' ? 'swipeRight' : 'swipeLeft');
    showToast(status === 'known' ? '「覚えた」にマークしました！' : '「要練習」にマークしました', status === 'known' ? 'success' : 'info');
    if (state.index < state.queue.length - 1) {
      state.index += 1;
    } else {
      state.index = 0;
    }
    render();
  }

  function placeChunk(idx) {
    if (state.quizChecked) return;
    if (state.placedChunks.some((item) => item.idx === idx)) return;
    state.placedChunks.push({ idx, text: state.shuffledChunks[idx] });
    play('place');
    render();
  }

  function removeChunk(pos) {
    if (state.quizChecked) return;
    state.placedChunks.splice(pos, 1);
    play('remove');
    render();
  }

  function checkChunkQuiz() {
    const p = currentPhrase();
    if (!p || state.quizChecked) return;
    const v = getActiveVariant(p);
    if (state.placedChunks.length !== v.chunks.length) return;

    const ok = state.placedChunks.every((item, i) => item.text === v.chunks[i]);
    state.quizChecked = true;
    state.quizCorrect = ok;
    if (ok) {
      state.quizCombo += 1;
      play('correct');
      speakRussian(v.ru, loadSettings().speechRate);
    } else {
      state.quizCombo = 0;
      play('wrong');
    }
    recordActivity(1);
    onStatsChanged();
    render();
  }

  function render() {
    if (!stageEl) return;
    const p = currentPhrase();
    if (!p) return;

    const active = getActiveVariant(p);
    const alt = getAltVariant(p);
    const statusMap = loadConvStatus();
    const knownCount = Object.values(statusMap).filter((s) => s === 'known').length;
    const curStatus = statusMap[p.id] || 'new';
    const regBadge = state.register === 'formal' ? '🎩 丁寧（вы）' : '😊 カジュアル（ты）';
    const altLabel = state.register === 'formal' ? '😊 カジュアル (ты) では:' : '🎩 丁寧 (вы) では:';

    if (state.mode === 'cards') {
      const statusPill =
        curStatus === 'known'
          ? '<span class="status-pill status-mastered">覚えた ✓</span>'
          : curStatus === 'practice'
          ? '<span class="status-pill status-review">要練習 ↺</span>'
          : '<span class="status-pill status-new">未チェック</span>';

      stageEl.innerHTML = `
        <div class="drill-stats-strip">
          <div class="drill-stat-pill">💬 覚えたフレーズ: <strong>${knownCount} / ${CONVERSATION_PHRASES.length}</strong></div>
          <div class="drill-stat-pill">${regBadge}</div>
        </div>

        <article class="conv-card" id="active-conv-card">
          <div class="puzzle-meta-row">
            <div class="puzzle-meta-left">
              <span class="puzzle-counter">${state.index + 1} / ${state.queue.length}</span>
              <span class="badge badge-primary">${escapeHtml(p.categoryLabel)}</span>
              ${statusPill}
            </div>
            <div class="conv-audio-group">
              <button type="button" class="speak-btn" id="btn-conv-speak-normal" aria-label="通常速度で再生">🔊 発音</button>
              <button type="button" class="btn btn-ghost btn-xs" id="btn-conv-speak-slow" title="0.7倍速でシャドーイング再生">🐢 ゆっくり</button>
            </div>
          </div>

          <p class="puzzle-prompt-ja">${escapeHtml(p.ja)}</p>

          <div class="conv-phrase-box">
            <div class="conv-phrase-ru ru-text">${escapeHtml(active.ru)}</div>
            <div class="conv-phrase-kana">${escapeHtml(active.kana)}</div>
          </div>

          <div class="conv-pron-note">
            <span class="conv-pron-tag">👄 発音ギャップ注釈</span>
            <span>${escapeHtml(active.pronNote)}</span>
          </div>

          <div class="conv-alt-box">
            <span class="conv-alt-label">${altLabel}</span>
            <span class="conv-alt-ru ru-text">${escapeHtml(alt.ru)}</span>
            <button type="button" class="speak-btn speak-btn-icon" id="btn-conv-speak-alt" title="対になる表現を発音" aria-label="対になる表現を発音">🔊</button>
          </div>

          ${renderWordChips(p)}

          <div class="conv-card-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="btn-conv-prev">← 前へ</button>
            <div class="conv-mark-group">
              <button type="button" class="swipe-btn swipe-btn-left" id="btn-conv-practice">要練習 ↺</button>
              <button type="button" class="swipe-btn swipe-btn-right" id="btn-conv-known">覚えた ✓</button>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-conv-next">次へ →</button>
          </div>
        </article>
      `;

      stageEl.querySelector('#btn-conv-speak-normal')?.addEventListener('click', () => {
        play('tap');
        speakRussian(active.ru, loadSettings().speechRate);
      });
      stageEl.querySelector('#btn-conv-speak-slow')?.addEventListener('click', () => {
        play('tap');
        speakRussian(active.ru, 0.7);
      });
      stageEl.querySelector('#btn-conv-speak-alt')?.addEventListener('click', () => {
        play('tap');
        speakRussian(alt.ru, loadSettings().speechRate);
      });
      stageEl.querySelector('#btn-conv-prev')?.addEventListener('click', () => {
        play('tap');
        state.index = (state.index - 1 + state.queue.length) % state.queue.length;
        render();
      });
      stageEl.querySelector('#btn-conv-next')?.addEventListener('click', () => {
        play('tap');
        state.index = (state.index + 1) % state.queue.length;
        render();
      });
      stageEl.querySelector('#btn-conv-practice')?.addEventListener('click', () => markPhraseStatus(p.id, 'practice'));
      stageEl.querySelector('#btn-conv-known')?.addEventListener('click', () => markPhraseStatus(p.id, 'known'));
    } else {
      // --- CHUNK ORDERING SPEED QUIZ ---
      const usedSet = new Set(state.placedChunks.map((item) => item.idx));
      const allPlaced = state.placedChunks.length === active.chunks.length;

      stageEl.innerHTML = `
        <div class="drill-stats-strip">
          <div class="drill-stat-pill ${state.quizCombo >= 3 ? 'is-hot' : ''}">🔥 連続コンボ: <strong>${state.quizCombo}</strong></div>
          <div class="drill-stat-pill">${regBadge}</div>
        </div>

        <article class="conv-card" id="active-conv-chunk-card">
          <div class="puzzle-meta-row">
            <div class="puzzle-meta-left">
              <span class="puzzle-counter">${state.index + 1} / ${state.queue.length}</span>
              <span class="badge badge-primary">${escapeHtml(p.categoryLabel)}</span>
              <span class="pos-pill">チャンク並べ替え</span>
            </div>
            <button type="button" class="speak-btn speak-btn-icon" id="btn-chunk-speak" title="お手本音声を聞く" aria-label="お手本音声を聞く">🔊</button>
          </div>

          <p class="puzzle-prompt-ja">${escapeHtml(p.ja)}</p>

          <div class="chunk-answer-tray${state.quizChecked ? (state.quizCorrect ? ' is-correct' : ' is-wrong') : ''}" id="chunk-answer-tray">
            ${state.placedChunks.length
              ? state.placedChunks.map((item, pos) => `
                  <button type="button" class="chunk-pill is-placed ru-text" data-remove-chunk="${pos}" ${state.quizChecked ? 'disabled' : ''}>${escapeHtml(item.text)}</button>
                `).join('')
              : '<span class="chunk-placeholder">下の意味ブロックを順番にタップして会話文を組み立てよう</span>'}
          </div>

          ${!state.quizChecked ? `
            <div class="chunk-bank" id="chunk-bank">
              ${state.shuffledChunks.map((chunk, idx) => `
                <button type="button" class="puzzle-tile ru-text${usedSet.has(idx) ? ' is-used' : ''}" data-place-chunk="${idx}" ${usedSet.has(idx) ? 'disabled' : ''}>${escapeHtml(chunk)}</button>
              `).join('')}
            </div>

            <div class="puzzle-actions">
              <button type="button" class="btn btn-ghost btn-sm" id="btn-chunk-clear">やり直す</button>
              <button type="button" class="btn btn-primary" id="btn-chunk-check" ${allPlaced ? '' : 'disabled'}>判定する</button>
            </div>
          ` : `
            <div class="drill-feedback ${state.quizCorrect ? 'is-correct' : 'is-wrong'}" style="margin-top:14px;">
              <div class="drill-feedback-head">
                <strong>${state.quizCorrect ? '✓ 正解！自然な語順で組み立てられました' : '✕ 惜しい！正しい語順を確認しましょう'}</strong>
              </div>
              <div class="conv-phrase-box" style="margin:10px 0;">
                <div class="conv-phrase-ru ru-text">${escapeHtml(active.ru)}</div>
                <div class="conv-phrase-kana">${escapeHtml(active.kana)}</div>
              </div>
              <div class="conv-pron-note">
                <span class="conv-pron-tag">👄 発音ポイント</span>
                <span>${escapeHtml(active.pronNote)}</span>
              </div>
              ${renderWordChips(p)}
              <div class="drill-next-row" style="margin-top:14px;">
                <button type="button" class="btn btn-primary" id="btn-chunk-next">次のフレーズへ →</button>
              </div>
            </div>
          `}
        </article>
      `;

      stageEl.querySelectorAll('[data-place-chunk]').forEach((btn) => {
        btn.addEventListener('click', () => placeChunk(Number(btn.dataset.placeChunk)));
      });
      stageEl.querySelectorAll('[data-remove-chunk]').forEach((btn) => {
        btn.addEventListener('click', () => removeChunk(Number(btn.dataset.removeChunk)));
      });
      stageEl.querySelector('#btn-chunk-clear')?.addEventListener('click', () => {
        play('remove');
        state.placedChunks = [];
        render();
      });
      stageEl.querySelector('#btn-chunk-check')?.addEventListener('click', checkChunkQuiz);
      stageEl.querySelector('#btn-chunk-speak')?.addEventListener('click', () => {
        play('tap');
        speakRussian(active.ru, loadSettings().speechRate);
      });
      stageEl.querySelector('#btn-chunk-next')?.addEventListener('click', () => {
        play('tap');
        state.index = (state.index + 1) % state.queue.length;
        resetChunkDraft();
        render();
      });
    }

    // Bind one-tap word stocking chips (shared across both modes)
    stageEl.querySelectorAll('[data-conv-stock]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const wordObj = (p.words || []).find((w) => w.lemma === btn.dataset.convStock);
        if (wordObj) handleWordStock(wordObj, p);
      });
    });
  }

  // Category filter bar
  categoryBarEl?.addEventListener('click', (e) => {
    const pill = e.target.closest('[data-conv-cat]');
    if (!pill) return;
    play('tap');
    state.category = pill.dataset.convCat;
    categoryBarEl.querySelectorAll('[data-conv-cat]').forEach((b) => b.classList.toggle('is-active', b === pill));
    state.index = 0;
    buildQueue();
    render();
  });

  // Register toggle (вы <-> ты)
  function setRegister(nextReg) {
    if (state.register === nextReg) return;
    play('flip');
    state.register = nextReg;
    regFormalBtn?.classList.toggle('is-active', nextReg === 'formal');
    regCasualBtn?.classList.toggle('is-active', nextReg === 'casual');
    resetChunkDraft();
    render();
  }
  regFormalBtn?.addEventListener('click', () => setRegister('formal'));
  regCasualBtn?.addEventListener('click', () => setRegister('casual'));

  // Practice mode toggle (Cards <-> Chunks)
  function setMode(nextMode) {
    if (state.mode === nextMode) return;
    play('tap');
    state.mode = nextMode;
    modeCardBtn?.classList.toggle('is-active', nextMode === 'cards');
    modeChunkBtn?.classList.toggle('is-active', nextMode === 'chunks');
    const keepId = currentPhrase()?.id || null;
    buildQueue(keepId);
    render();
  }
  modeCardBtn?.addEventListener('click', () => setMode('cards'));
  modeChunkBtn?.addEventListener('click', () => setMode('chunks'));

  return {
    init() {
      buildQueue();
      render();
    },
    refresh() {
      render();
    }
  };
}
