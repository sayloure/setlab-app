// Модуль прогресса, реального календаря (7 дней + оценка), ИИ-разбора недели, веса и карты мышц SETLAB

let muscleMapMode = 'week'; // 'week' | 'month' | 'recovery'
let muscleMapScope = 'all'; // 'all' | 'plan'
let selectedMuscleZoneId = null;
let progressWeekIndex = null; // индекс недели выбранного плана
let realCalendarWeekOffset = 0; // 0 = текущая реальная календарная неделя, -1 = прошлая и т.д.

const MUSCLE_ZONES = [
  { id: 'chest', label: 'Грудь', group: 'upper', baseHours: 48 },
  { id: 'shoulders', label: 'Плечи (дельты)', group: 'upper', baseHours: 48 },
  { id: 'biceps', label: 'Бицепс', group: 'upper', baseHours: 36 },
  { id: 'triceps', label: 'Трицепс', group: 'upper', baseHours: 36 },
  { id: 'forearms', label: 'Предплечья', group: 'upper', baseHours: 24 },
  { id: 'abs', label: 'Пресс и кор', group: 'core', baseHours: 36 },
  { id: 'traps', label: 'Трапеции / Верх спины', group: 'upper', baseHours: 48 },
  { id: 'lats', label: 'Широчайшие', group: 'upper', baseHours: 48 },
  { id: 'lower_back', label: 'Поясница', group: 'core', baseHours: 60 },
  { id: 'quads', label: 'Квадрицепс', group: 'lower', baseHours: 72 },
  { id: 'glutes', label: 'Ягодицы', group: 'lower', baseHours: 72 },
  { id: 'hams', label: 'Бицепс бедра', group: 'lower', baseHours: 72 },
  { id: 'calves', label: 'Икры', group: 'lower', baseHours: 36 }
];

const EXERCISE_BIOMECHANICS_RULES = [
  { keywords: ['жим лежа', 'жим лёжа', 'жим гантел', 'жим в тренажере', 'отжиман', 'кроссовер', 'бабочк', 'сведен', 'пуловер с гантел'], primary: ['chest'], secondary: ['shoulders', 'triceps'] },
  { keywords: ['брусь'], primary: ['triceps', 'chest'], secondary: ['shoulders'] },
  { keywords: ['армейск', 'жим стоя', 'жим сидя', 'жим штанги вверх', 'жим гантелей сидя', 'жим гантелей стоя', 'становой пресс'], primary: ['shoulders'], secondary: ['triceps', 'traps'] },
  { keywords: ['мах', 'разведен', 'протяжк', 'тяга к подбородк'], primary: ['shoulders'], secondary: ['traps'] },
  { keywords: ['face pull', 'лицу'], primary: ['shoulders', 'traps'], secondary: ['biceps'] },
  { keywords: ['шраг'], primary: ['traps'], secondary: ['forearms'] },
  { keywords: ['подтягиван', 'тяга верхнего', 'тяга вертикальн'], primary: ['lats'], secondary: ['biceps', 'traps', 'forearms'] },
  { keywords: ['тяга штанги в наклоне', 'тяга штанги к поясу', 'тяга гантели', 'тяга нижнего', 'тяга горизонтальн', 'тяга т-грифа'], primary: ['lats', 'traps'], secondary: ['biceps', 'lower_back', 'forearms'] },
  { keywords: ['румынск', 'мертв', 'мёртв'], primary: ['hams', 'glutes'], secondary: ['lower_back', 'forearms'] },
  { keywords: ['станов'], primary: ['hams', 'glutes', 'lower_back'], secondary: ['quads', 'traps', 'forearms'] },
  { keywords: ['гиперэкстенз', 'лодочк'], primary: ['lower_back'], secondary: ['glutes', 'hams'] },
  { keywords: ['присед', 'гоблет', 'фронтальн', 'гакк', 'жим ногами'], primary: ['quads'], secondary: ['glutes', 'lower_back'] },
  { keywords: ['выпад', 'болгарск', 'сплит-присед', 'шаг на тумбу'], primary: ['quads', 'glutes'], secondary: ['hams'] },
  { keywords: ['ягодичн', 'мост', 'отведен ног'], primary: ['glutes'], secondary: ['hams'] },
  { keywords: ['разгибани ног'], primary: ['quads'], secondary: [] },
  { keywords: ['сгибани ног'], primary: ['hams'], secondary: ['calves'] },
  { keywords: ['икр', 'носк'], primary: ['calves'], secondary: [] },
  { keywords: ['молот'], primary: ['biceps', 'forearms'], secondary: [] },
  { keywords: ['бицепс', 'сгибани рук', 'подъем на бицепс', 'подъём на бицепс', 'концентрирован'], primary: ['biceps'], secondary: ['forearms'] },
  { keywords: ['трицепс', 'французск', 'разгибани рук', 'разгибани на блоке'], primary: ['triceps'], secondary: [] },
  { keywords: ['предплеч', 'запяст', 'фермер'], primary: ['forearms'], secondary: [] },
  { keywords: ['пресс', 'планк', 'скручиван', 'подъем ног', 'подъём ног', 'велосипед', 'вакуум', 'ролик'], primary: ['abs'], secondary: [] }
];

function getExerciseMuscleWeights(ex) {
  const text = `${ex.name || ''} ${ex.muscle || ''}`.toLowerCase();
  const weights = {};

  for (const rule of EXERCISE_BIOMECHANICS_RULES) {
    if (rule.keywords.some(kw => text.includes(kw))) {
      rule.primary.forEach(id => { weights[id] = Math.max(weights[id] || 0, 1.0); });
      rule.secondary.forEach(id => { if (!weights[id]) weights[id] = 0.5; });
      return weights;
    }
  }

  const fallbackMap = [
    { id: 'chest', kw: ['груд'] },
    { id: 'shoulders', kw: ['плеч', 'дельт'] },
    { id: 'lats', kw: ['спин', 'широчайш'] },
    { id: 'biceps', kw: ['бицепс'] },
    { id: 'triceps', kw: ['трицепс'] },
    { id: 'abs', kw: ['пресс', 'кор'] },
    { id: 'quads', kw: ['ног', 'квадрицепс', 'бедр'] },
    { id: 'glutes', kw: ['ягодиц'] },
    { id: 'calves', kw: ['икр'] }
  ];
  fallbackMap.forEach(f => {
    if (f.kw.some(k => text.includes(k))) weights[f.id] = 1.0;
  });

  return weights;
}

