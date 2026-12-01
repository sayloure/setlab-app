// Полнотекстовый поиск упражнений по официальному каталогу free-exercise-db (~873 упражнения)
const EX_CATALOG_URL = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const EX_IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

let catalogCache = JSON.parse(localStorage.getItem('setlab_ex_catalog_v1') || 'null');
let catalogLoadingPromise = null;

// Словарь перевода частых русских терминов в английские ключевые слова базы
const RU_TO_EN_TOKENS = {
  'жим': ['press'],
  'грудном': ['chest', 'machine'],
  'груди': ['chest', 'bench'],
  'лежа': ['bench', 'lying'],
  'лёжа': ['bench', 'lying'],
  'наклонной': ['incline'],
  'скамье': ['bench'],
  'отжимания': ['push-up', 'pushup', 'dips'],
  'от': ['incline'],
  'брусьях': ['dips'],
  'кроссовер': ['crossover', 'cable'],
  'сведение': ['fly', 'crossover'],
  'разводка': ['fly'],
  'тяга': ['row', 'pulldown', 'deadlift'],
  'верхнего': ['pulldown', 'lat'],
  'блока': ['cable', 'pulldown', 'row'],
  'нижнего': ['seated', 'cable', 'row'],
  'поясу': ['seated', 'row'],
  'наклоне': ['bent', 'over', 'row'],
  'подтягивания': ['pull-up', 'pullup', 'chin-up'],
  'гравитрон': ['assisted', 'pull-up'],
  'румынская': ['romanian', 'deadlift'],
  'становая': ['deadlift'],
  'гиперэкстензия': ['hyperextension', 'back', 'extension'],
  'махи': ['lateral', 'raise'],
  'стороны': ['side', 'lateral', 'raise'],
  'дельту': ['deltoid', 'raise', 'rear'],
  'заднюю': ['rear', 'reverse', 'fly'],
  'армейский': ['overhead', 'shoulder', 'press'],
  'плечи': ['shoulder', 'press'],
  'разгибание': ['extension', 'pushdown'],
  'трицепс': ['triceps', 'pushdown'],
  'канат': ['rope', 'pushdown'],
  'французский': ['skullcrusher', 'lying', 'triceps'],
  'бицепс': ['bicep', 'curl'],
  'подъем': ['curl', 'raise'],
  'подъём': ['curl', 'raise'],
  'молотки': ['hammer', 'curl'],
  'приседания': ['squat'],
  'гоблет': ['goblet', 'squat'],
  'выпады': ['lunge'],
  'ногами': ['leg', 'press'],
  'сгибание': ['leg', 'curl'],
  'разгибания': ['leg', 'extension'],
  'икры': ['calf', 'raise'],
  'ягодичный': ['glute', 'bridge', 'hip', 'thrust'],
  'мостик': ['glute', 'bridge', 'hip', 'thrust'],
  'планка': ['plank'],
  'скручивания': ['crunch'],
  'пресс': ['crunch', 'abs'],
  'прыжки': ['jump', 'box'],
  'гантелями': ['dumbbell'],
  'гантелей': ['dumbbell'],
  'гантелью': ['dumbbell'],
  'штангой': ['barbell'],
  'штанги': ['barbell'],
  'тренажере': ['machine', 'leverage']
};

async function ensureExerciseCatalog() {
  if (Array.isArray(catalogCache) && catalogCache.length > 0) {
    return catalogCache;
  }
  if (catalogLoadingPromise) return catalogLoadingPromise;

  catalogLoadingPromise = fetch(EX_CATALOG_URL)
    .then(res => res.json())
    .then(list => {
      if (Array.isArray(list) && list.length > 0) {
        // Сохраняем только компактные поля, чтобы не забивать localStorage
        catalogCache = list.map(item => ({
          name: item.name,
          lower: item.name.toLowerCase(),
          img0: item.images?.[0] || '',
          img1: item.images?.[1] || item.images?.[0] || ''
        }));
        try {
          localStorage.setItem('setlab_ex_catalog_v1', JSON.stringify(catalogCache));
        } catch (e) {
          // Если квота localStorage переполнена — держим в памяти текущей сессии
        }
        if (typeof renderExercises === 'function') renderExercises();
      }
      return catalogCache || [];
    })
    .catch(() => [])
    .finally(() => {
      catalogLoadingPromise = null;
    });

  return catalogLoadingPromise;
}

// Запускаем фоновую загрузку каталога при старте приложения
ensureExerciseCatalog();

function tokenizeQuery(ruName, enName) {
  const tokens = new Set();
  if (enName) {
    String(enName)
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/[\s-]+/)
      .filter(w => w.length > 2)
      .forEach(w => tokens.add(w));
  }

  const ruWords = String(ruName || '')
    .toLowerCase()
    .replace(/[^а-яёa-z0-9\s-]/g, ' ')
    .split(/[\s-]+/);

  ruWords.forEach(w => {
    if (RU_TO_EN_TOKENS[w]) {
      RU_TO_EN_TOKENS[w].forEach(enW => tokens.add(enW));
    } else if (/^[a-z]{3,}$/.test(w)) {
      tokens.add(w);
    }
  });

  return Array.from(tokens);
}

function getExerciseVisual(exerciseName, enName = '') {
  const videoSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(exerciseName + ' техника выполнения коротко')}`;
  const tip = 'Выполняй движение подконтрольно в полной амплитуде, без рывков и с фиксацией в пиковой точке.';

  if (!Array.isArray(catalogCache) || catalogCache.length === 0) {
    ensureExerciseCatalog();
    return {
      img1: `${EX_IMG_BASE}/Dumbbell_Bench_Press/0.jpg`,
      img2: `${EX_IMG_BASE}/Dumbbell_Bench_Press/1.jpg`,
      tip,
      videoSearchUrl
    };
  }

  // 1. Если есть точное совпадение по enName
  if (enName) {
    const exact = catalogCache.find(item => item.lower === enName.toLowerCase().trim());
    if (exact && exact.img0) {
      return {
        img1: `${EX_IMG_BASE}/${exact.img0}`,
        img2: `${EX_IMG_BASE}/${exact.img1}`,
        tip,
        videoSearchUrl
      };
    }
  }

  // 2. Скоринг по совпадению ключевых слов
  const tokens = tokenizeQuery(exerciseName, enName);
  let bestItem = null;
  let bestScore = 0;

  for (const item of catalogCache) {
    if (!item.img0) continue;
    let score = 0;
    for (const t of tokens) {
      if (item.lower.includes(t)) {
        score += t.length >= 5 ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  const chosen = bestItem || catalogCache[0];
  return {
    img1: `${EX_IMG_BASE}/${chosen.img0}`,
    img2: `${EX_IMG_BASE}/${chosen.img1}`,
    tip,
    videoSearchUrl
  };
}