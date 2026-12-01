// Полнотекстовый поиск по каталогу free-exercise-db (~873 упражнения) + русская витрина
const EX_CATALOG_URL = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const EX_IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

let catalogCache = JSON.parse(localStorage.getItem('setlab_ex_catalog_v2') || 'null');
let catalogLoadingPromise = null;

// Базовая русская витрина популярных упражнений с готовыми рабочими весами
const STRUCTURED_EXERCISES = [
  // Грудь
  { name: 'Жим в грудном тренажере сидя', enName: 'Leverage Chest Press', category: 'Грудь', muscle: 'Грудь', type: 'weighted', weight: 45, reps: 10 },
  { name: 'Жим гантелей на наклонной скамье', enName: 'Incline Dumbbell Press', category: 'Грудь', muscle: 'Верх груди', type: 'weighted', weight: 18, reps: 10 },
  { name: 'Жим штанги лёжа', enName: 'Barbell Bench Press - Medium Grip', category: 'Грудь', muscle: 'Грудь', type: 'weighted', weight: 50, reps: 8 },
  { name: 'Жим штанги на наклонной скамье', enName: 'Barbell Incline Bench Press - Medium Grip', category: 'Грудь', muscle: 'Верх груди', type: 'weighted', weight: 40, reps: 10 },
  { name: 'Жим гантелей лёжа', enName: 'Dumbbell Bench Press', category: 'Грудь', muscle: 'Грудь', type: 'weighted', weight: 20, reps: 10 },
  { name: 'Разводка гантелей лёжа', enName: 'Dumbbell Flyes', category: 'Грудь', muscle: 'Грудь', type: 'weighted', weight: 12, reps: 12 },
  { name: 'Сведение рук в кроссовере', enName: 'Cable Crossover', category: 'Грудь', muscle: 'Грудь', type: 'weighted', weight: 15, reps: 12 },
  { name: 'Сведение рук в тренажере (Бабочка)', enName: 'Butterfly', category: 'Грудь', muscle: 'Грудь', type: 'weighted', weight: 35, reps: 12 },
  { name: 'Отжимания от пола', enName: 'Pushups', category: 'Грудь', muscle: 'Грудь и трицепс', type: 'bodyweight', weight: 0, reps: 15 },
  { name: 'Отжимания на брусьях', enName: 'Dips - Chest Version', category: 'Грудь', muscle: 'Низ груди и трицепс', type: 'bodyweight', weight: 0, reps: 10 },

  // Спина
  { name: 'Тяга верхнего блока широким хватом', enName: 'Wide-Grip Lat Pulldown', category: 'Спина', muscle: 'Широчайшие спины', type: 'weighted', weight: 45, reps: 12 },
  { name: 'Тяга верхнего блока узким обратным хватом', enName: 'Close-Grip Front Lat Pulldown', category: 'Спина', muscle: 'Широчайшие спины', type: 'weighted', weight: 45, reps: 12 },
  { name: 'Тяга нижнего блока к поясу сидя', enName: 'Seated Cable Rows', category: 'Спина', muscle: 'Середина спины', type: 'weighted', weight: 40, reps: 12 },
  { name: 'Тяга штанги в наклоне', enName: 'Bent Over Barbell Row', category: 'Спина', muscle: 'Середина и верх спины', type: 'weighted', weight: 40, reps: 10 },
  { name: 'Тяга гантели одной рукой в наклоне', enName: 'One-Arm Dumbbell Row', category: 'Спина', muscle: 'Широчайшие спины', type: 'weighted', weight: 18, reps: 10 },
  { name: 'Тяга Т-грифа в наклоне', enName: 'T-Bar Row with Handle', category: 'Спина', muscle: 'Толщина спины', type: 'weighted', weight: 35, reps: 10 },
  { name: 'Пуловер с гантелью лёжа', enName: 'Bent-Arm Dumbbell Pullover', category: 'Спина', muscle: 'Широчайшие и грудь', type: 'weighted', weight: 18, reps: 12 },
  { name: 'Подтягивания широким хватом', enName: 'Pullups', category: 'Спина', muscle: 'Спина и бицепс', type: 'bodyweight', weight: 0, reps: 8 },
  { name: 'Австралийские подтягивания', enName: 'Inverted Row', category: 'Спина', muscle: 'Спина и задние дельты', type: 'bodyweight', weight: 0, reps: 12 },
  { name: 'Гиперэкстензия', enName: 'Hyperextensions (Back Extensions)', category: 'Спина', muscle: 'Разгибатели спины', type: 'bodyweight', weight: 0, reps: 15 },

  // Ноги и ягодицы
  { name: 'Жим ногами в тренажере', enName: 'Leg Press', category: 'Ноги', muscle: 'Квадрицепс и ягодицы', type: 'weighted', weight: 90, reps: 12 },
  { name: 'Приседания с гантелью (Гоблет)', enName: 'Goblet Squat', category: 'Ноги', muscle: 'Ноги и ягодицы', type: 'weighted', weight: 16, reps: 12 },
  { name: 'Приседания со штангой', enName: 'Barbell Squat', category: 'Ноги', muscle: 'Квадрицепс и ягодицы', type: 'weighted', weight: 50, reps: 8 },
  { name: 'Фронтальные приседания со штангой', enName: 'Front Barbell Squat', category: 'Ноги', muscle: 'Квадрицепс', type: 'weighted', weight: 40, reps: 8 },
  { name: 'Гакк-приседания в тренажере', enName: 'Hack Squat', category: 'Ноги', muscle: 'Квадрицепс', type: 'weighted', weight: 60, reps: 10 },
  { name: 'Приседания с весом тела', enName: 'Bodyweight Squat', category: 'Ноги', muscle: 'Квадрицепс и ягодицы', type: 'bodyweight', weight: 0, reps: 15 },
  { name: 'Выпады с гантелями', enName: 'Dumbbell Lunges', category: 'Ноги', muscle: 'Ноги и ягодицы', type: 'weighted', weight: 12, reps: 10 },
  { name: 'Болгарские сплит-приседания', enName: 'Split Squat with Dumbbells', category: 'Ноги', muscle: 'Ягодицы и квадрицепс', type: 'weighted', weight: 12, reps: 10 },
  { name: 'Разгибание ног сидя в тренажере', enName: 'Leg Extensions', category: 'Ноги', muscle: 'Квадрицепс', type: 'weighted', weight: 35, reps: 12 },
  { name: 'Сгибание ног лёжа в тренажере', enName: 'Lying Leg Curls', category: 'Ноги', muscle: 'Бицепс бедра', type: 'weighted', weight: 30, reps: 12 },
  { name: 'Сгибание ног сидя в тренажере', enName: 'Seated Leg Curl', category: 'Ноги', muscle: 'Бицепс бедра', type: 'weighted', weight: 35, reps: 12 },
  { name: 'Румынская тяга с гантелями', enName: 'Romanian Deadlift With Dumbbells', category: 'Ноги', muscle: 'Бицепс бедра и ягодицы', type: 'weighted', weight: 18, reps: 10 },
  { name: 'Румынская тяга со штангой', enName: 'Romanian Deadlift', category: 'Ноги', muscle: 'Бицепс бедра и ягодицы', type: 'weighted', weight: 50, reps: 10 },
  { name: 'Ягодичный мост со штангой', enName: 'Barbell Hip Thrust', category: 'Ноги', muscle: 'Ягодицы', type: 'weighted', weight: 40, reps: 12 },
  { name: 'Подъём на носки стоя (икры)', enName: 'Standing Calf Raises', category: 'Ноги', muscle: 'Икроножные', type: 'weighted', weight: 30, reps: 15 },
  { name: 'Подъём на носки сидя', enName: 'Seated Calf Raise', category: 'Ноги', muscle: 'Икроножные', type: 'weighted', weight: 25, reps: 15 },

  // Плечи
  { name: 'Махи гантелями в стороны стоя', enName: 'Side Lateral Raise', category: 'Плечи', muscle: 'Средняя дельта', type: 'weighted', weight: 8, reps: 15 },
  { name: 'Махи в стороны в кроссовере', enName: 'Cable Seated Lateral Raise', category: 'Плечи', muscle: 'Средняя дельта', type: 'weighted', weight: 7.5, reps: 15 },
  { name: 'Жим гантелей сидя на плечи', enName: 'Dumbbell Shoulder Press', category: 'Плечи', muscle: 'Передняя и средняя дельта', type: 'weighted', weight: 14, reps: 10 },
  { name: 'Армейский жим штанги стоя', enName: 'Standing Military Press', category: 'Плечи', muscle: 'Передняя и средняя дельта', type: 'weighted', weight: 30, reps: 8 },
  { name: 'Жим Арнольда с гантелями', enName: 'Arnold Dumbbell Press', category: 'Плечи', muscle: 'Все пучки дельт', type: 'weighted', weight: 12, reps: 10 },
  { name: 'Подъём гантелей перед собой', enName: 'Front Dumbbell Raise', category: 'Плечи', muscle: 'Передняя дельта', type: 'weighted', weight: 8, reps: 12 },
  { name: 'Обратные разведения в тренажере (задняя дельта)', enName: 'Reverse Machine Flyes', category: 'Плечи', muscle: 'Задняя дельта', type: 'weighted', weight: 25, reps: 15 },
  { name: 'Разведения гантелей в наклоне', enName: 'Seated Bent-Over Rear Delt Raise', category: 'Плечи', muscle: 'Задняя дельта', type: 'weighted', weight: 8, reps: 15 },
  { name: 'Тяга каната к лицу (Face Pull)', enName: 'Face Pull', category: 'Плечи', muscle: 'Задняя дельта и верх спины', type: 'weighted', weight: 20, reps: 15 },
  { name: 'Шраги с гантелями (трапеции)', enName: 'Dumbbell Shrug', category: 'Плечи', muscle: 'Трапеции', type: 'weighted', weight: 20, reps: 12 },

  // Руки
  { name: 'Разгибание рук на верхнем блоке (канат)', enName: 'Triceps Pushdown - Rope Attachment', category: 'Руки', muscle: 'Трицепс', type: 'weighted', weight: 20, reps: 12 },
  { name: 'Разгибание рук на блоке с прямой рукоятью', enName: 'Triceps Pushdown', category: 'Руки', muscle: 'Трицепс', type: 'weighted', weight: 25, reps: 12 },
  { name: 'Французский жим с гантелями лёжа', enName: 'Lying Dumbbell Tricep Extension', category: 'Руки', muscle: 'Трицепс', type: 'weighted', weight: 10, reps: 12 },
  { name: 'Разгибание руки с гантелью из-за головы', enName: 'Standing One-Arm Dumbbell Triceps Extension', category: 'Руки', muscle: 'Длинная головка трицепса', type: 'weighted', weight: 10, reps: 12 },
  { name: 'Обратные отжимания от скамьи', enName: 'Bench Dips', category: 'Руки', muscle: 'Трицепс', type: 'bodyweight', weight: 0, reps: 12 },
  { name: 'Подъём гантелей на бицепс стоя', enName: 'Dumbbell Bicep Curl', category: 'Руки', muscle: 'Бицепс', type: 'weighted', weight: 12, reps: 12 },
  { name: 'Молотки с гантелями', enName: 'Hammer Curls', category: 'Руки', muscle: 'Бицепс и плечелучевая', type: 'weighted', weight: 12, reps: 12 },
  { name: 'Сгибание рук со штангой EZ', enName: 'EZ-Bar Curl', category: 'Руки', muscle: 'Бицепс', type: 'weighted', weight: 20, reps: 10 },
  { name: 'Сгибание рук на скамье Скотта', enName: 'Preacher Curl', category: 'Руки', muscle: 'Бицепс', type: 'weighted', weight: 20, reps: 10 },
  { name: 'Сгибание рук на нижнем блоке', enName: 'Cable Hammer Curls - Rope Attachment', category: 'Руки', muscle: 'Бицепс', type: 'weighted', weight: 20, reps: 12 },

  // Пресс и Кардио (у каждого своя точная картинка!)
  { name: 'Планка на локтях', enName: 'Plank', category: 'Пресс и Кардио', muscle: 'Пресс и кор', type: 'plank', weight: 0, reps: 45 },
  { name: 'Скручивания на полу', enName: 'Crunches', category: 'Пресс и Кардио', muscle: 'Пресс', type: 'bodyweight', weight: 0, reps: 20 },
  { name: 'Скручивания на верхнем блоке (молитва)', enName: 'Cable Crunch', category: 'Пресс и Кардио', muscle: 'Пресс', type: 'weighted', weight: 25, reps: 15 },
  { name: 'Подъём ног в висе / упоре', enName: 'Hanging Leg Raise', category: 'Пресс и Кардио', muscle: 'Нижний пресс', type: 'bodyweight', weight: 0, reps: 12 },
  { name: 'Русские скручивания', enName: 'Russian Twist', category: 'Пресс и Кардио', muscle: 'Косые мышцы пресса', type: 'bodyweight', weight: 0, reps: 20 },
  { name: 'Интервальный бег на дорожке (HIIT)', enName: 'Running, Treadmill', category: 'Пресс и Кардио', muscle: 'Кардио и выносливость', type: 'cardio', weight: 0, reps: 15 },
  { name: 'Ходьба в гору на беговой дорожке', enName: 'Walking, Treadmill', category: 'Пресс и Кардио', muscle: 'Кардио и жиросжигание', type: 'cardio', weight: 0, reps: 20 },
  { name: 'Велотренажёр', enName: 'Bicycling, Stationary', category: 'Пресс и Кардио', muscle: 'Кардио и ноги', type: 'cardio', weight: 0, reps: 20 },
  { name: 'Эллиптический тренажёр', enName: 'Elliptical Trainer', category: 'Пресс и Кардио', muscle: 'Кардио всего тела', type: 'cardio', weight: 0, reps: 20 },
  { name: 'Гребной тренажёр', enName: 'Rowing, Stationary', category: 'Пресс и Кардио', muscle: 'Кардио и спина', type: 'cardio', weight: 0, reps: 15 },
  { name: 'Прыжки на скакалке', enName: 'Rope Jumping', category: 'Пресс и Кардио', muscle: 'Кардио и координация', type: 'cardio', weight: 0, reps: 10 },
  { name: 'Берпи (Burpees)', enName: 'Burpee', category: 'Пресс и Кардио', muscle: 'Функциональное кардио', type: 'bodyweight', weight: 0, reps: 12 }
];

