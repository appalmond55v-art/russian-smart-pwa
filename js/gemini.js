// Gemini Interactions API (v1/interactions) structured JSON client

import { loadSettings } from './storage.js';

const INTERACTIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1/interactions';

function extractTextFromInteraction(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (Array.isArray(data.steps)) {
    const texts = [];
    for (const step of data.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item?.type === 'text' && typeof item.text === 'string') {
            texts.push(item.text);
          }
        }
      }
    }
    if (texts.length) return texts.join('').trim();
  }
  if (Array.isArray(data.outputs)) {
    const last = data.outputs[data.outputs.length - 1];
    if (last?.text) return String(last.text).trim();
  }
  return '';
}

function parseJsonResponse(text) {
  const cleaned = String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

async function callGeminiStructured({ prompt, schema, apiKeyOverride, modelOverride }) {
  const settings = loadSettings();
  const apiKey = (apiKeyOverride ?? settings.apiKey ?? '').trim();
  const model = (modelOverride || settings.model || 'gemini-4-hydrogen').trim();

  if (!apiKey) {
    const err = new Error('Gemini APIキーが未設定です。設定画面からAPIキーを登録してください。');
    err.code = 'NO_API_KEY';
    throw err;
  }

  const body = {
    model,
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema
    }
  };

  const res = await fetch(INTERACTIONS_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || detail;
    } catch {
      // keep status text
    }
    throw new Error(`Gemini APIエラー: ${detail}`);
  }

  const data = await res.json();
  const rawText = extractTextFromInteraction(data);
  if (!rawText) {
    throw new Error('AIから有効な応答テキストを取得できませんでした。');
  }
  return parseJsonResponse(rawText);
}

// 1. Auto-complete a Russian vocabulary card from any word (dictionary or inflected form)
export async function autoCompleteWordCard(rawWord) {
  const inputWord = String(rawWord || '').trim();
  if (!inputWord) {
    throw new Error('ロシア語の単語を入力してください。');
  }

  const schema = {
    type: 'object',
    properties: {
      lemma: {
        type: 'string',
        description: 'ロシア語の辞書形（原型）。母音の直後に結合アクセント記号 U+0301（例: кни́га, чита́ть）を必ず付与。ё はアクセント記号不要。'
      },
      meaning: {
        type: 'string',
        description: '簡潔で自然な日本語訳（1〜3語程度）'
      },
      pos: {
        type: 'string',
        enum: ['noun', 'verb', 'adj', 'other'],
        description: '品詞カテゴリ'
      },
      posLabel: {
        type: 'string',
        description: '短い日本語品詞・性ラベル（例: 名・女, 名・男, 名・中, 名・複, 動・不完, 動・完, 形, 副, 前）'
      },
      forms: {
        type: 'string',
        description: '主要変化形（アクセント記号付き）。名詞なら「生: ... / 対: ...」、動詞なら「я ... / они́ ...」、形容詞なら「男: ... / 女: ... / 中: ...」。'
      },
      contextSentence: {
        type: 'string',
        description: 'この単語を自然に用いた短いロシア語例文（A1〜B1レベル、アクセント記号 U+0301 付き）'
      },
      contextJa: {
        type: 'string',
        description: '例文の自然な日本語訳'
      }
    },
    required: ['lemma', 'meaning', 'pos', 'posLabel', 'forms', 'contextSentence', 'contextJa']
  };

  const prompt = `あなたは日本語話者向けのロシア語文法・辞書エキスパートです。
次の入力語（辞書形でも格変化・活用形でも可）を解析し、学習用フラッシュカードデータをJSON形式で返してください。

入力語: ${inputWord}

厳守事項:
- 変化形が入力された場合は必ず正しい原型（辞書形・不定形・男性単数主格）に戻して lemma に入れること。
- lemma, forms, contextSentence のロシア語単語（2音節以上、ёを含まない語）には必ず結合アクセント記号 U+0301（例: кни́га）を付けること。
- 名詞は必ず性と主要格変化（生格・対格）、動詞は完了/不完了と「я ... / они́ ...」の活用を明記すること。`;

  return callGeminiStructured({ prompt, schema });
}

