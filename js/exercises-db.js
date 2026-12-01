// Полнотекстовый поиск по каталогу free-exercise-db (~876 упражнений) с полным переводом на русский
const EX_CATALOG_URL = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const EX_IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

let catalogCache = JSON.parse(localStorage.getItem('setlab_ex_catalog_v3') || 'null');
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

  // Пресс и Кардио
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

// Автопереводчик всех 876 названий из free-exercise-db на русский язык
function translateExerciseNameToRu(enName) {
  const s = String(enName || '').trim();
  const lower = s.toLowerCase();

  // 1. Определяем базовое движение
  let action = '';
  if (lower.includes('bench press')) action = 'Жим на скамье';
  else if (lower.includes('chest press')) action = 'Жим от груди';
  else if (lower.includes('shoulder press') || lower.includes('military press') || lower.includes('overhead press')) action = 'Жим на плечи';
  else if (lower.includes('leg press')) action = 'Жим ногами';
  else if (lower.includes('press')) action = 'Жим';
  else if (lower.includes('pulldown')) action = 'Тяга верхнего блока';
  else if (lower.includes('deadlift')) action = lower.includes('romanian') ? 'Румынская тяга' : lower.includes('stiff') ? 'Тяга на прямых ногах' : 'Становая тяга';
  else if (lower.includes('row')) action = 'Тяга';
  else if (lower.includes('squat')) action = lower.includes('front') ? 'Фронтальные приседания' : lower.includes('split') ? 'Сплит-приседания' : lower.includes('hack') ? 'Гакк-приседания' : 'Приседания';
  else if (lower.includes('lunge')) action = 'Выпады';
  else if (lower.includes('step-up') || lower.includes('step up')) action = 'Зашагивания на платформу';
  else if (lower.includes('leg extension')) action = 'Разгибание ног';
  else if (lower.includes('leg curl')) action = 'Сгибание ног';
  else if (lower.includes('calf raise')) action = 'Подъём на носки';
  else if (lower.includes('hip thrust')) action = 'Ягодичный мост';
  else if (lower.includes('glute bridge') || lower.includes('bridge')) action = 'Ягодичный мостик';
  else if (lower.includes('pushdown')) action = 'Разгибание рук на блоке';
  else if (lower.includes('tricep extension') || lower.includes('triceps extension') || lower.includes('skullcrusher')) action = 'Разгибание на трицепс';
  else if (lower.includes('kickback')) action = 'Отведение руки назад (трицепс)';
  else if (lower.includes('hammer curl')) action = 'Сгибания «Молотки»';
  else if (lower.includes('preacher curl')) action = 'Сгибание рук на скамье Скотта';
  else if (lower.includes('concentration curl')) action = 'Концентрированное сгибание на бицепс';
  else if (lower.includes('wrist curl')) action = 'Сгибание кистей (предплечья)';
  else if (lower.includes('curl')) action = 'Сгибание рук на бицепс';
  else if (lower.includes('lateral raise')) action = 'Махи в стороны (средняя дельта)';
  else if (lower.includes('front raise')) action = 'Подъём рук перед собой';
  else if (lower.includes('rear delt')) action = 'Отведения на заднюю дельту';
  else if (lower.includes('raise')) action = 'Подъём';
  else if (lower.includes('crossover')) action = 'Сведение рук в кроссовере';
  else if (lower.includes('fly') || lower.includes('flyes')) action = lower.includes('reverse') ? 'Обратные разведения' : 'Разведение рук';
  else if (lower.includes('push-up') || lower.includes('pushup')) action = 'Отжимания';
  else if (lower.includes('pull-up') || lower.includes('pullup') || lower.includes('chin-up') || lower.includes('chinup')) action = 'Подтягивания';
  else if (lower.includes('dip')) action = 'Отжимания на брусьях';
  else if (lower.includes('pullover')) action = 'Пуловер';
  else if (lower.includes('shrug')) action = 'Шраги (трапеции)';
  else if (lower.includes('crunch')) action = 'Скручивания на пресс';
  else if (lower.includes('sit-up') || lower.includes('situp')) action = 'Подъём корпуса на пресс';
  else if (lower.includes('plank')) action = 'Планка';
  else if (lower.includes('twist')) action = 'Скручивания корпуса';
  else if (lower.includes('hyperextension') || lower.includes('back extension')) action = 'Гиперэкстензия';
  else if (lower.includes('good morning')) action = 'Наклоны со штангой (Доброе утро)';
  else if (lower.includes('clean')) action = 'Взятие на грудь';
  else if (lower.includes('snatch')) action = 'Рывок';
  else if (lower.includes('swing')) action = 'Махи гирей';
  else if (lower.includes('thruster')) action = 'Трастеры (выбросы)';
  else if (lower.includes('burpee')) action = 'Берпи';
  else if (lower.includes('running') || lower.includes('jogging') || lower.includes('sprint')) action = 'Бег';
  else if (lower.includes('walking')) action = 'Ходьба';
  else if (lower.includes('bicycling') || lower.includes('cycling')) action = 'Велотренажёр';
  else if (lower.includes('elliptical')) action = 'Эллиптический тренажёр';
  else if (lower.includes('rowing')) action = 'Гребной тренажёр';
  else if (lower.includes('rope jumping')) action = 'Прыжки на скакалке';
  else if (lower.includes('stretch')) action = 'Растяжка';
  else action = 'Упражнение';

  // 2. Снаряд
  const details = [];
  if (lower.includes('barbell') || lower.includes('ez-bar') || lower.includes('ez bar')) details.push('со штангой');
  else if (lower.includes('dumbbell')) details.push('с гантелями');
  else if (lower.includes('kettlebell')) details.push('с гирей');
  else if (lower.includes('cable')) details.push('в блоке');
  else if (lower.includes('machine') || lower.includes('leverage') || lower.includes('smith')) details.push('в тренажёре');
  else if (lower.includes('band')) details.push('с резинкой');
  else if (lower.includes('bodyweight') || lower.includes('body only')) details.push('со своим весом');
  else if (lower.includes('exercise ball') || lower.includes('stability ball')) details.push('на фитболе');
  else if (lower.includes('medicine ball')) details.push('с медболом');

  // 3. Положение и хват
  if (lower.includes('incline')) details.push('на наклонной скамье');
  else if (lower.includes('decline')) details.push('на скамье с уклоном вниз');

  if (lower.includes('seated')) details.push('сидя');
  else if (lower.includes('standing')) details.push('стоя');
  else if (lower.includes('lying')) details.push('лёжа');
  else if (lower.includes('bent-over') || lower.includes('bent over')) details.push('в наклоне');

  if (lower.includes('one-arm') || lower.includes('one arm') || lower.includes('single-arm') || lower.includes('single arm')) details.push('одной рукой');
  if (lower.includes('one-leg') || lower.includes('single-leg') || lower.includes('single leg')) details.push('на одной ноге');
  if (lower.includes('alternating')) details.push('поочерёдно');
  if (lower.includes('wide-grip') || lower.includes('wide grip')) details.push('широким хватом');
  if (lower.includes('close-grip') || lower.includes('close grip')) details.push('узким хватом');
  if (lower.includes('reverse-grip') || lower.includes('reverse grip') || lower.includes('underhand')) details.push('обратным хватом');
  if (lower.includes('rope')) details.push('(канат)');
  if (lower.includes('treadmill')) details.push('на дорожке');

  const suffix = details.length > 0 ? ` ${details.join(' ')}` : '';
  return `${action}${suffix}`.trim();
}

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
  'разведения': ['flyes', 'fly'],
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
  'махи': ['lateral', 'raise', 'swing'],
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
  'тренажере': ['machine', 'leverage'],
  'тренажёре': ['machine', 'leverage'],
  'растяжка': ['stretch']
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
  if (Array.isArray(catalogCache) && catalogCache.length > 0 && catalogCache[0].ruName) {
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
          const ruName = translateExerciseNameToRu(item.name);

          return {
            name: item.name,
            lower: item.name.toLowerCase(),
            ruName,
            ruLower: ruName.toLowerCase(),
            category: ruCategory,
            muscle: ruMuscle,
            equipment: String(item.equipment || '').toLowerCase(),
            rawCat,
            img0: item.images?.[0] || '',
            img1: item.images?.[1] || item.images?.[0] || ''
          };
        });
        try {
          localStorage.setItem('setlab_ex_catalog_v3', JSON.stringify(catalogCache));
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

// Объединённый поиск: всё на русском в заголовке, английский оригинал — дополнительным подзаголовком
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
  }).map(item => ({
    ...item,
    isPrimary: true
  }));

  // 2. Добавляем все упражнения из полной базы 876 упражнений с русскими названиями
  const usedEnNames = new Set(primaryMatches.map(m => m.enName.toLowerCase()));
  let extraMatches = [];

  if (Array.isArray(catalogCache) && catalogCache.length > 0) {
    extraMatches = catalogCache
      .filter(item => {
        if (!item.img0 || usedEnNames.has(item.lower)) return false;
        const matchCat = category === 'Все' || item.category === category;
        if (!matchCat) return false;
        if (!query) return true;
        if (item.ruLower.includes(query) || item.lower.includes(query) || item.muscle.toLowerCase().includes(query)) return true;
        return translatedTokens.some(t => item.lower.includes(t));
      })
      .slice(0, query ? 300 : 180)
      .map(item => {
        const exType = detectExerciseType(item.name, item.rawCat === 'cardio' ? 'cardio' : '');
        const isBw = item.equipment === 'body only' || exType === 'bodyweight';
        return {
          name: item.ruName || translateExerciseNameToRu(item.name),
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