const CARDIO_KEYWORDS = [
  'бег', 'дорожк', 'вело', 'эллипс', 'скакалк', 'гребл', 'спринт',
  'кардио', 'ходьб', 'степпер', 'hiit', 'run', 'treadmill', 'cycling', 'bicycling', 'bike', 'elliptical', 'rowing', 'jump rope', 'rope jumping'
];

const PLANK_KEYWORDS = ['планка', 'plank', 'удержание', 'стульчик', 'вакуум'];

const BODYWEIGHT_KEYWORDS = [
  'отжиман', 'подтягиван', 'брусь', 'с весом тела', 'собственным весом', 'своим весом',
  'берпи', 'бёрпи', 'скручиван', 'гиперэкстенз', 'подъем ног', 'подъём ног',
  'лодочка', 'велосипед на пресс', 'джампинг', 'прыжки', 'pushup', 'push-up', 'pullup', 'pull-up', 'dips', 'bodyweight', 'crunch', 'burpee'
];

const EXTERNAL_LOAD_KEYWORDS = [
  'штангой', 'штанг', 'гантел', 'тренажер', 'тренажёр', 'блок', 'кроссовер', 'гир', 'блин', 'эспандер', 'резинк', 'гравитрон', 'barbell', 'dumbbell', 'cable', 'machine', 'kettlebell'
];

