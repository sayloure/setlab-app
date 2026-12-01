// Полнотекстовый поиск упражнений по каталогу free-exercise-db + подробные инструкции техники
const EX_CATALOG_URL = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const EX_IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

let catalogCache = JSON.parse(localStorage.getItem('setlab_ex_catalog_v1') || 'null');
let catalogLoadingPromise = null;

const CARDIO_KEYWORDS = [
  'бег', 'дорожк', 'вело', 'эллипс', 'скакалк', 'гребл', 'спринт',
  'кардио', 'ходьб', 'степпер', 'run', 'treadmill', 'cycling', 'bike', 'elliptical', 'rowing', 'jump rope'
];

const PLANK_KEYWORDS = ['планка', 'plank', 'удержание', 'стульчик', 'вакуум'];

const RU_TO_EN_TOKENS = {
  'бег': ['running', 'treadmill'],
  'интервальный': ['running', 'treadmill'],
  'дорожка': ['treadmill', 'running'],
  'дорожке': ['treadmill', 'running'],
  'ходьба': ['walking', 'treadmill'],
  'велотренажер': ['bicycling', 'stationary', 'bike'],
  'велосипед': ['bicycling', 'bike'],
  'эллипс': ['elliptical'],
  'скакалка': ['rope', 'jumping'],
  'гребля': ['rowing', 'stationary'],
  'жим': ['press'],
  'грудном': ['chest', 'machine'],
  'груди': ['chest', 'bench'],
  'лежа': ['bench', 'lying'],
  'лёжа': ['bench', 'lying'],
  'наклонной': ['incline'],
  'скамье': ['bench'],
  'отжимания': ['push-up', 'pushup', 'dips'],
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

function sanitizeMuscleLabel(muscle) {
  const m = String(muscle || '').trim();
  if (!m || m.toLowerCase().includes('пресмыкательн')) return 'Пресс и кор';
  return m;
}

function detectExerciseType(name, explicitType = '') {
  if (explicitType === 'cardio' || explicitType === 'plank' || explicitType === 'strength') {
    return explicitType;
  }
  const lower = String(name || '').toLowerCase();
  if (CARDIO_KEYWORDS.some(k => lower.includes(k))) return 'cardio';
  if (PLANK_KEYWORDS.some(k => lower.includes(k))) return 'plank';
  return 'strength';
}

function buildDetailedGuide(exerciseName, type) {
  const lower = String(exerciseName || '').toLowerCase();

  if (type === 'cardio') {
    return {
      setup: 'Отрегулируй уровень нагрузки или угол наклона, расправь плечи и включи лёгкую разминку на первые 2–3 минуты.',
      execution: 'При интервальной работе чередуй 30–60 секунд интенсивного ускорения с 60–90 секундами спокойного восстановления.',
      breathing: 'Дыши ритмично носом и ртом, не задерживай дыхание на ускорениях и не опирайся всем весом на поручни.'
    };
  }

  if (type === 'plank') {
    return {
      setup: 'Поставь локти строго под плечевыми суставами, вытяни тело в прямую линию от макушки до пяток.',
      execution: 'Напряги пресс и ягодицы, подкрути таз слегка на себя, чтобы убрать прогиб в пояснице. Удерживай статику без опускания бёдер.',
      breathing: 'Дыши ровно и неглубоко животом, сохраняя жёсткий мышечный корсет на протяжении всего подхода.'
    };
  }

  if (lower.includes('жим') || lower.includes('отжиман')) {
    return {
      setup: 'Сведи лопатки и прижми их к опоре, стопы плотно упри в пол. Кисти держи строго над локтями.',
      execution: 'Плавно опусти вес/корпус за 2 секунды до растяжения целевых мышц, затем мощно выжми на выдохе без полного щелчка в локтях.',
      breathing: 'Вдох при опускании снаряда вниз, мощный выдох в самой сложной точке подъёма.'
    };
  }

  if (lower.includes('тяга') || lower.includes('подтягиван')) {
    return {
      setup: 'Опусти плечи вниз от ушей, зафиксируй ровную спину и естественный прогиб в пояснице.',
      execution: 'Начинай движение со сведения лопаток и тяни рукоять локтями назад/вниз, задерживаясь на 1 секунду в пиковой точке.',
      breathing: 'Выдох на усилии при подтягивании веса к себе, плавный вдох при возврате в исходное положение.'
    };
  }

  if (lower.includes('присед') || lower.includes('выпад') || lower.includes('ногами')) {
    return {
      setup: 'Поставь стопы устойчиво, направь носки слегка в стороны, напряги пресс и сохраняй нейтральное положение спины.',
      execution: 'Отводи таз назад и сгибай колени по линии стоп до параллели бёдер с полом, отталкивайся всей стопой с акцентом на пятку.',
      breathing: 'Глубокий вдох перед опусканием вниз, сильный выдох при подъёме вверх.'
    };
  }

  return {
    setup: 'Займи устойчивое исходное положение, зафиксируй корпус и сними лишнее напряжение с шеи и поясницы.',
    execution: 'Выполняй рабочую фазу подконтрольно без инерции и рывков, делай короткую паузу в пике сокращения и плавно возвращай вес назад.',
    breathing: 'Выдох на преодолении нагрузки (усилии), спокойный вдох в негативной фазе движения.'
  };
}

async function ensureExerciseCatalog() {
  if (Array.isArray(catalogCache) && catalogCache.length > 0) {
    return catalogCache;
  }
  if (catalogLoadingPromise) return catalogLoadingPromise;

  catalogLoadingPromise = fetch(EX_CATALOG_URL)
    .then(res => res.json())
    .then(list => {
      if (Array.isArray(list) && list.length > 0) {
        catalogCache = list.map(item => ({
          name: item.name,
          lower: item.name.toLowerCase(),
          img0: item.images?.[0] || '',
          img1: item.images?.[1] || item.images?.[0] || ''
        }));
        try {
          localStorage.setItem('setlab_ex_catalog_v1', JSON.stringify(catalogCache));
        } catch (e) {}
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

function getExerciseVisual(exerciseName, enName = '', explicitType = '') {
  const videoSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(exerciseName + ' техника выполнения коротко')}`;
  const exType = detectExerciseType(exerciseName, explicitType);
  const guide = buildDetailedGuide(exerciseName, exType);

  if (!Array.isArray(catalogCache) || catalogCache.length === 0) {
    ensureExerciseCatalog();
    const fallbackSlug = exType === 'cardio' ? 'Running_Treadmill' : exType === 'plank' ? 'Plank' : 'Dumbbell_Bench_Press';
    return {
      img1: `${EX_IMG_BASE}/${fallbackSlug}/0.jpg`,
      img2: `${EX_IMG_BASE}/${fallbackSlug}/1.jpg`,
      guide,
      videoSearchUrl
    };
  }

  // Для кардио принудительно ищем бег/дорожку/вело, чтобы не выпадали жимы
  if (exType === 'cardio') {
    const cardioItem = catalogCache.find(item => item.lower.includes('running, treadmill') || item.lower.includes('running'))
      || catalogCache.find(item => item.lower.includes('bicycling') || item.lower.includes('elliptical'));
    if (cardioItem && cardioItem.img0) {
      return {
        img1: `${EX_IMG_BASE}/${cardioItem.img0}`,
        img2: `${EX_IMG_BASE}/${cardioItem.img1}`,
        guide,
        videoSearchUrl
      };
    }
  }

  if (enName) {
    const exact = catalogCache.find(item => item.lower === enName.toLowerCase().trim());
    if (exact && exact.img0) {
      return {
        img1: `${EX_IMG_BASE}/${exact.img0}`,
        img2: `${EX_IMG_BASE}/${exact.img1}`,
        guide,
        videoSearchUrl
      };
    }
  }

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
    guide,
    videoSearchUrl
  };
}