// 2. Generate 2 extra Russian example sentences for Flashcard Up-Swipe
export async function generateExtraExamples(wordCard) {
  const schema = {
    type: 'object',
    properties: {
      examples: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            ru: { type: 'string', description: 'アクセント記号 U+0301 付きの自然なロシア語例文' },
            ja: { type: 'string', description: '自然な日本語訳' },
            note: { type: 'string', description: 'この文で使われている格変化や活用のワンポイント解説（25文字以内）' }
          },
          required: ['ru', 'ja', 'note']
        }
      }
    },
    required: ['examples']
  };

  const prompt = `あなたはロシア語教師です。次のロシア語単語について、既出の例文とは異なるシチュエーションの自然な例文をちょうど2つ作成してください。

単語: ${wordCard.lemma} (${wordCard.posLabel || wordCard.pos})
意味: ${wordCard.meaning}
主要変化形: ${wordCard.forms || 'なし'}
既存の例文: ${wordCard.contextSentence || 'なし'}

厳守事項:
- 2つの例文は互いに異なる格変化・時制・人称を使うと学習効果が高まります。
- ロシア語の単語には結合アクセント記号 U+0301 を正しく付けてください（ё は不要）。
- 日本語訳と短い文法ポイント（note）を添えてください。`;

  const result = await callGeminiStructured({ prompt, schema });
  const list = Array.isArray(result.examples) ? result.examples.slice(0, 2) : [];
  if (!list.length) {
    throw new Error('例文を生成できませんでした。');
  }
  return list;
}

// 3. Generate a related Russian context puzzle question (Puzzle Up-Swipe / AI New Question)
export async function generateRelatedPuzzle({ category = '格変化・動詞活用', level = 'A2', referenceSentence = '' } = {}) {
  const schema = {
    type: 'object',
    properties: {
      category: { type: 'string' },
      categoryKey: { type: 'string', enum: ['cases', 'verbs'] },
      level: { type: 'string', enum: ['A1', 'A2', 'B1'] },
      promptJa: { type: 'string' },
      sentenceParts: {
        type: 'array',
        items: { type: ['string', 'null'] },
        description: 'null が空欄位置。必ず空欄（null）は2つ含めること。'
      },
      blanks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            hint: { type: 'string' }
          },
          required: ['answer', 'hint']
        }
      },
      tiles: {
        type: 'array',
        items: { type: 'string' },
        description: '正解2語＋紛らわしい誤答3語＝計5枚のパズルタイル'
      },
      fullSentence: { type: 'string' },
      explanation: { type: 'string' },
      distractorList: {
        type: 'array',
        description: 'tiles に含まれる不正解選択肢（3語）それぞれの1行文法理由',
        items: {
          type: 'object',
          properties: {
            tile: { type: 'string', description: 'tiles 内の不正解タイル文字列' },
            reason: { type: 'string', description: 'その形が何格・何人称で、なぜこの空欄に入らないかの1行解説（日本語）' }
          },
          required: ['tile', 'reason']
        }
      },
      words: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            lemma: { type: 'string' },
            meaning: { type: 'string' },
            pos: { type: 'string', enum: ['noun', 'verb', 'adj', 'other'] },
            posLabel: { type: 'string' },
            forms: { type: 'string' },
            showInPrompt: { type: 'boolean' }
          },
          required: ['lemma', 'meaning', 'pos', 'posLabel', 'forms', 'showInPrompt']
        }
      }
    },
    required: ['category', 'categoryKey', 'level', 'promptJa', 'sentenceParts', 'blanks', 'tiles', 'fullSentence', 'explanation', 'distractorList', 'words']
  };

  const prompt = `あなたはロシア語検定対策の作問者です。日本語話者向けに、文脈穴埋めパズル問題を1問新しく作成してJSONで返してください。
テーマ: ${category}
レベル: ${level}
参考文（別の文にしてください）: ${referenceSentence || 'なし'}

厳守事項:
- sentenceParts には null（空欄）をちょうど2つ含め、blanks 配列の長さと一致させること。
- sentenceParts の null に blanks[0].answer, blanks[1].answer を順に当てはめると fullSentence と完全一致すること。
- tiles には正解2語を必ず含み、同じ語の別の格変化・活用など紛らわしい選択肢3語を加えて計5個にすること。
- distractorList には不正解選択肢3語すべてについて、その選択肢が「何格・何人称・どの語形であり、なぜこの文脈では不適切か」を1行の日本語で必ず記載すること。
- ロシア語には結合アクセント記号 U+0301 を正しく付与すること。
- words にはこの文の重要単語を2〜3語含めること（名詞は「生: ... / 対: ...」、動詞は「я ... / они́ ...」）。`;

  const q = await callGeminiStructured({ prompt, schema });
  const nullCount = (q.sentenceParts || []).filter((p) => p === null).length;
  if (!Array.isArray(q.blanks) || q.blanks.length === 0 || nullCount !== q.blanks.length) {
    throw new Error('生成された問題の空欄構造が不正でした。もう一度お試しください。');
  }
  // Ensure every answer exists in tiles
  const tileSet = new Set(q.tiles || []);
  for (const b of q.blanks) tileSet.add(b.answer);
  q.tiles = Array.from(tileSet);

  // Convert distractorList into distractorReasons map compatible with questions.json
  const reasonMap = {};
  if (Array.isArray(q.distractorList)) {
    for (const item of q.distractorList) {
      if (item && typeof item.tile === 'string' && typeof item.reason === 'string' && item.reason.trim()) {
        reasonMap[item.tile.trim()] = item.reason.trim();
      }
    }
  }
  delete q.distractorList;
  q.distractorReasons = reasonMap;
  return q;
}