const MUSCLE_MAP_RU = {
  chest: 'Грудь',
  pectorals: 'Грудь',
  lats: 'Спина',
  'middle back': 'Спина',
  'lower back': 'Поясница',
  traps: 'Трапеции',
  shoulders: 'Плечи',
  delts: 'Плечи',
  biceps: 'Бицепс',
  triceps: 'Трицепс',
  forearms: 'Предплечья',
  quadriceps: 'Ноги',
  hamstrings: 'Ноги',
  glutes: 'Ягодицы',
  calves: 'Икры',
  abdominals: 'Пресс и кор',
  adductors: 'Ноги',
  abductors: 'Ноги',
  neck: 'Шея'
};

const CATEGORY_MAP_RU = {
  chest: 'Грудь',
  pectorals: 'Грудь',
  lats: 'Спина',
  'middle back': 'Спина',
  'lower back': 'Спина',
  traps: 'Плечи',
  shoulders: 'Плечи',
  delts: 'Плечи',
  biceps: 'Руки',
  triceps: 'Руки',
  forearms: 'Руки',
  quadriceps: 'Ноги',
  hamstrings: 'Ноги',
  glutes: 'Ноги',
  calves: 'Ноги',
  adductors: 'Ноги',
  abductors: 'Ноги',
  abdominals: 'Пресс и Кардио'
};

