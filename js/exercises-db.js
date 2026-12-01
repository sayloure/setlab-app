// Каталог упражнений SETLAB + поиск фото по free-exercise-db + 4 строгих типа нагрузки
const EX_CATALOG_URL = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const EX_IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

let catalogCache = JSON.parse(localStorage.getItem('setlab_ex_catalog_v1') || 'null');
let catalogLoadingPromise = null;

// Структурированный справочник популярных упражнений
const STRUCTURED_EXERCISES = [
  // Грудь
  { name: 'Жим в грудном тренажере сидя', enName: 'Leverage Chest Press', category: 'Грудь', muscle: 'Грудь', type: 'weighted', weight: 45, reps: 10 },
  { name: 'Жим гантелей на наклонной скамье', enName: 'Incline Dumbbell Press', category: 'Грудь', muscle: 'Верх груди', type: 'weighted', weight: 18, reps: 10 },
  { name: 'Жим штанги лёжа', enName: 'Barbell Bench Press - Medium Grip', category: 'Грудь', muscle: 'Грудь', type: 'weighted', weight: 50, reps: 8 },
  { name: 'Жим гантелей лёжа', enName: 'Dumbbell Bench Press', category: 'Грудь', muscle: 'Грудь', type: 'weighted', weight: 20, reps: 10 },
  { name: 'Сведение рук в кроссовере', enName: 'Cable Crossover', category: 'Грудь', muscle: 'Грудь', type: 'weighted', weight: 15, reps: 12 },
  { name: 'Отжимания от пола', enName: 'Pushups', category: 'Грудь', muscle: 'Грудь и трицепс', type: 'bodyweight', weight: 0, reps: 15 },
  { name: 'Отжимания на брусьях', enName: 'Dips - Chest Version', category: 'Грудь', muscle: 'Низ груди и трицепс', type: 'bodyweight', weight: 0, reps: 10 },

  // Спина
  { name: 'Тяга верхнего блока широким хватом', enName: 'Wide-Grip Lat Pulldown', category: 'Спина', muscle: 'Широчайшие спины', type: 'weighted', weight: 45, reps: 12 },
  { name: 'Тяга нижнего блока к поясу сидя', enName: 'Seated Cable Rows', category: 'Спина', muscle: 'Середина спины', type: 'weighted', weight: 40, reps: 12 },
  { name: 'Тяга гантели одной рукой в наклоне', enName: 'One-Arm Dumbbell Row', category: 'Спина', muscle: 'Широчайшие спины', type: 'weighted', weight: 18, reps: 10 },
  { name: 'Подтягивания широким хватом', enName: 'Pullups', category: 'Спина', muscle: 'Спина и бицепс', type: 'bodyweight', weight: 0, reps: 8 },
  { name: 'Австралийские подтягивания', enName: 'Inverted Row', category: 'Спина', muscle: 'Спина и задние дельты', type: 'bodyweight', weight: 0, reps: 12 },
  { name: 'Гиперэкстензия', enName: 'Hyperextensions (Back Extensions)', category: 'Спина', muscle: 'Разгибатели спины', type: 'bodyweight', weight: 0, reps: 15 },

  // Ноги и ягодицы
  { name: 'Жим ногами в тренажере', enName: 'Leg Press', category: 'Ноги', muscle: 'Квадрицепс и ягодицы', type: 'weighted', weight: 90, reps: 12 },
  { name: 'Приседания с гантелью (Гоблет)', enName: 'Goblet Squat', category: 'Ноги', muscle: 'Ноги и ягодицы', type: 'weighted', weight: 16, reps: 12 },
  { name: 'Приседания с весом тела', enName: 'Bodyweight Squat', category: 'Ноги', muscle: 'Квадрицепс и ягодицы', type: 'bodyweight', weight: 0, reps: 15 },
  { name: 'Приседания со штангой', enName: 'Barbell Squat', category: 'Ноги', muscle: 'Квадрицепс и ягодицы', type: 'weighted', weight: 50, reps: 8 },
  { name: 'Выпады с гантелями', enName: 'Dumbbell Lunges', category: 'Ноги', muscle: 'Ноги и ягодицы', type: 'weighted', weight: 12, reps: 10 },
  { name: 'Выпады без веса', enName: 'Bodyweight Walking Lunge', category: 'Ноги', muscle: 'Ноги и ягодицы', type: 'bodyweight', weight: 0, reps: 12 },
  { name: 'Разгибание ног сидя в тренажере', enName: 'Leg Extensions', category: 'Ноги', muscle: 'Квадрицепс', type: 'weighted', weight: 35, reps: 12 },
  { name: 'Сгибание ног лёжа в тренажере', enName: 'Lying Leg Curls', category: 'Ноги', muscle: 'Бицепс бедра', type: 'weighted', weight: 30, reps: 12 },
  { name: 'Румынская тяга с гантелями', enName: 'Romanian Deadlift With Dumbbells', category: 'Ноги', muscle: 'Бицепс бедра и ягодицы', type: 'weighted', weight: 18, reps: 10 },
  { name: 'Ягодичный мост со штангой', enName: 'Barbell Hip Thrust', category: 'Ноги', muscle: 'Ягодицы', type: 'weighted', weight: 40, reps: 12 },
  { name: 'Подъём на носки стоя (икры)', enName: 'Standing Calf Raises', category: 'Ноги', muscle: 'Икроножные', type: 'weighted', weight: 30, reps: 15 },

  // Плечи
  { name: 'Махи гантелями в стороны стоя', enName: 'Side Lateral Raise', category: 'Плечи', muscle: 'Средняя дельта', type: 'weighted', weight: 8, reps: 15 },
  { name: 'Жим гантелей сидя на плечи', enName: 'Dumbbell Shoulder Press', category: 'Плечи', muscle: 'Передняя и средняя дельта', type: 'weighted', weight: 14, reps: 10 },
  { name: 'Обратные разведения на заднюю дельту', enName: 'Reverse Machine Flyes', category: 'Плечи', muscle: 'Задняя дельта', type: 'weighted', weight: 25, reps: 15 },
  { name: 'Тяга каната к лицу (Face Pull)', enName: 'Face Pull', category: 'Плечи', muscle: 'Задняя дельта и верх спины', type: 'weighted', weight: 20, reps: 15 },

  // Руки
  { name: 'Разгибание рук на верхнем блоке (канат)', enName: 'Triceps Pushdown - Rope Attachment', category: 'Руки', muscle: 'Трицепс', type: 'weighted', weight: 20, reps: 12 },
  { name: 'Обратные отжимания от скамьи', enName: 'Bench Dips', category: 'Руки', muscle: 'Трицепс', type: 'bodyweight', weight: 0, reps: 12 },
  { name: 'Подъём гантелей на бицепс стоя', enName: 'Dumbbell Bicep Curl', category: 'Руки', muscle: 'Бицепс', type: 'weighted', weight: 12, reps: 12 },
  { name: 'Молотки с гантелями', enName: 'Hammer Curls', category: 'Руки', muscle: 'Бицепс и плечелучевая', type: 'weighted', weight: 12, reps: 12 },
  { name: 'Сгибание рук со штангой EZ', enName: 'EZ-Bar Curl', category: 'Руки', muscle: 'Бицепс', type: 'weighted', weight: 20, reps: 10 },

  // Пресс и Кардио
  { name: 'Планка на локтях', enName: 'Plank', category: 'Пресс и Кардио', muscle: 'Пресс и кор', type: 'plank', weight: 0, reps: 45 },
  { name: 'Скручивания на полу', enName: 'Crunches', category: 'Пресс и Кардио', muscle: 'Пресс', type: 'bodyweight', weight: 0, reps: 20 },
  { name: 'Подъём ног в висе / упоре', enName: 'Hanging Leg Raise', category: 'Пресс и Кардио', muscle: 'Нижний пресс', type: 'bodyweight', weight: 0, reps: 12 },
  { name: 'Интервальный бег на дорожке (HIIT)', enName: 'Running, Treadmill', category: 'Пресс и Кардио', muscle: 'Кардио и выносливость', type: 'cardio', weight: 0, reps: 15 },
  { name: 'Ходьба в гору на беговой дорожке', enName: 'Walking, Treadmill', category: 'Пресс и Кардио', muscle: 'Кардио и жиросжигание', type: 'cardio', weight: 0, reps: 20 },
  { name: 'Велотренажёр', enName: 'Bicycling, Stationary', category: 'Пресс и Кардио', muscle: 'Кардио и ноги', type: 'cardio', weight: 0, reps: 20 },
  { name: 'Эллиптический тренажёр', enName: 'Elliptical Trainer', category: 'Пресс и Кардио', muscle: 'Кардио всего тела', type: 'cardio', weight: 0, reps: 20 }
];

