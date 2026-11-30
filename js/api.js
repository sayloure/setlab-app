// Замени на свой URL из Cloudflare Workers
const WORKER_URL = 'https://setlab-api.sayloure-1be.workers.dev/';
const DEFAULT_MODEL = 'openrouter/free';

function extractJson(rawText) {
  const cleaned = String(rawText || '').replace(/```json|```/gi, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const firstBracket = cleaned.indexOf('[');
  let jsonStr = cleaned;

  if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
    const lastBracket = cleaned.lastIndexOf(']');
    jsonStr = cleaned.slice(firstBracket, lastBracket + 1);
  } else if (firstBrace !== -1) {
    const lastBrace = cleaned.lastIndexOf('}');
    jsonStr = cleaned.slice(firstBrace, lastBrace + 1);
  }

  return JSON.parse(jsonStr);
}

async function callAI(messages, temperature = 0.6) {
  if (!WORKER_URL || WORKER_URL.includes('твой-поддомен')) {
    throw new Error('Не указан WORKER_URL в js/api.js');
  }

  const response = await fetch(WORKER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: DEFAULT_MODEL,
      messages,
      temperature
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error?.message || data?.error || `Ошибка сервера (${response.status})`);
  }

  const content = data?.choices?.[0]?.message?.content || '';
  return extractJson(content);
}