const RU_TO_EN_TOKENS = {
  'бег': ['running', 'treadmill'],
  'интервальный': ['running', 'treadmill'],
  'дорожка': ['treadmill', 'running'],
  'дорожке': ['treadmill', 'running'],
  'ходьба': ['walking', 'treadmill'],
  'велотренажер': ['bicycling', 'stationary'],
  'велотренажёр': ['bicycling', 'stationary'],
  'велосипед': ['bicycling', 'bike'],
  'эллипс': ['elliptical', 'trainer'],
  'эллиптический': ['elliptical', 'trainer'],
  'скакалка': ['rope', 'jumping'],
  'гребля': ['rowing', 'stationary'],
  'гребной': ['rowing', 'stationary'],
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
  'разводка': ['flyes', 'fly'],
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
  'армейский': ['military', 'shoulder', 'press'],
  'плечи': ['shoulder', 'press'],
  'разгибание': ['extension', 'pushdown'],
  'трицепс': ['triceps', 'pushdown'],
  'канат': ['rope', 'pushdown'],
  'французский': ['skullcrusher', 'lying', 'tricep'],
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
  'прыжки': ['jump', 'box', 'rope'],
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
  const lower = String(name || '').toLowerCase();

  if (CARDIO_KEYWORDS.some(k => lower.includes(k)) || explicitType === 'cardio') return 'cardio';
  if (PLANK_KEYWORDS.some(k => lower.includes(k)) || explicitType === 'plank') return 'plank';

  const hasExternalLoad = EXTERNAL_LOAD_KEYWORDS.some(k => lower.includes(k));
  if (!hasExternalLoad && (BODYWEIGHT_KEYWORDS.some(k => lower.includes(k)) || explicitType === 'bodyweight')) {
    return 'bodyweight';
  }

  return 'weighted';
}