const ANTERIOR_POLYGONS = [
  { zoneId: null, points: ['42.45 2.86 40 11.84 42.04 19.59 46.12 23.27 49.8 25.31 54.69 22.45 57.55 19.18 59.18 10.2 57.14 2.45 49.8 0'] },
  { zoneId: 'traps', points: [
    '55.51 23.67 50.61 33.47 50.61 39.18 61.63 40 70.61 44.9 69.39 36.73 63.27 35.1 58.37 30.61',
    '28.98 44.9 30.2 37.14 36.33 35.1 41.22 30.2 44.49 24.49 48.98 33.88 48.57 39.18 37.96 39.59'
  ]},
  { zoneId: 'shoulders', points: [
    '78.37 53.06 79.59 47.76 79.18 41.22 75.92 37.96 71.02 36.33 72.24 42.86 71.43 47.35',
    '28.16 47.35 21.22 53.06 20 47.76 20.41 40.82 24.49 37.14 28.57 37.14 26.94 43.27'
  ]},
  { zoneId: 'chest', points: [
    '51.84 41.63 51.02 55.1 57.96 57.96 67.76 55.51 70.61 47.35 62.04 41.63',
    '29.8 46.53 31.43 55.51 40.82 57.96 48.16 55.1 47.76 42.04 37.55 42.04'
  ]},
  { zoneId: 'biceps', points: [
    '16.73 68.16 17.96 71.43 22.86 66.12 28.98 53.88 27.76 49.39 20.41 55.92',
    '71.43 49.39 70.2 54.69 76.33 66.12 81.63 71.84 82.86 68.98 78.78 55.51'
  ]},
  { zoneId: 'triceps', points: [
    '69.39 55.51 69.39 61.63 75.92 72.65 77.55 70.2 75.51 67.35',
    '22.45 69.39 29.8 55.51 29.8 60.82 22.86 73.06'
  ]},
  { zoneId: 'forearms', points: [
    '6.12 88.57 10.2 75.1 14.69 70.2 16.33 74.29 19.18 73.47 4.49 97.55 0 100',
    '84.49 69.8 83.27 73.47 80 73.06 95.1 98.37 100 100.41 93.47 89.39 89.8 76.33',
    '77.55 72.24 77.55 77.55 80.41 84.08 85.31 89.8 92.24 101.22 94.69 99.59',
    '6.94 101.22 13.47 90.61 18.78 84.08 21.63 77.14 21.22 71.84 4.9 98.78'
  ]},
  { zoneId: 'abs', points: [
    '68.57 63.27 67.35 57.14 58.78 59.59 60 64.08 60.41 83.27 65.71 78.78 66.53 69.8',
    '33.88 78.37 33.06 71.84 31.02 63.27 32.24 57.14 40.82 59.18 39.18 63.27 39.18 83.67',
    '56.33 59.18 57.96 64.08 58.37 77.96 58.37 92.65 56.33 98.37 55.1 104.08 51.43 107.76 51.02 84.49 50.61 67.35 51.02 57.14',
    '43.67 58.78 48.57 57.14 48.98 67.35 48.57 84.49 48.16 107.35 44.49 103.67 40.82 91.43 40.82 78.37 41.22 64.49'
  ]},
  { zoneId: 'glutes', points: [
    '52.65 110.2 54.29 124.9 60 110.2 62.04 100 64.9 94.29 60 92.65 56.73 104.49',
    '47.76 110.61 44.9 125.31 42.04 115.92 40.41 113.06 39.59 107.35 37.96 102.45 34.69 93.88 39.59 92.24 41.63 99.18 43.67 105.31'
  ]},
  { zoneId: 'quads', points: [
    '34.69 98.78 37.14 108.16 37.14 127.76 34.29 137.14 31.02 132.65 29.39 120 28.16 111.43 29.39 100.82 32.24 94.69',
    '63.27 105.71 64.49 100 66.94 94.69 70.2 101.22 71.02 111.84 68.16 133.06 65.31 137.55 62.45 128.57 62.04 111.43',
    '38.78 129.39 38.37 112.24 41.22 118.37 44.49 129.39 42.86 135.1 40 146.12 36.33 146.53 35.51 140',
    '59.59 145.71 55.51 128.98 60.82 113.88 61.22 130.2 64.08 139.59 62.86 146.53',
    '32.65 138.37 26.53 145.71 25.71 136.73 25.71 127.35 26.94 114.29 29.39 133.47',
    '71.84 113.06 73.88 124.08 73.88 140.41 72.65 145.71 66.53 138.37 70.2 133.47'
  ]},
  { zoneId: null, points: [
    '33.88 140 34.69 143.27 35.51 147.35 36.33 151.02 35.1 156.73 29.8 156.73 27.35 152.65 27.35 147.35 30.2 144.08',
    '65.71 140 72.24 147.76 72.24 152.24 69.8 157.14 64.9 156.73 62.86 151.02',
    '71.5 199.5 72.65 196.8 79.59 196.8 80.5 199.5 79.2 202.5 76.5 204.5 73.2 204.5 71.8 202.5',
    '19 199.5 20.82 196.8 26.94 196.8 28.5 199.5 27.2 202.5 24 204.5 21.5 204.5 20 202.5'
  ]},
  { zoneId: 'calves', points: [
    '71.43 160.41 73.47 153.47 76.73 161.22 79.59 167.76 78.37 187.76 79.59 195.51 74.69 195.51',
    '24.9 194.69 27.76 164.9 28.16 160.41 26.12 154.29 24.9 157.55 22.45 161.63 20.82 167.76 22.04 188.16 20.82 195.51',
    '72.65 195.1 69.8 159.18 65.31 158.37 64.08 162.45 64.08 165.31 65.71 177.14',
    '35.51 158.37 35.92 162.45 35.92 166.94 35.1 172.24 35.1 176.73 32.24 182.04 30.61 187.35 26.94 194.69 27.35 187.76 28.16 180.41 28.57 175.51 28.98 169.8 29.8 164.08 30.2 158.78'
  ]}
];

const POSTERIOR_POLYGONS = [
  { zoneId: null, points: ['50.64 0 45.96 0.85 40.85 5.53 40.43 12.77 45.11 20 55.74 20 59.15 13.62 59.57 4.68 55.74 1.28'] },
  { zoneId: 'traps', points: [
    '44.68 21.7 47.66 21.7 47.23 38.3 47.66 64.68 38.3 53.19 35.32 40.85 31.06 36.6 39.15 33.19 43.83 27.23',
    '52.34 21.7 55.74 21.7 56.6 27.23 60.85 32.77 68.94 36.6 64.68 40.43 61.7 53.19 52.34 64.68 53.19 38.3'
  ]},
  { zoneId: 'shoulders', points: [
    '29.36 37.02 22.98 39.15 17.45 44.26 18.3 53.62 24.26 49.36 27.23 46.38',
    '71.06 37.02 78.3 39.57 82.55 44.68 81.7 53.62 74.89 48.94 72.34 45.11'
  ]},
  { zoneId: 'lats', points: [
    '31.06 38.72 28.09 48.94 28.51 55.32 34.04 75.32 47.23 71.06 47.23 66.38 36.6 54.04 33.62 41.28',
    '68.94 38.72 71.91 49.36 71.49 56.17 65.96 75.32 52.77 71.06 52.77 66.38 63.4 54.47 66.38 41.7'
  ]},
  { zoneId: 'triceps', points: [
    '26.81 49.79 17.87 55.74 14.47 72.34 16.6 81.7 21.7 63.83 26.81 55.74',
    '73.62 50.21 82.13 55.74 85.96 73.19 83.4 82.13 77.87 62.98 73.19 55.74',
    '26.81 58.3 26.81 68.51 22.98 75.32 19.15 77.45 22.55 65.53',
    '72.77 58.3 77.02 64.68 80.43 77.45 76.6 75.32 72.77 68.94'
  ]},
  { zoneId: 'lower_back', points: [
    '47.66 72.77 34.47 77.02 35.32 83.4 49.36 102.13 46.81 82.98',
    '52.34 72.77 65.53 77.02 64.68 83.4 50.64 102.13 53.19 83.83'
  ]},
  { zoneId: 'forearms', points: [
    '86.38 75.74 91.06 83.4 93.19 94.04 100 106.38 96.17 104.26 88.09 89.36 84.26 83.83',
    '13.62 75.74 8.94 83.83 6.81 93.62 0 106.38 3.83 104.26 12.34 88.51 15.74 82.98',
    '81.28 79.57 77.45 77.87 79.15 84.68 91.06 103.83 93.19 108.94 94.47 104.68',
    '18.72 79.57 22.13 77.87 20.85 84.26 9.36 102.98 6.81 108.51 5.11 104.68'
  ]},
  { zoneId: 'glutes', points: [
    '44.68 99.57 30.21 108.51 29.79 118.72 31.49 125.96 47.23 121.28 49.36 114.89',
    '55.32 99.15 51.06 114.47 52.34 120.85 68.09 125.96 69.79 119.15 69.36 108.51'
  ]},
  { zoneId: 'hams', points: [
    '48.09 122.98 44.68 122.98 41.28 125.53 45.11 144.26 48.51 135.74 48.94 129.36',
    '51.91 122.55 55.74 123.4 59.15 125.96 54.89 144.26 51.91 136.17 51.06 129.36',
    '28.94 122.13 31.06 129.36 36.6 125.96 35.32 135.32 34.47 150.21 29.36 158.3 28.94 146.81 27.66 141.28 27.23 131.49',
    '71.49 121.7 69.36 128.94 63.83 125.96 65.53 136.6 66.38 150.21 71.06 158.3 71.49 147.66 72.77 142.13 73.62 131.91',
    '38.72 125.53 44.26 145.96 40.43 166.81 36.17 152.77 37.02 135.32',
    '61.7 125.53 63.4 136.17 64.26 153.19 60 166.81 56.17 146.38'
  ]},
  { zoneId: null, points: [
    '34.47 153.19 31.06 159.15 33.62 166.38 37.45 162.55',
    '66.38 153.62 62.98 162.98 66.81 166.38 69.36 159.15'
  ]},
  { zoneId: 'calves', points: [
    '29.36 160.43 28.51 167.23 24.68 179.57 23.83 192.77 25.53 197.02 28.51 193.19 29.79 180 31.91 171.06 31.91 166.81',
    '37.45 165.11 35.32 167.66 33.19 171.91 31.06 180.43 30.21 191.91 34.04 200 38.72 190.64 39.15 168.94',
    '62.98 165.11 61.28 168.51 61.7 190.64 66.38 199.57 70.64 191.91 68.94 179.57 66.81 170.21',
    '70.64 160.43 72.34 168.51 75.74 179.15 76.6 192.77 74.47 196.6 72.34 193.62 70.64 179.57 68.09 168.09',
    '28.51 195.74 30.21 195.74 33.62 201.7 30.64 220 28.51 213.62 26.81 198.3',
    '69.79 195.74 71.91 195.74 73.62 198.3 71.91 213.19 70.21 219.57 67.23 202.13'
  ]}
];

function setMuscleMapMode(mode) {
  muscleMapMode = mode;
  renderProgressTab();
  haptic('light');
}

function setMuscleMapScope(scope) {
  muscleMapScope = scope;
  renderProgressTab();
  haptic('light');
}

function selectMuscleZone(zoneId) {
  selectedMuscleZoneId = (selectedMuscleZoneId === zoneId) ? null : zoneId;
  renderProgressTab();
  haptic('light');
}