const CARDIO_KEYWORDS = [
  'бег', 'дорожк', 'вело', 'эллипс', 'скакалк', 'гребл', 'спринт',
  'кардио', 'ходьб', 'степпер', 'hiit', 'run', 'treadmill', 'cycling', 'bike', 'elliptical', 'rowing', 'jump rope'
];

const PLANK_KEYWORDS = ['планка', 'plank', 'удержание', 'стульчик', 'вакуум'];

const BODYWEIGHT_KEYWORDS = [
  'отжиман', 'подтягиван', 'брусь', 'с весом тела', 'собственным весом', 'своим весом',
  'берпи', 'бёрпи', 'скручиван', 'гиперэкстенз', 'подъем ног', 'подъём ног',
  'лодочка', 'велосипед на пресс', 'джампинг', 'прыжки', 'pushup', 'push-up', 'pullup', 'pull-up', 'dips', 'bodyweight', 'crunch', 'burpee'
];

const EXTERNAL_LOAD_KEYWORDS = [
  'штангой', 'штанг', 'гантел', 'тренажер', 'тренажёр', 'блок', 'кроссовер', 'гир', 'блин', 'эспандер', 'резинк', 'гравитрон'
];

const RU_TO_EN_TOKENS = {
  'бег': ['running', 'treadmill'],
  'интервальный': ['running', 'treadmill'],
  'дорожка': ['treadmill', 'running'],
  'дорожке': ['treadmill', 'running'],
  'ходьба': ['walking', 'treadmill'],
  'велотренажер': ['bicycling', 'stationary', 'bike'],
  'велотренажёр': ['bicycling', 'stationary', 'bike'],
  'велосипед': ['bicycling', 'bike'],
  'эллипс': ['elliptical'],
  'эллиптический': ['elliptical'],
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
  'австралийские': ['inverted', 'row'],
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

// Строгое определение типа упражнения: 'cardio' | 'plank' | 'bodyweight' | 'weighted'
function detectExerciseType(name, explicitType = '') {
  const lower = String(name || '').toLowerCase();

  if (CARDIO_KEYWORDS.some(k => lower.includes(k)) || explicitType === 'cardio') return 'cardio';
  if (PLANK_KEYWORDS.some(k => lower.includes(k)) || explicitType === 'plank') return 'plank';

  // Если явно указан внешний снаряд (гантели, штанга, тренажер, блок) — это weighted
  const hasExternalLoad = EXTERNAL_LOAD_KEYWORDS.some(k => lower.includes(k));
  if (!hasExternalLoad && (BODYWEIGHT_KEYWORDS.some(k => lower.includes(k)) || explicitType === 'bodyweight')) {
    return 'bodyweight';
  }

  if (explicitType === 'weighted' || explicitType === 'strength') return 'weighted';
  return 'weighted';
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

  if (type === 'bodyweight') {
    return {
      setup: 'Займи устойчивое положение, напряги мышцы кора и ягодицы, чтобы тело не провисало в пояснице.',
      execution: 'Выполняй повторения в полной амплитуде без рывков: 2 секунды на опускание, пауза в нижней точке и уверенный подъём.',
      breathing: 'Вдох при опускании вниз, чёткий выдох на усилии при подъёме корпуса.'
    };
  }

  if (lower.includes('жим')) {
    return {
      setup: 'Сведи лопатки и прижми их к опоре, стопы плотно упри в пол. Кисти держи строго над локтями.',
      execution: 'Плавно опусти вес за 2 секунды до растяжения целевых мышц, затем мощно выжми на выдохе без полного щелчка в локтях.',
      breathing: 'Вдох при опускании снаряда вниз, мощный выдох в самой сложной точке подъёма.'
    };
  }

  if (lower.includes('тяга')) {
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