// 4. Connection test
export async function testGeminiConnection(apiKey, model) {
  const schema = {
    type: 'object',
    properties: {
      ok: { type: 'boolean' },
      greeting: { type: 'string' }
    },
    required: ['ok', 'greeting']
  };
  return callGeminiStructured({
    prompt: 'Respond with ok=true and a short Russian greeting with stress mark in greeting.',
    schema,
    apiKeyOverride: apiKey,
    modelOverride: model
  });
}

// 5. Generate a Russian composition prompt (Theme / A1-A2) with dictionary-form-only hints
export async function generateCompositionPrompt({ theme = 'すべて', level = 'A1〜A2' } = {}) {
  const schema = {
    type: 'object',
    properties: {
      promptJa: {
        type: 'string',
        description: 'ロシア語に訳すための自然で短い日本語のお題（1文、露検4級〜3級レベル）'
      },
      targetGrammar: {
        type: 'string',
        description: 'このお題で意識すべき文法ポイント（20文字以内。例: 前置詞 в + 前置格）'
      },
      hintLemmas: {
        type: 'array',
        description: 'お題の英訳ならぬ露訳に使える主要単語の辞書形（原型のみ・絶対に活用/格変化させないこと）2〜4語',
        items: {
          type: 'object',
          properties: {
            lemma: { type: 'string', description: 'アクセント記号 U+0301 付きの辞書形（原型）' },
            meaning: { type: 'string', description: '簡潔な日本語訳' },
            posLabel: { type: 'string', description: '品詞・性（例: 名・女, 動・不完, 形）' }
          },
          required: ['lemma', 'meaning', 'posLabel']
        }
      }
    },
    required: ['promptJa', 'targetGrammar', 'hintLemmas']
  };

  const prompt = `あなたはロシア語検定4級〜3級（CEFR A1〜A2）の作問教師です。
次の文法テーマに沿った、短くて実用的な日本語の露作文お題を1問作成し、JSONで返してください。

テーマ: ${theme}
レベル: ${level}

厳守事項:
- promptJa は日常でよく使う自然な1文（15〜35文字程度の日本語）にすること。
- hintLemmas には答えの文ではなく、使う単語の「辞書形（原型・不定形・単数主格）」のみを結合アクセント記号 U+0301 付き（ё は不要）で2〜4語入れること。`;

  return callGeminiStructured({ prompt, schema });
}

