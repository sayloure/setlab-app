// Клиент для обращения к Cloudflare Worker (текст + Vision распознавание фото блюд)
const WORKER_URL = 'https://setlab-api.sayloure-1be.workers.dev';

async function callAI(messages, temperature = 0.4, customModel = null) {
  const payload = { messages, temperature };
  if (customModel) payload.model = customModel;

  const response = await fetch(WORKER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await response.json();
  if (!response.ok || data.error) {
    throw new Error(data.error || 'Ошибка связи с ИИ-сервером');
  }

  const rawText = data.choices?.[0]?.message?.content || '';
  const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('ИИ вернул некорректный формат ответа');
  }
  return JSON.parse(jsonMatch[0]);
}

async function analyzeFoodImageAI(base64DataUrl, userHint = '') {
  const promptText = `Проанализируй фото еды и оцени пищевую ценность всей порции на тарелке. ${userHint ? `Уточнение от пользователя: "${userHint}".` : ''} Отвечай ТОЛЬКО валидным JSON без markdown: {"dishName":"Название блюда на русском","weightGrams":300,"calories":450,"protein":32,"fat":14,"carbs":48,"confidence":"высокая","tip":"короткий комментарий по балансу БЖУ"}`;

  const messages = [
    {
      role: 'user',
      content: [
        { type: 'text', text: promptText },
        { type: 'image_url', image_url: { url: base64DataUrl } }
      ]
    }
  ];

  // Сначала пробуем бесплатный роутер OpenRouter, при необходимости делаем фоллбэк на бесплатную Vision-модель
  try {
    return await callAI(messages, 0.3);
  } catch (firstErr) {
    return await callAI(messages, 0.3, 'google/gemma-3-27b-it:free');
  }
}