function getCalendarWeekIndex(plan) {
  if (!plan || !Array.isArray(plan.weeks) || plan.weeks.length <= 1) return 0;
  const todayIso = getTodayIsoDate();

  for (let i = 0; i < plan.weeks.length; i++) {
    const days = plan.weeks[i].days || [];
    const dates = days.map(d => d.scheduledDate).filter(Boolean).sort();
    if (dates.length > 0) {
      const firstDate = dates[0];
      const lastDate = dates[dates.length - 1];
      if (todayIso >= firstDate && todayIso <= lastDate) return i;
      if (todayIso < firstDate) return i;
    }
  }
  return Math.min(state.activeWeek || 0, plan.weeks.length - 1);
}

function shiftProgressWeek(delta) {
  const plan = typeof getActivePlan === 'function' ? getActivePlan() : null;
  if (!plan || !Array.isArray(plan.weeks)) return;
  const maxIdx = plan.weeks.length - 1;
  const cur = progressWeekIndex === null ? getCalendarWeekIndex(plan) : progressWeekIndex;
  progressWeekIndex = Math.max(0, Math.min(maxIdx, cur + delta));
  renderProgressTab();
  haptic('light');
}

function shiftRealCalendarWeek(delta) {
  realCalendarWeekOffset += delta;
  renderProgressTab();
  haptic('light');
}

function toLocalIsoDate(dt) {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function parseHistoryTimestamp(h, fallbackIdx) {
  if (h.completedAt && !isNaN(Number(h.completedAt))) return Number(h.completedAt);
  if (h.date && h.date.includes('.')) {
    const parts = h.date.split('.').map(Number);
    if (parts.length === 3) {
      const dt = new Date(parts[2], parts[1] - 1, parts[0], 12, 0, 0);
      if (!isNaN(dt.getTime())) return dt.getTime();
    }
  }
  return Date.now() - Math.max(1, fallbackIdx * 24) * 3600000;
}

function getSelectedWeekDateRange(plan, weekIdx) {
  const days = plan?.weeks?.[weekIdx]?.days || [];
  const dates = days.map(d => d.scheduledDate).filter(Boolean).sort();

  let anchorIso = dates[0];
  if (!anchorIso) {
    const base = new Date();
    base.setDate(base.getDate() + (weekIdx - getCalendarWeekIndex(plan)) * 7);
    anchorIso = toLocalIsoDate(base);
  }

  const [y, m, d] = anchorIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = (dt.getDay() + 6) % 7;
  const mondayStart = new Date(y, m - 1, d - dow, 0, 0, 0, 0).getTime();
  const sundayEnd = mondayStart + 7 * 86400000 - 1;

  return { startMs: mondayStart, endMs: sundayEnd };
}

function getExerciseRpeMultiplier(ex, sessionRpe) {
  const sessionMult = sessionRpe === 'hard' ? 1.2 : sessionRpe === 'easy' ? 0.8 : 1.0;
  const sets = ex.setsDetail || (ex.sets ? ex.sets.filter(s => s.done) : null);
  if (!Array.isArray(sets) || sets.length === 0) return sessionMult;

  let sum = 0;
  sets.forEach(s => {
    sum += s.rpe === 'hard' ? 1.3 : s.rpe === 'easy' ? 0.7 : 1.0;
  });
  const exMult = sum / sets.length;
  return Number(((exMult * 0.7) + (sessionMult * 0.3)).toFixed(2));
}

function calculateMuscleAnalytics(targetWeekIdx = null) {
  const sleepHoursMap = { '<5ч': 4.5, '5-6ч': 5.5, '6-7ч': 6.5, '7-8ч': 7.5, '8+ч': 8.5 };
  const sleepH = sleepHoursMap[state.profile?.sleep] || 7.5;
  const sleepFactor = sleepH < 6 ? 1.25 : sleepH < 7 ? 1.1 : 0.95;

  const activePlanForScope = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const weekIdxToUse = targetWeekIdx !== null
    ? targetWeekIdx
    : (progressWeekIndex !== null ? progressWeekIndex : getCalendarWeekIndex(activePlanForScope));

  const weekRange = getSelectedWeekDateRange(activePlanForScope, weekIdxToUse);
  const nowMs = Date.now();
  const monthCutoffMs = nowMs - 28 * 86400000;
  const recoveryCutoffMs = nowMs - 5 * 86400000;

  const zoneData = {};
  MUSCLE_ZONES.forEach(z => {
    zoneData[z.id] = {
      fatigueScore: 0,
      weekLoad: 0,
      weekExercises: {},
      monthLoad: 0,
      monthExercises: {}
    };
  });

  const scopedHistory = (state.workoutHistory || []).filter(h => {
    if (muscleMapScope !== 'plan' || !activePlanForScope) return true;
    if (h.sessionKey && h.sessionKey.startsWith(activePlanForScope.id + '_')) return true;
    return h.planTitle === activePlanForScope.title;
  });

  const applyExerciseLoad = (ex, setsCount, rpeMult, hoursAgo, ts, isInSelectedWeek) => {
    const weightsMap = getExerciseMuscleWeights(ex);
    const exName = ex.name || 'Упражнение';

    Object.entries(weightsMap).forEach(([zoneId, roleWeight]) => {
      const z = MUSCLE_ZONES.find(item => item.id === zoneId);
      if (!z || !zoneData[zoneId]) return;

      const effSets = Number((setsCount * roleWeight).toFixed(1));
      const isSecondary = roleWeight < 1.0;

      if (ts >= recoveryCutoffMs) {
        const effHours = z.baseHours * sleepFactor * rpeMult;
        const remainingRatio = Math.max(0, 1 - hoursAgo / effHours);
        const addLoad = Math.min(85, setsCount * 14 * rpeMult * roleWeight) * remainingRatio;
        zoneData[zoneId].fatigueScore = Math.min(94, zoneData[zoneId].fatigueScore + addLoad);
      }
      if (isInSelectedWeek) {
        zoneData[zoneId].weekLoad += effSets;
        if (!zoneData[zoneId].weekExercises[exName]) {
          zoneData[zoneId].weekExercises[exName] = { sets: 0, isSecondary };
        }
        zoneData[zoneId].weekExercises[exName].sets += setsCount;
      }
      if (ts >= monthCutoffMs) {
        zoneData[zoneId].monthLoad += effSets;
        if (!zoneData[zoneId].monthExercises[exName]) {
          zoneData[zoneId].monthExercises[exName] = { sets: 0, isSecondary };
        }
        zoneData[zoneId].monthExercises[exName].sets += setsCount;
      }
    });
  };

  scopedHistory.forEach((h, idx) => {
    const ts = parseHistoryTimestamp(h, idx);
    const hoursAgo = Math.max(0.5, (nowMs - ts) / 3600000);

    let isInSelectedWeek = (ts >= weekRange.startMs && ts <= weekRange.endMs);
    if (h.sessionKey && activePlanForScope && h.sessionKey.startsWith(activePlanForScope.id + '_')) {
      isInSelectedWeek = h.sessionKey.startsWith(`${activePlanForScope.id}_w${weekIdxToUse}_`);
    }

    (h.exercises || []).forEach(ex => {
      const setsCount = Number(ex.setsCount) || ex.setsDetail?.length || 3;
      const rpeMult = getExerciseRpeMultiplier(ex, h.rpe);
      applyExerciseLoad(ex, setsCount, rpeMult, hoursAgo, ts, isInSelectedWeek);
    });
  });

  const activeDay = activePlanForScope?.weeks?.[state.activeWeek]?.days?.[state.activeDay];
  if (activeDay && !activeDay.completed) {
    const isActiveWeekSelected = state.activeWeek === weekIdxToUse;
    (activeDay.exercises || []).forEach(ex => {
      const doneSets = (ex.sets || []).filter(s => s.done);
      if (doneSets.length <= 0) return;
      const rpeMult = getExerciseRpeMultiplier(ex, 'good');
      applyExerciseLoad(ex, doneSets.length, rpeMult, 0.5, nowMs, isActiveWeekSelected);
    });
  }

  const maxWeek = Math.max(1, ...MUSCLE_ZONES.map(z => zoneData[z.id].weekLoad));
  const maxMonth = Math.max(1, ...MUSCLE_ZONES.map(z => zoneData[z.id].monthLoad));

  const zones = MUSCLE_ZONES.map(z => {
    const d = zoneData[z.id];
    const readiness = Math.max(10, Math.min(100, Math.round(100 - d.fatigueScore)));
    const effHours = Math.round(z.baseHours * sleepFactor);
    const hoursToFull = readiness >= 98 ? 0 : Math.max(1, Math.round(((100 - readiness) / 100) * effHours));
    const hoursToTrainable = readiness >= 80 ? 0 : Math.max(1, Math.round(((80 - readiness) / 100) * effHours));

    const toSortedList = mapObj => Object.entries(mapObj)
      .map(([name, info]) => ({ name, sets: info.sets, isSecondary: info.isSecondary }))
      .sort((a, b) => (a.isSecondary === b.isSecondary ? b.sets - a.sets : a.isSecondary ? 1 : -1));

    const wLoad = Number(d.weekLoad.toFixed(1));
    const mLoad = Number(d.monthLoad.toFixed(1));

    return {
      ...z,
      readiness,
      hoursToFull,
      hoursToTrainable,
      weekSets: wLoad,
      weekIntensity: wLoad === 0 ? 0 : Math.min(1, wLoad / Math.max(maxWeek, 5)),
      weekExercises: toSortedList(d.weekExercises),
      monthSets: mLoad,
      monthIntensity: mLoad === 0 ? 0 : Math.min(1, mLoad / Math.max(maxMonth, 14)),
      monthExercises: toSortedList(d.monthExercises)
    };
  });

  const avgGroup = grp => {
    const list = zones.filter(z => z.group === grp);
    return list.length ? Math.round(list.reduce((s, i) => s + i.readiness, 0) / list.length) : 100;
  };

  const upperPct = avgGroup('upper');
  const corePct = avgGroup('core');
  const lowerPct = avgGroup('lower');
  const overallPct = Math.round((upperPct + corePct + lowerPct) / 3);
  const recovering = zones.filter(z => z.readiness < 85).sort((a, b) => a.readiness - b.readiness);

  const maxHoursToTrainable = Math.max(0, ...zones.map(z => z.hoursToTrainable));
  const maxHoursToFull = Math.max(0, ...zones.map(z => z.hoursToFull));

  return {
    zones,
    upperPct,
    corePct,
    lowerPct,
    overallPct,
    recovering,
    maxHoursToTrainable,
    maxHoursToFull
  };
}

function getRecoverySummaryForAI() {
  const analytics = calculateMuscleAnalytics();
  return {
    overallReadinessPct: analytics.overallPct,
    hoursUntilNextOptimalSession: analytics.maxHoursToTrainable,
    fatiguedMuscles: analytics.zones
      .filter(z => z.readiness < 90)
      .map(z => ({
        muscle: z.label,
        readinessPct: z.readiness,
        hoursToTrainable: z.hoursToTrainable
      }))
  };
}

function getNutritionSummaryForAI() {
  const targets = typeof calculateDailyMacroTargets === 'function'
    ? calculateDailyMacroTargets()
    : { calories: 2200, protein: 150, fat: 70, carbs: 220, waterMl: 2500 };

  const log = state.nutritionLog || {};
  const waterLog = state.waterLog || {};
  const loggedDates = Object.keys(log).filter(d => Array.isArray(log[d]) && log[d].length > 0).sort().slice(-7);

  if (loggedDates.length === 0) {
    return { loggedDays: 0, targets, note: 'Дневник питания за период не заполнялся' };
  }

  let sumCal = 0, sumProt = 0, sumFat = 0, sumCarb = 0, sumWater = 0;
  loggedDates.forEach(dateIso => {
    log[dateIso].forEach(item => {
      sumCal += Number(item.calories) || 0;
      sumProt += Number(item.protein) || 0;
      sumFat += Number(item.fat) || 0;
      sumCarb += Number(item.carbs) || 0;
    });
    sumWater += Number(waterLog[dateIso]) || 0;
  });

  const n = loggedDates.length;
  return {
    loggedDays: n,
    avgCalories: Math.round(sumCal / n),
    avgProtein: Math.round(sumProt / n),
    avgFat: Math.round(sumFat / n),
    avgCarbs: Math.round(sumCarb / n),
    avgWaterMl: Math.round(sumWater / n),
    targets
  };
}

async function generateWeeklyAISummary(weekIdx) {
  const plan = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const weekObj = plan?.weeks?.[weekIdx];
  if (!weekObj) return;

  const btn = document.getElementById('prog-ai-week-btn');
  const statusEl = document.getElementById('prog-ai-week-status');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ ИИ анализирует тренировки, питание и вес...';
  }
  if (statusEl) statusEl.textContent = '';

  try {
    const daysSummary = (weekObj.days || []).map(d => ({
      day: d.dayName,
      date: d.scheduledDate,
      focus: d.focus,
      status: d.completed ? 'completed' : d.skipped ? 'skipped' : 'planned',
      rpe: d.summary?.rpe || null,
      tonnage: d.summary?.tonnage || 0,
      note: d.summary?.note || ''
    }));

    const nutritionSnap = getNutritionSummaryForAI();
    const recoverySnap = getRecoverySummaryForAI();
    const weightSnap = typeof calcWeightAnalytics === 'function' ? calcWeightAnalytics() : null;

    const parsed = await callAI([
      {
        role: 'system',
        content: `Ты персональный фитнес-тренер, спортивный нутрициолог и врач ЛФК в одном лице.
Проанализируй неделю ученика комплексно: тренировки, питание (КБЖУ и вода относительно цели), динамику веса тела, сон и восстановление мышц.
Пиши конкретно, по делу и дружелюбно на русском. Отвечай ТОЛЬКО валидным JSON:
{
  "summary": "Общий итог недели (2-3 предложения: что сделали, как держим ритм)",
  "nutritionAdvice": "Разбор питания и конкретный совет на каждый день по КБЖУ/воде",
  "nextWeekFocus": "На что обратить внимание на следующей неделе в тренировках и восстановлении"
}`
      },
      {
        role: 'user',
        content: `Цели: ${getGoalNamesText()}. Профиль: вес ${state.profile.weight} кг (цель ${state.profile.targetWeight} кг), сон ${state.profile.sleep}, травмы: ${state.profile.injuries || 'нет'}. Неделя ${weekObj.weekNumber} плана "${plan.title}": ${JSON.stringify(daysSummary)}. Питание: ${JSON.stringify(nutritionSnap)}. Восстановление: ${JSON.stringify(recoverySnap)}. Динамика веса: ${weightSnap ? `средний 7дн ${weightSnap.avg7} кг, изменение ${weightSnap.totalDelta} кг` : 'нет данных'}.`
      }
    ], 0.45);

    weekObj.aiWeeklyReview = {
      generatedAt: new Date().toLocaleDateString('ru-RU'),
      summary: String(parsed.summary || 'Неделя проанализирована.'),
      nutritionAdvice: String(parsed.nutritionAdvice || ''),
      nextWeekFocus: String(parsed.nextWeekFocus || '')
    };
    saveState();
    renderProgressTab();
    haptic('success');
  } catch (err) {
    if (statusEl) statusEl.textContent = `Ошибка: ${err.message}`;
    if (btn) {
      btn.disabled = false;
      btn.textContent = '✨ Сделать ИИ-разбор недели';
    }
  }
}