// 6. Grade a user's Russian composition with structured verdict, natural answer, grammar points & native paraphrase
export async function gradeRussianComposition({ promptJa = '', userRu = '', requiredWords = [] } = {}) {
  const cleanUserRu = String(userRu || '').trim();
  if (!cleanUserRu) {
    throw new Error('添削するロシア語文を入力してください。');
  }

  const schema = {
    type: 'object',
    properties: {
      verdict: {
        type: 'string',
        enum: ['perfect', 'good', 'needs_fix'],
        description: 'perfect=文法・語彙ともに自然で正確, good=軽微な不自然さはあるが意味は十分通じる, needs_fix=格変化・活用・語彙に明確な修正が必要'
      },
      naturalRu: {
        type: 'string',
        description: '最も自然で正しいロシア語解答（結合アクセント記号 U+0301 付き、ё は不要）'
      },
      naturalJa: {
        type: 'string',
        description: 'naturalRu に対応する自然な日本語訳'
      },
      grammarPoints: {
        type: 'array',
        items: { type: 'string' },
        description: '文法・格変化・動詞活用・語順・綴りの具体的な解説ポイント（日本語で2〜4項目）'
      },
      alternativeRu: {
        type: 'string',
        description: 'ネイティブがよく使う別の自然な言い換え表現1つ（結合アクセント記号 U+0301 付き）'
      },
      alternativeNote: {
        type: 'string',
        description: '別表現のニュアンス解説（30文字以内）'
      },
      keyWord: {
        type: 'object',
        description: 'この文を単語帳に保存する際の代表単語（辞書形・主要変化形付き）',
        properties: {
          lemma: { type: 'string' },
          meaning: { type: 'string' },
          pos: { type: 'string', enum: ['noun', 'verb', 'adj', 'other'] },
          posLabel: { type: 'string' },
          forms: { type: 'string' }
        },
        required: ['lemma', 'meaning', 'pos', 'posLabel', 'forms']
      }
    },
    required: ['verdict', 'naturalRu', 'naturalJa', 'grammarPoints', 'alternativeRu', 'alternativeNote', 'keyWord']
  };

  const reqLine = requiredWords.length
    ? `指定単語（マイ単語帳連動）: ${requiredWords.map((w) => `${w.lemma}（${w.meaning}）`).join('、')}`
    : '指定単語: なし';

  const prompt = `あなたは日本語話者に優しく的確に教えるロシア語ネイティブ講師です。
学習者が書いたロシア語文を添削し、JSON形式で返してください。

日本語のお題・言いたい意味: ${promptJa || '（自由作文：ロシア語文から意図を汲み取って添削してください）'}
${reqLine}
学習者のロシア語文: ${cleanUserRu}

採点・添削の厳守事項:
- 学習者の入力にアクセント記号（́）が無くても減点しないこと（通常のスマホ入力ではアクセント記号を打たないため）。
- е と ё の表記ゆれも基本的には許容し、必要なら補足にとどめること。
- 格変化・前置詞の支配格・動詞の人称活用・体の選択・綴りミスがあれば、どこをどう直すべきか grammarPoints に分かりやすく箇条書きで説明すること。
- perfect の場合でも「なぜこの格・活用が素晴らしいか」を1〜2点褒めつつ解説すること。
- naturalRu, alternativeRu, keyWord.lemma, keyWord.forms には結合アクセント記号 U+0301 を正しく付与すること（ё は不要）。`;

  return callGeminiStructured({ prompt, schema });
}