function buildDetailedGuide(exerciseName, type) {
  const lower = String(exerciseName || '').toLowerCase();

  if (type === 'cardio') {
    return {
      setup: 'Отрегулируй уровень нагрузки, сопротивление или угол наклона, расправь плечи и начни с 2 минут спокойного темпа.',
      execution: 'Держи заданный пульсовой коридор или чередуй 30–60 секунд интенсивного ускорения с 60–90 секундами спокойного темпа.',
      breathing: 'Дыши ритмично и глубоко, не задерживай дыхание и не опирайся всем весом на поручни тренажёра.'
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
        catalogCache = list.map(item => {
          const primaryMuscle = String(item.primaryMuscles?.[0] || '').toLowerCase();
          const rawCat = String(item.category || '').toLowerCase();
          const ruCategory = rawCat === 'cardio'
            ? 'Пресс и Кардио'
            : (CATEGORY_MAP_RU[primaryMuscle] || 'Грудь');
          const ruMuscle = rawCat === 'cardio'
            ? 'Кардио'
            : (MUSCLE_MAP_RU[primaryMuscle] || 'Мышцы');

          return {
            name: item.name,
            lower: item.name.toLowerCase(),
            category: ruCategory,
            muscle: ruMuscle,
            equipment: String(item.equipment || '').toLowerCase(),
            rawCat,
            img0: item.images?.[0] || '',
            img1: item.images?.[1] || item.images?.[0] || ''
          };
        });
        try {
          localStorage.setItem('setlab_ex_catalog_v2', JSON.stringify(catalogCache));
        } catch (e) {}
        if (typeof renderExercises === 'function') renderExercises();
        if (typeof renderExerciseCatalogModal === 'function') renderExerciseCatalogModal();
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

// Объединённый поиск для модального окна "+ Упр." (русская база + все 873 упражнения free-exercise-db)
function searchCombinedExerciseCatalog(category, rawQuery) {
  const query = String(rawQuery || '').trim().toLowerCase();
  const translatedTokens = query ? tokenizeQuery(query, query) : [];

  // 1. Сначала берём совпадения из структурированного русского справочника
  const primaryMatches = STRUCTURED_EXERCISES.filter(item => {
    const matchCat = category === 'Все' || item.category === category;
    if (!matchCat) return false;
    if (!query) return true;
    return item.name.toLowerCase().includes(query) ||
      item.enName.toLowerCase().includes(query) ||
      item.muscle.toLowerCase().includes(query);
  }).map((item, idx) => ({
    ...item,
    isPrimary: true,
    origIdx: STRUCTURED_EXERCISES.indexOf(item)
  }));

  // 2. Добавляем упражнения из полной базы 873 упражнений (исключая дубликаты по enName)
  const usedEnNames = new Set(primaryMatches.map(m => m.enName.toLowerCase()));
  let extraMatches = [];

  if (Array.isArray(catalogCache) && catalogCache.length > 0) {
    extraMatches = catalogCache
      .filter(item => {
        if (!item.img0 || usedEnNames.has(item.lower)) return false;
        const matchCat = category === 'Все' || item.category === category;
        if (!matchCat) return false;
        if (!query) return true;
        if (item.lower.includes(query) || item.muscle.toLowerCase().includes(query)) return true;
        return translatedTokens.some(t => item.lower.includes(t));
      })
      .slice(0, query ? 300 : 150) // Показываем до 300 результатов при поиске и до 150 при обзоре категории
      .map(item => {
        const exType = detectExerciseType(item.name, item.rawCat === 'cardio' ? 'cardio' : '');
        const isBw = item.equipment === 'body only' || exType === 'bodyweight';
        return {
          name: item.name,
          enName: item.name,
          category: item.category,
          muscle: item.muscle,
          type: exType === 'cardio' ? 'cardio' : exType === 'plank' ? 'plank' : (isBw ? 'bodyweight' : 'weighted'),
          weight: (exType === 'cardio' || exType === 'plank' || isBw) ? 0 : 20,
          reps: exType === 'cardio' ? 15 : exType === 'plank' ? 45 : 12,
          isPrimary: false
        };
      });
  }

  return [...primaryMatches, ...extraMatches];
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

  // 1. Точное совпадение по английскому названию (работает и для велотренажёра, и для эллипса, и для гребли)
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

  // 2. Умный скоринг по токенам (без перехвата всех кардио-тренажёров в беговую дорожку)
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