function quickLogProgressWeight() {
  const inp = document.getElementById('prog-quick-weight-input');
  const val = Number(inp?.value);
  if (!val || val < 30 || val > 300) return;

  addOrUpdateWeightPoint(getTodayIsoDate(), val, 'fasted');
  inp.value = '';
  renderAll();
  haptic('success');
}

function calculateSingleWorkoutMuscleMap(exercises) {
  const loads = {};
  MUSCLE_ZONES.forEach(z => { loads[z.id] = 0; });

  (exercises || []).forEach(ex => {
    const setsCount = Number(ex.setsCount) || ex.setsDetail?.length || (ex.sets ? ex.sets.filter(s => s.done).length || ex.sets.length : 3);
    const weightsMap = getExerciseMuscleWeights(ex);
    Object.entries(weightsMap).forEach(([zoneId, roleWeight]) => {
      if (loads[zoneId] !== undefined) {
        loads[zoneId] += setsCount * roleWeight;
      }
    });
  });

  const maxLoad = Math.max(1, ...Object.values(loads));
  const zones = MUSCLE_ZONES.map(z => {
    const val = Number(loads[z.id].toFixed(1));
    return {
      ...z,
      weekSets: val,
      weekIntensity: val === 0 ? 0 : Math.min(1, val / Math.max(maxLoad, 3))
    };
  });
  return { zones };
}

function getZoneStyle(zone, mode, isSelected) {
  let fill = '#222938';
  let opacity = 0.95;
  let stroke = '#11151c';

  if (mode === 'week' || mode === 'month') {
    const sets = mode === 'month' ? zone.monthSets : zone.weekSets;
    const intensity = mode === 'month' ? zone.monthIntensity : zone.weekIntensity;
    if (sets > 0) {
      if (intensity < 0.35) { fill = '#1e3a8a'; opacity = 0.75; stroke = '#2563eb'; }
      else if (intensity < 0.65) { fill = '#2563eb'; opacity = 0.88; stroke = '#3b82f6'; }
      else if (intensity < 0.88) { fill = '#3b82f6'; opacity = 0.95; stroke = '#60a5fa'; }
      else { fill = '#60a5fa'; opacity = 1; stroke = '#93c5fd'; }
    }
  } else {
    if (zone.readiness < 50) { fill = '#ef4444'; opacity = 0.88; stroke = '#f87171'; }
    else if (zone.readiness < 80) { fill = '#f59e0b'; opacity = 0.82; stroke = '#fbbf24'; }
    else { fill = '#10b981'; opacity = 0.45; stroke = '#34d399'; }
  }

  return `fill="${fill}" fill-opacity="${opacity}" stroke="${isSelected ? '#ffffff' : stroke}" stroke-width="${isSelected ? '1.3' : '0.6'}" stroke-linejoin="round"`;
}

