// Клиент для обращения к VPS API (AnyModel + автоматический резерв OpenRouter)
const WORKER_URL = 'https://api.setlab.pro';

// Модели AnyModel для текстовых задач
const TEXT_MODELS_CHAIN = [
  'ag/gemini-2.5-flash',
  'ag/gemini-3-flash',
  'ag/gemini-3.5-flash-lite',
  'cx/gpt-6-luna',
  'am/free'
];

// Модели AnyModel для распознавания фото еды (Vision)
const VISION_MODELS_CHAIN = [
  'cx/gpt-6-luna',
  'ds/deepseek-v4-flash-vision'
];

const OPENROUTER_TEXT_FALLBACK = 'openrouter/free';
const OPENROUTER_VISION_FALLBACK = 'nvidia/nemotron-3.5-super-vl:free';

function hasImageInMessages(messages) {
  return Array.isArray(messages) && messages.some(m =>
    Array.isArray(m.content) && m.content.some(part => part.type === 'image_url')
  );
}

async function requestSingleModel(messages, temperature, model, options = {}) {
  const payload = {
    messages,
    temperature,
    model,
    max_tokens: options.maxTokens || 6500,
    useOpenRouter: Boolean(options.useOpenRouter)
  };

  if (options.reasoningEffort && options.reasoningEffort !== 'none') {
    payload.reasoning_effort = options.reasoningEffort;
  }

  const response = await fetch(WORKER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await response.json();
  if (!response.ok || data.error) {
    const errMsg = typeof data.error === 'string' ? data.error : (data.error?.message || 'Ошибка связи с ИИ-сервером');
    throw new Error(errMsg);
  }

  let rawText = (data.choices?.[0]?.message?.content || '').trim();
  rawText = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*/gi, '')
    .trim();

  if (!rawText) {
    throw new Error('Пустой ответ от модели');
  }

  const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);

  if (jsonMatch) {
    try {
      const sanitizedJson = jsonMatch[0].replace(/,\s*([}\]])/g, '$1');
      return JSON.parse(sanitizedJson);
    } catch (e) {
      throw new Error('Ошибка разбора JSON от модели');
    }
  }

  const isCoachChat = Array.isArray(messages) && messages[0]?.content?.includes('"updateDays"');
  if (isCoachChat) {
    return {
      reply: cleaned,
      updateDays: null,
      updateMealPlan: null
    };
  }

  throw new Error('ИИ вернул некорректный формат ответа');
}

async function callAI(messages, temperature = 0.4, customModel = null, options = {}) {
  const isVision = hasImageInMessages(messages);
  const baseChain = isVision ? VISION_MODELS_CHAIN : TEXT_MODELS_CHAIN;
  const fallbackModel = isVision ? OPENROUTER_VISION_FALLBACK : OPENROUTER_TEXT_FALLBACK;
  const modelsToTry = customModel ? [customModel, ...baseChain] : baseChain;

  let lastError = null;
  for (const model of modelsToTry) {
    try {
      return await requestSingleModel(messages, temperature, model, options);
    } catch (err) {
      lastError = err;
    }
  }

  // OpenRouter вызывается ОДИН раз, только если вся цепочка AnyModel не ответила
  try {
    return await requestSingleModel(messages, temperature, fallbackModel, { ...options, useOpenRouter: true });
  } catch (err) {
    throw lastError || err || new Error('Все модели временно недоступны');
  }
}

async function analyzeFoodImageAI(base64DataUrl, userHint = '') {
  const promptText = `Ты точный спортивный нутрициолог. Проанализируй фото еды по шагам:
1. Внимательно пересчитай количество штук и ингредиентов на фото (например: 3 яйца, 2 тоста, 150 г гречки) и обязательно укажи это в названии блюда (например: "Яичница-глазунья из 3 яиц").
2. Оцени вес порции в граммах и посчитай КБЖУ строго по стандартным таблицам (USDA / российские справочники).
3. НЕ добавляй лишнее масло для жарки или скрытые соусы, если на фото явно не виден толстый слой масла или соуса (ориентируйся на чистый продукт).
4. Проверь математику: calories должно примерно равняться (protein * 4 + carbs * 4 + fat * 9).
${userHint ? `Уточнение от пользователя (учти в первую очередь): "${userHint}".` : ''}
Отвечай ТОЛЬКО валидным JSON без markdown: {"dishName":"Точное название с количеством на русском","weightGrams":150,"calories":230,"protein":19,"fat":16,"carbs":2,"tip":"короткий комментарий по балансу БЖУ"}`;

  const messages = [
    {
      role: 'user',
      content: [
        { type: 'text', text: promptText },
        { type: 'image_url', image_url: { url: base64DataUrl } }
      ]
    }
  ];

  return await callAI(messages, 0.1, null, { maxTokens: 1200, reasoningEffort: 'none' });
}