function buildPolygonsHtml(polyGroups, zMap, mode, interactive) {
  return polyGroups.map(group => {
    if (!group.zoneId) {
      return group.points.map(pts =>
        `<polygon points="${pts}" fill="#1a202c" stroke="#2c3545" stroke-width="0.6" stroke-linejoin="round" />`
      ).join('');
    }
    const z = zMap[group.zoneId] || { readiness: 100, weekSets: 0, weekIntensity: 0, monthSets: 0, monthIntensity: 0 };
    const isSel = interactive && group.zoneId === selectedMuscleZoneId;
    const clickAttr = interactive ? `onclick="selectMuscleZone('${group.zoneId}')" class="cursor-pointer transition-opacity hover:opacity-90"` : '';
    const styleAttr = getZoneStyle(z, mode, isSel);

    return group.points.map(pts =>
      `<polygon points="${pts}" ${clickAttr} ${styleAttr} />`
    ).join('');
  }).join('');
}

function renderDualAnatomicalSvg(zonesList, mode = 'week', interactive = true, maxWidthClass = 'max-w-[140px]') {
  const zMap = {};
  zonesList.forEach(z => { zMap[z.id] = z; });

  const anteriorHtml = buildPolygonsHtml(ANTERIOR_POLYGONS, zMap, mode, interactive);
  const posteriorHtml = buildPolygonsHtml(POSTERIOR_POLYGONS, zMap, mode, interactive);

  return `
    <div class="grid grid-cols-2 gap-2 items-center">
      <div class="text-center">
        <div class="text-[9px] uppercase tracking-widest text-zinc-500 font-bold mb-1">Спереди</div>
        <svg viewBox="0 0 100 206" class="w-full ${maxWidthClass} mx-auto select-none overflow-visible">
          ${anteriorHtml}
        </svg>
      </div>
      <div class="text-center">
        <div class="text-[9px] uppercase tracking-widest text-zinc-500 font-bold mb-1">Сзади</div>
        <svg viewBox="0 0 100 222" class="w-full ${maxWidthClass} mx-auto select-none overflow-visible">
          ${posteriorHtml}
        </svg>
      </div>
    </div>
  `;
}

function renderMiniWorkoutMuscleMap(exercises) {
  if (!Array.isArray(exercises) || exercises.length === 0) return '';
  const mapData = calculateSingleWorkoutMuscleMap(exercises);
  const worked = mapData.zones.filter(z => z.weekSets > 0).sort((a, b) => b.weekSets - a.weekSets);
  if (worked.length === 0) return '';

  return `
    <div class="bg-zinc-950/90 border border-zinc-800/90 rounded-2xl p-3 space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Карта нагрузки</span>
        <span class="text-[10px] text-blue-400 font-semibold truncate max-w-[65%]">${worked.slice(0, 3).map(z => z.label).join(', ')}</span>
      </div>
      ${renderDualAnatomicalSvg(mapData.zones, 'week', false, 'max-w-[98px]')}
    </div>
  `;
}

function renderActivityRingsSvg(exPct, workPct, repsPct) {
  const ring = (r, pct, color, bg) => {
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, pct));
    const offset = c - (clamped / 100) * c;
    return `
      <circle cx="54" cy="54" r="${r}" fill="none" stroke="${bg}" stroke-width="9"/>
      <circle cx="54" cy="54" r="${r}" fill="none" stroke="${color}" stroke-width="9"
        stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
        transform="rotate(-90 54 54)"/>
    `;
  };
  return `
    <svg viewBox="0 0 108 108" class="w-24 h-24 shrink-0">
      ${ring(44, exPct, '#f43f5e', '#3f1d24')}
      ${ring(32, workPct, '#10b981', '#14332a')}
      ${ring(20, repsPct, '#38bdf8', '#152a38')}
    </svg>
  `;
}

function openWeekDayHistory(weekIdx, dayIdx) {
  const plan = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const dayObj = plan?.weeks?.[weekIdx]?.days?.[dayIdx];
  if (!dayObj || !dayObj.completed) return;

  const histId = dayObj.summary?.historyId;
  const expectedTitle = `Нед ${weekIdx + 1} · ${dayObj.dayName} (${dayObj.focus})`;
  let histIdx = -1;

  if (histId) {
    histIdx = (state.workoutHistory || []).findIndex(h => h.id === histId);
  }
  if (histIdx === -1) {
    histIdx = (state.workoutHistory || []).findIndex(h => h.dayTitle === expectedTitle && h.planTitle === plan?.title);
  }
  if (histIdx === -1 && (state.workoutHistory || []).length > 0) {
    histIdx = 0;
  }

  if (histIdx !== -1 && typeof openHistoryDetailModal === 'function') {
    openHistoryDetailModal(histIdx);
  }
}

function openHistoryById(histId) {
  if (!histId) return;
  const idx = (state.workoutHistory || []).findIndex(h => h.id === histId);
  if (idx !== -1 && typeof openHistoryDetailModal === 'function') {
    openHistoryDetailModal(idx);
  }
}

function calculateWeekStatsByIndex(weekIdx) {
  const plan = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const weekObj = plan?.weeks?.[weekIdx] || plan?.weeks?.[0];
  const weekDays = weekObj?.days || [];
  const targetWorkouts = weekDays.length || state.profile?.frequency || 3;

  let doneWorkouts = 0;
  let totalExercises = 0;
  let totalReps = 0;

  weekDays.forEach(d => {
    if (d.completed) {
      doneWorkouts++;
      (d.exercises || []).forEach(ex => {
        totalExercises++;
        (ex.sets || []).forEach(s => {
          if (s.done) totalReps += Number(s.reps) || 0;
        });
      });
    }
  });

  return { weekObj, weekDays, targetWorkouts, doneWorkouts, totalExercises, totalReps };
}

// Расчёт и отрисовка блока 2: Реальный календарь (Пн-Вс, все планы, оценка недели)
function renderRealCalendarBlock() {
  const card = document.getElementById('prog-real-calendar-card');
  if (!card) return;

  const now = new Date();
  const todayIso = toLocalIsoDate(now);
  const todayDow = (now.getDay() + 6) % 7; // 0 = Пн ... 6 = Вс
  const mondayDt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayDow + realCalendarWeekOffset * 7);

  const dayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const days = [];

  for (let i = 0; i < 7; i++) {
    const dt = new Date(mondayDt.getFullYear(), mondayDt.getMonth(), mondayDt.getDate() + i);
    const iso = toLocalIsoDate(dt);
    const startMs = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 0, 0, 0, 0).getTime();
    const endMs = startMs + 86400000 - 1;

    // Собираем все выполненные тренировки за этот реальный день из ВСЕХ планов
    const dayWorkouts = (state.workoutHistory || []).filter((h, idx) => {
      const ts = parseHistoryTimestamp(h, idx);
      return ts >= startMs && ts <= endMs;
    });

    // Проверяем, запланирована ли тренировка в активном плане на этот день
    let isScheduled = false;
    (state.plans || []).forEach(p => {
      (p.weeks || []).forEach(w => {
        (w.days || []).forEach(d => {
          if (d.scheduledDate === iso && !d.completed && !d.skipped) isScheduled = true;
        });
      });
    });

    let sets = 0;
    let reps = 0;
    let rpeWeight = 0;
    dayWorkouts.forEach(w => {
      sets += Number(w.doneSets) || 0;
      (w.exercises || []).forEach(ex => {
        (ex.setsDetail || []).forEach(s => { reps += Number(s.reps) || 0; });
      });
      rpeWeight += w.rpe === 'hard' ? 1.3 : w.rpe === 'easy' ? 0.8 : 1.0;
    });

    days.push({
      iso,
      shortDate: `${String(dt.getDate()).padStart(2, '0')}.${String(dt.getMonth() + 1).padStart(2, '0')}`,
      dayShort: dayNames[i],
      isToday: iso === todayIso,
      isScheduled,
      workouts: dayWorkouts,
      sets,
      reps,
      intensityScore: dayWorkouts.length > 0 ? Math.max(18, sets * rpeWeight) : 0
    });
  }

  const totalSessions = days.reduce((s, d) => s + d.workouts.length, 0);
  const totalSets = days.reduce((s, d) => s + d.sets, 0);
  const totalReps = days.reduce((s, d) => s + d.reps, 0);
  const targetFreq = Number(state.profile?.frequency) || 3;

  // Оценка недели (A+ / A / B / C / —) как в StayActive
  let grade = '—';
  let gradeHeadline = 'Пока без тренировок';
  let gradeColor = 'text-zinc-400 border-zinc-700 bg-zinc-900';

  if (totalSessions > 0) {
    const ratio = totalSessions / Math.max(targetFreq, 1);
    if (ratio >= 1.2) {
      grade = 'A+';
      gradeHeadline = 'Мощный темп, выше плана!';
      gradeColor = 'text-emerald-400 border-emerald-500 bg-emerald-500/15';
    } else if (ratio >= 0.95) {
      grade = 'A';
      gradeHeadline = 'Отличная неделя, план выполнен!';
      gradeColor = 'text-blue-400 border-blue-500 bg-blue-500/15';
    } else if (ratio >= 0.6) {
      grade = 'B';
      gradeHeadline = 'Хороший ход, держим ритм';
      gradeColor = 'text-sky-400 border-sky-500 bg-sky-500/15';
    } else {
      grade = 'C';
      gradeHeadline = 'Начало положено, втягиваемся';
      gradeColor = 'text-amber-400 border-amber-500 bg-amber-500/15';
    }
  } else if (realCalendarWeekOffset > 0) {
    gradeHeadline = 'Будущая неделя по календарю';
  }

  const maxBar = Math.max(1, ...days.map(d => d.intensityScore));
  const rangeLabel = `${days[0].shortDate} – ${days[6].shortDate}`;
  const weekCaption = realCalendarWeekOffset === 0
    ? 'Текущая неделя'
    : realCalendarWeekOffset === -1
      ? 'Прошлая неделя'
      : rangeLabel;

  card.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <div>
        <div class="text-xs font-black uppercase tracking-wider text-white">Календарь · Все планы</div>
        <div class="text-[10px] text-zinc-400">${rangeLabel}</div>
      </div>
      <div class="flex items-center gap-1.5">
        <button onclick="shiftRealCalendarWeek(-1)" class="w-7 h-7 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 text-xs">←</button>
        <span class="text-[11px] font-bold text-zinc-300 min-w-[88px] text-center">${weekCaption}</span>
        <button onclick="shiftRealCalendarWeek(1)" class="w-7 h-7 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 text-xs">→</button>
      </div>
    </div>

    <!-- Оценка недели и общая сводка по всем планам -->
    <div class="flex items-center gap-3 bg-zinc-950/90 border border-zinc-800/90 rounded-2xl p-3">
      <div class="w-12 h-12 rounded-full border-2 ${gradeColor} flex items-center justify-center font-black text-lg shrink-0">
        ${grade}
      </div>
      <div class="min-w-0">
        <div class="text-xs font-bold text-white truncate">${gradeHeadline}</div>
        <div class="text-[11px] text-zinc-400 mt-0.5">
          ${totalSessions} трен. · ${totalSets} подх. · ${totalReps} повт.
        </div>
      </div>
    </div>

    <!-- Столбчатая диаграмма по всем 7 реальным дням недели (Пн–Вс) -->
    <div class="grid grid-cols-7 gap-1.5 pt-1 text-center">
      ${days.map(d => {
        const hasWorkouts = d.workouts.length > 0;
        const barHeightPct = hasWorkouts ? Math.max(28, Math.round((d.intensityScore / maxBar) * 100)) : 0;
        const latestHistId = hasWorkouts ? d.workouts[0].id : '';

        return `
          <button type="button" ${hasWorkouts ? `onclick="openHistoryById('${latestHistId}')"` : ''}
            class="flex flex-col items-center gap-1 group ${hasWorkouts ? 'cursor-pointer active:scale-95 transition' : 'cursor-default'}">
            <div class="w-full h-14 bg-zinc-950 rounded-xl p-1 flex items-end justify-center border ${
              d.isToday
                ? 'border-emerald-500/70'
                : d.isScheduled
                  ? 'border-dashed border-zinc-700'
                  : 'border-zinc-800/80'
            }">
              ${hasWorkouts
                ? `<div class="w-full rounded-lg bg-blue-500 group-hover:bg-blue-400 transition-all" style="height:${barHeightPct}%"></div>`
                : d.isScheduled
                  ? `<div class="w-1.5 h-1.5 rounded-full bg-zinc-600 mb-1"></div>`
                  : ''}
            </div>
            <span class="text-[10px] font-bold ${d.isToday ? 'text-emerald-400' : hasWorkouts ? 'text-blue-400' : 'text-zinc-500'}">${d.dayShort}</span>
            <span class="text-[9px] leading-none ${d.isToday ? 'text-emerald-400 font-bold' : 'text-zinc-600'}">${d.shortDate.slice(0, 5)}</span>
          </button>
        `;
      }).join('')}
    </div>

    <div class="text-[10px] text-zinc-500 text-center">
      Сегодня выделено зелёной рамкой · Нажми на столбец дня для просмотра сводки
    </div>
  `;
}

function renderProgressWeightBlock() {
  const todayIso = getTodayIsoDate();
  const hasTodayWeight = (state.weightLog || []).some(w => w.date === todayIso);

  const banner = document.getElementById('prog-weight-banner');
  if (banner) {
    banner.classList.toggle('hidden', hasTodayWeight);
    const inp = document.getElementById('prog-quick-weight-input');
    if (inp && !inp.value) inp.placeholder = String(state.profile?.weight || 80);
  }

  const card = document.getElementById('prog-weight-card');
  if (!card || typeof calcWeightAnalytics !== 'function') return;

  const analytics = calcWeightAnalytics();
  const targetW = Number(state.profile?.targetWeight) || analytics.latest.weight;
  const deltaSign = analytics.totalDelta > 0 ? '+' : '';
  const points = analytics.sorted.slice(-14);

  let chartHtml = '';
  if (points.length < 2) {
    chartHtml = `
      <div class="text-center py-3 text-[11px] text-zinc-400">
        Стартовый вес: <span class="text-white font-bold">${points[0].weight} кг</span> (${formatShortRuDate(points[0].date)}). Добавь следующий замер утром натощак для графика тренда.
      </div>
    `;
  } else {
    const W = 320, H = 96, padX = 16, padY = 16;
    const weights = points.map(p => p.weight);
    const minW = Math.min(...weights, targetW) - 0.8;
    const maxW = Math.max(...weights, targetW) + 0.8;
    const rangeW = Math.max(maxW - minW, 1);

    const coords = points.map((p, i) => ({
      x: Number((padX + (i / (points.length - 1)) * (W - padX * 2)).toFixed(1)),
      y: Number((padY + ((maxW - p.weight) / rangeW) * (H - padY * 2)).toFixed(1)),
      weight: p.weight
    }));
    const targetY = Number((padY + ((maxW - targetW) / rangeW) * (H - padY * 2)).toFixed(1));
    const poly = coords.map(c => `${c.x},${c.y}`).join(' ');

    chartHtml = `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-24 overflow-visible">
        <line x1="${padX}" y1="${targetY}" x2="${W - padX}" y2="${targetY}" stroke="#f59e0b" stroke-width="1" stroke-dasharray="4 4" opacity="0.6" />
        <polyline fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${poly}" />
        ${coords.map((c, idx) => `
          <circle cx="${c.x}" cy="${c.y}" r="${idx === coords.length - 1 ? 3.5 : 2.5}" fill="#10b981" stroke="#090a0d" stroke-width="1.2" />
          ${(idx === 0 || idx === coords.length - 1) ? `<text x="${c.x}" y="${c.y - 6}" text-anchor="middle" fill="#e4e4e7" font-size="9" font-weight="bold">${c.weight}</text>` : ''}
        `).join('')}
      </svg>
    `;
  }

  card.innerHTML = `
    <div class="flex items-center justify-between">
      <div>
        <div class="text-xs font-black uppercase tracking-wider text-white">Динамика веса</div>
        <div class="text-[10px] text-zinc-400">Средний 7 дн: ${analytics.avg7} кг · Цель: ${targetW} кг</div>
      </div>
      <button onclick="openWeightModal()" class="text-[11px] px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-bold">
        + Замер
      </button>
    </div>

    <div class="grid grid-cols-3 gap-2 text-center">
      <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
        <div class="text-[10px] text-zinc-500">Текущий</div>
        <div class="text-xs font-bold text-white">${analytics.latest.weight} кг</div>
      </div>
      <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
        <div class="text-[10px] text-zinc-500">Изменение</div>
        <div class="text-xs font-bold ${analytics.totalDelta === 0 ? 'text-zinc-300' : 'text-emerald-400'}">${deltaSign}${analytics.totalDelta} кг</div>
      </div>
      <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
        <div class="text-[10px] text-zinc-500">До цели</div>
        <div class="text-xs font-bold text-amber-400">${Math.abs(Number((analytics.avg7 - targetW).toFixed(1)))} кг</div>
      </div>
    </div>

    <div class="bg-zinc-950 border border-zinc-800/90 rounded-2xl p-2.5">${chartHtml}</div>
  `;
}

function renderProgressTab() {
  const plan = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const totalWeeks = plan?.weeks?.length || 1;
  const calendarWeekIdx = getCalendarWeekIndex(plan);

  if (progressWeekIndex === null || progressWeekIndex >= totalWeeks) {
    progressWeekIndex = calendarWeekIdx;
  }

  const weekStats = calculateWeekStatsByIndex(progressWeekIndex);
  const analytics = calculateMuscleAnalytics(progressWeekIndex);
  const activeZone = selectedMuscleZoneId
    ? analytics.zones.find(z => z.id === selectedMuscleZoneId) || null
    : null;

  const exPct = Math.min(100, Math.round((weekStats.totalExercises / Math.max(weekStats.targetWorkouts * 4, 1)) * 100));
  const workPct = Math.min(100, Math.round((weekStats.doneWorkouts / Math.max(weekStats.targetWorkouts, 1)) * 100));
  const repsPct = Math.min(100, Math.round((weekStats.totalReps / Math.max(weekStats.targetWorkouts * 120, 1)) * 100));
  const todayIso = getTodayIsoDate();

  renderProgressWeightBlock();

  // 1. Блок 1: Неделя выбранного плана
  const weekCard = document.getElementById('prog-week-card');
  if (weekCard) {
    const isCurrentCalWeek = progressWeekIndex === calendarWeekIdx;
    const canPrev = progressWeekIndex > 0;
    const canNext = progressWeekIndex < totalWeeks - 1;

    weekCard.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div>
          <span class="text-xs font-black uppercase tracking-wider text-white">${isCurrentCalWeek ? 'Эта неделя' : `Неделя ${progressWeekIndex + 1}`}</span>
          <span class="text-[10px] text-zinc-500 ml-1.5">${plan?.title || ''}</span>
        </div>
        ${totalWeeks > 1 ? `
          <div class="flex items-center gap-1.5">
            <button onclick="shiftProgressWeek(-1)" ${!canPrev ? 'disabled' : ''} class="w-7 h-7 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 text-xs disabled:opacity-30">←</button>
            <span class="text-[11px] font-bold text-zinc-300 min-w-[54px] text-center">Нед ${progressWeekIndex + 1}/${totalWeeks}</span>
            <button onclick="shiftProgressWeek(1)" ${!canNext ? 'disabled' : ''} class="w-7 h-7 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 text-xs disabled:opacity-30">→</button>
          </div>
        ` : `<span class="text-[11px] text-zinc-400">Разовая</span>`}
      </div>

      <div class="flex items-center gap-4">
        ${renderActivityRingsSvg(exPct, workPct, repsPct)}
        <div class="flex-1 space-y-2 text-xs">
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-2 text-zinc-300"><span class="w-2 h-2 rounded-full bg-rose-500"></span>Упражнения</span>
            <span class="font-bold text-white">${weekStats.totalExercises}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-2 text-zinc-300"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>Тренировки</span>
            <span class="font-bold text-white">${weekStats.doneWorkouts}/${weekStats.targetWorkouts}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-2 text-zinc-300"><span class="w-2 h-2 rounded-full bg-sky-400"></span>Повторы</span>
            <span class="font-bold text-white">${weekStats.totalReps}</span>
          </div>
        </div>
      </div>

      <div class="flex items-center justify-center gap-4 pt-1">
        ${weekStats.weekDays.map((d, dIdx) => {
          const isToday = d.scheduledDate === todayIso;
          return `
            <button type="button" ${d.completed ? `onclick="openWeekDayHistory(${progressWeekIndex}, ${dIdx})"` : ''}
              class="flex flex-col items-center gap-1 ${d.completed ? 'cursor-pointer active:scale-95 transition' : 'cursor-default'}">
              <div class="w-9 h-9 rounded-full flex items-center justify-center text-xs font-black transition ${
                d.completed
                  ? 'bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-950/40'
                  : d.skipped
                    ? 'bg-zinc-900 border border-zinc-700 text-zinc-500'
                    : isToday
                      ? 'border-2 border-emerald-400 text-emerald-400 bg-emerald-500/10'
                      : 'border border-dashed border-zinc-600 text-zinc-500'
              }">
                ${d.completed ? '✓' : d.skipped ? '–' : isToday ? '●' : ''}
              </div>
              <span class="text-[10px] uppercase font-semibold ${d.completed || isToday ? 'text-emerald-400' : 'text-zinc-400'}">${d.dayName}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  // 2. Блок 2: Реальный календарь (Пн–Вс, все планы, оценка недели)
  renderRealCalendarBlock();

  // 3. Комплексный ИИ-разбор недели
  const aiWeekCard = document.getElementById('prog-ai-weekly-card');
  if (aiWeekCard && weekStats.weekObj) {
    const rev = weekStats.weekObj.aiWeeklyReview;
    aiWeekCard.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="text-xs font-black uppercase tracking-wider text-white">🤖 ИИ-разбор · Неделя ${progressWeekIndex + 1}</div>
          <div class="text-[10px] text-zinc-400">Тренировки + питание + восстановление + вес</div>
        </div>
        ${rev ? `<button id="prog-ai-week-btn" onclick="generateWeeklyAISummary(${progressWeekIndex})" class="text-[10px] px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-emerald-400 font-bold">↻ Обновить</button>` : ''}
      </div>

      ${rev ? `
        <div class="space-y-2 text-[11px] leading-relaxed">
          <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-zinc-200">
            <span class="text-emerald-400 font-bold">Итог:</span> ${rev.summary}
          </div>
          ${rev.nutritionAdvice ? `
            <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-zinc-200">
              <span class="text-sky-400 font-bold">Питание:</span> ${rev.nutritionAdvice}
            </div>
          ` : ''}
          ${rev.nextWeekFocus ? `
            <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-zinc-200">
              <span class="text-amber-400 font-bold">Фокус дальше:</span> ${rev.nextWeekFocus}
            </div>
          ` : ''}
        </div>
      ` : `
        <button id="prog-ai-week-btn" onclick="generateWeeklyAISummary(${progressWeekIndex})"
          class="w-full py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-400 text-xs font-bold transition">
          ✨ Сделать ИИ-разбор недели (тренировки + питание)
        </button>
      `}
      <div id="prog-ai-week-status" class="text-[10px] text-rose-400 text-center"></div>
    `;
  }

  // 4. Карта мышц
  const recoveryCard = document.getElementById('prog-recovery-card');
  if (recoveryCard) {
    const isRec = muscleMapMode === 'recovery';
    const isMonth = muscleMapMode === 'month';
    const weekLabel = `Неделя ${progressWeekIndex + 1}`;

    let detailsBlockHtml = '';

    if (activeZone) {
      const activeSets = isMonth ? activeZone.monthSets : activeZone.weekSets;
      const activeExList = isMonth ? activeZone.monthExercises : activeZone.weekExercises;

      detailsBlockHtml = isRec
        ? `
          <div class="bg-zinc-950 border border-emerald-500/40 rounded-2xl p-3 space-y-2 animate-msg">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-[10px] text-zinc-500 uppercase tracking-wider">Выбрана группа</div>
                <div class="text-sm font-bold text-white mt-0.5">${activeZone.label}</div>
              </div>
              <div class="flex items-center gap-2.5">
                <div class="text-right">
                  <div class="text-lg font-black ${activeZone.readiness < 50 ? 'text-rose-400' : activeZone.readiness < 80 ? 'text-amber-400' : 'text-emerald-400'}">${activeZone.readiness}%</div>
                  <div class="text-[10px] text-zinc-500">готовность</div>
                </div>
                <button onclick="selectMuscleZone(null)" title="Снять выделение" class="w-7 h-7 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white text-xs flex items-center justify-center">✕</button>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2 pt-1 border-t border-zinc-800/80 text-[11px]">
              <div class="bg-[#13161c] rounded-xl p-2">
                <div class="text-[10px] text-zinc-500">Можно тренировать</div>
                <div class="font-bold ${activeZone.hoursToTrainable === 0 ? 'text-emerald-400' : 'text-amber-400'}">
                  ${activeZone.hoursToTrainable === 0 ? 'Уже сейчас' : `через ~${activeZone.hoursToTrainable} ч`}
                </div>
              </div>
              <div class="bg-[#13161c] rounded-xl p-2">
                <div class="text-[10px] text-zinc-500">Полное восст. (100%)</div>
                <div class="font-bold text-white">
                  ${activeZone.hoursToFull === 0 ? 'Восстановлено' : `через ~${activeZone.hoursToFull} ч`}
                </div>
              </div>
            </div>
          </div>
        `
        : `
          <div class="bg-zinc-950 border border-blue-500/40 rounded-2xl p-3 space-y-2 animate-msg">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-[10px] text-zinc-500 uppercase tracking-wider">${isMonth ? 'За 4 недели' : weekLabel}</div>
                <div class="text-sm font-bold text-white mt-0.5">${activeZone.label}</div>
              </div>
              <div class="flex items-center gap-2.5">
                <div class="text-right">
                  <div class="text-lg font-black text-blue-400">${activeSets}</div>
                  <div class="text-[10px] text-zinc-500">подходов</div>
                </div>
                <button onclick="selectMuscleZone(null)" title="Снять выделение" class="w-7 h-7 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white text-xs flex items-center justify-center">✕</button>
              </div>
            </div>
            ${activeExList.length === 0
              ? `<div class="text-[11px] text-zinc-500 pt-1 border-t border-zinc-800/80">За этот период на эту группу упражнений не было</div>`
              : `<div class="space-y-1 pt-1.5 border-t border-zinc-800/80">
                  ${activeExList.map(item => `
                    <div class="flex items-center justify-between text-xs">
                      <span class="text-zinc-300 truncate pr-2">
                        ${item.name}
                        ${item.isSecondary ? '<span class="text-[10px] text-zinc-500 ml-1">(косвенно)</span>' : ''}
                      </span>
                      <span class="text-blue-400 font-bold shrink-0">${item.sets} подх.</span>
                    </div>
                  `).join('')}
                </div>`}
          </div>
        `;
    } else {
      if (isRec) {
        detailsBlockHtml = `
          <div class="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-white">Общий статус мышц</span>
              <span class="text-[10px] text-zinc-500">Нажми на мышцу для деталей</span>
            </div>
            ${analytics.recovering.length === 0
              ? `<div class="text-[11px] text-emerald-400">Все 13 групп мышц полностью готовы к нагрузке.</div>`
              : `<div class="space-y-1.5 pt-1 border-t border-zinc-800/80">
                  ${analytics.recovering.slice(0, 5).map(z => `
                    <div onclick="selectMuscleZone('${z.id}')" class="flex items-center justify-between text-xs cursor-pointer">
                      <span class="text-zinc-300">${z.label}</span>
                      <span class="font-bold ${z.readiness < 50 ? 'text-rose-400' : 'text-amber-400'}">${z.readiness}% · ~${z.hoursToFull}ч</span>
                    </div>
                  `).join('')}
                </div>`}
          </div>
        `;
      } else {
        const workedSorted = [...analytics.zones]
          .map(z => ({ id: z.id, label: z.label, sets: isMonth ? z.monthSets : z.weekSets }))
          .filter(z => z.sets > 0)
          .sort((a, b) => b.sets - a.sets);
        const totalPeriodSets = Number(workedSorted.reduce((s, z) => s + z.sets, 0).toFixed(1));

        detailsBlockHtml = `
          <div class="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-white">${isMonth ? 'Нагрузка по мышцам (4 нед.)' : `Нагрузка по мышцам (${weekLabel})`}</span>
              <span class="text-xs font-black text-blue-400">${totalPeriodSets} подх.</span>
            </div>
            ${workedSorted.length === 0
              ? `<div class="text-[11px] text-zinc-500">За этот период пока нет данных. Нажми на любую мышцу на силуэте для деталей.</div>`
              : `<div class="space-y-1.5 pt-1 border-t border-zinc-800/80">
                  ${workedSorted.slice(0, 5).map(z => `
                    <div onclick="selectMuscleZone('${z.id}')" class="flex items-center justify-between text-xs cursor-pointer">
                      <span class="text-zinc-300">${z.label}</span>
                      <span class="text-blue-400 font-bold">${z.sets} подх.</span>
                    </div>
                  `).join('')}
                </div>`}
          </div>
        `;
      }
    }

    recoveryCard.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-black uppercase tracking-wider text-white">Карта мышц</span>
        <div class="flex rounded-xl bg-zinc-950 border border-zinc-800 p-0.5 text-[10px] font-bold">
          <button onclick="setMuscleMapScope('all')" class="px-2 py-1 rounded-lg transition ${muscleMapScope === 'all' ? 'bg-zinc-800 text-white' : 'text-zinc-500'}">Все планы</button>
          <button onclick="setMuscleMapScope('plan')" class="px-2 py-1 rounded-lg transition ${muscleMapScope === 'plan' ? 'bg-zinc-800 text-white' : 'text-zinc-500'}">Этот план</button>
        </div>
      </div>

      <div class="grid grid-cols-3 rounded-xl bg-zinc-950 border border-zinc-800 p-0.5 text-[11px] font-bold text-center">
        <button onclick="setMuscleMapMode('week')" class="py-1.5 rounded-lg transition ${muscleMapMode === 'week' ? 'bg-blue-500 text-white' : 'text-zinc-400'}">Неделя</button>
        <button onclick="setMuscleMapMode('month')" class="py-1.5 rounded-lg transition ${muscleMapMode === 'month' ? 'bg-blue-500 text-white' : 'text-zinc-400'}">4 недели</button>
        <button onclick="setMuscleMapMode('recovery')" class="py-1.5 rounded-lg transition ${isRec ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'}">Восстановление</button>
      </div>

      <div class="bg-zinc-950/90 border border-zinc-800/90 rounded-2xl p-3 space-y-2.5">
        ${renderDualAnatomicalSvg(analytics.zones, muscleMapMode, true)}

        <div class="flex items-center justify-center gap-2 text-[10px] text-zinc-500 pt-1">
          ${!isRec ? `
            <span>Низкая</span>
            <div class="w-24 h-1.5 rounded-full bg-gradient-to-r from-[#1e3a8a] via-[#3b82f6] to-[#93c5fd]"></div>
            <span>Высокая</span>
          ` : `
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-500"></span>Усталость</span>
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-amber-400"></span>Средне</span>
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>Готово</span>
          `}
        </div>
      </div>

      ${detailsBlockHtml}

      <div class="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-xs font-bold text-white">${analytics.overallPct}% общей готовности</div>
            <div class="text-[11px] text-zinc-400">
              ${analytics.maxHoursToTrainable === 0
                ? 'Тело готово к следующей тренировке'
                : `Идти в зал лучше через ~${analytics.maxHoursToTrainable} ч`}
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-[10px] text-zinc-500">До 100%</div>
            <div class="text-xs font-bold text-emerald-400">
              ${analytics.maxHoursToFull === 0 ? 'Готово' : `~${analytics.maxHoursToFull} ч`}
            </div>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2 text-[10px]">
          <div class="space-y-1">
            <div class="flex justify-between"><span class="text-zinc-400">Верх</span><span class="font-bold text-white">${analytics.upperPct}%</span></div>
            <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${analytics.upperPct}%"></div></div>
          </div>
          <div class="space-y-1">
            <div class="flex justify-between"><span class="text-zinc-400">Кор</span><span class="font-bold text-white">${analytics.corePct}%</span></div>
            <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden"><div class="h-full bg-amber-400" style="width:${analytics.corePct}%"></div></div>
          </div>
          <div class="space-y-1">
            <div class="flex justify-between"><span class="text-zinc-400">Низ</span><span class="font-bold text-white">${analytics.lowerPct}%</span></div>
            <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden"><div class="h-full bg-sky-400" style="width:${analytics.lowerPct}%"></div></div>
          </div>
        </div>
      </div>
    `;
  }

  // 5. Лучшие рабочие веса
  const recordsCard = document.getElementById('prog-records-card');
  if (recordsCard) {
    const activePlanForRecords = typeof getActivePlan === 'function' ? getActivePlan() : null;
    const recordsHistory = (state.workoutHistory || []).filter(h => {
      if (muscleMapScope !== 'plan' || !activePlanForRecords) return true;
      if (h.sessionKey && h.sessionKey.startsWith(activePlanForRecords.id + '_')) return true;
      return h.planTitle === activePlanForRecords.title;
    });

    const bestByEx = {};
    recordsHistory.forEach(h => {
      (h.exercises || []).forEach(ex => {
        if (ex.type === 'cardio' || ex.type === 'plank') return;
        const maxW = Math.max(Number(ex.weight) || 0, ...((ex.setsDetail || []).map(sd => Number(sd.weight) || 0)));
        if (maxW > 0 && (!bestByEx[ex.name] || maxW > bestByEx[ex.name].weight)) {
          bestByEx[ex.name] = { name: ex.name, weight: maxW };
        }
      });
    });
    const topRecords = Object.values(bestByEx).sort((a, b) => b.weight - a.weight).slice(0, 5);
    const scopeHint = muscleMapScope === 'plan' ? 'текущий план' : 'за всё время';

    recordsCard.innerHTML = topRecords.length === 0
      ? `<div class="text-xs font-bold text-white mb-1">🏆 Лучшие рабочие веса <span class="text-[10px] font-normal text-zinc-500">(${scopeHint})</span></div><div class="text-[11px] text-zinc-500">Заверши тренировку с весами — здесь появятся лучшие показатели.</div>`
      : `<div class="text-xs font-bold text-white mb-2">🏆 Лучшие рабочие веса <span class="text-[10px] font-normal text-zinc-500">(${scopeHint})</span></div>
         <div class="space-y-1.5">
           ${topRecords.map(r => `
             <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800/80 text-xs">
               <span class="text-zinc-200 font-semibold truncate pr-2">${r.name}</span>
               <span class="text-emerald-400 font-black shrink-0">${r.weight} кг</span>
             </div>
           `).join('')}
         </div>`;
  }
}