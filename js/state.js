const EQUIPMENT_PRESETS = {
  full_gym: {
    label: 'Полный зал',
    items: [
      'Свой вес', 'Резинки / эспандеры', 'Гантели', 'Штанга и блины',
      'Скамья', 'Силовая рама', 'Турник и брусья', 'Гири',
      'Блочные рамы и кроссовер', 'Рычажные тренажеры', 'Тренажеры для ног', 'Кардио-тренажеры'
    ]
  },
  home_dumbbells: {
    label: 'Домашние гантели',
    items: ['Свой вес', 'Резинки / эспандеры', 'Гантели', 'Скамья']
  },
  bodyweight: {
    label: 'Только свой вес',
    items: ['Свой вес', 'Турник и брусья']
  }
};

const ALL_EQUIPMENT_ITEMS = EQUIPMENT_PRESETS.full_gym.items;
const WEEK_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const DEFAULT_PROFILE = {
  mode: 'plan',
  experience: 'intermediate',
  fitnessLevel: 'fairly_fit',
  goals: ['build_muscle'],
  sleep: '7-8h',
  activity: '6k',
  stress: 'some',
  gender: 'male',
  age: 26,
  height: 180,
  weight: 80,
  targetWeight: 82,
  injuries: '',
  frequency: 3,
  flexibleDays: false,
  days: ['Пн', 'Ср', 'Пт'],
  duration: '45-60',
  equipment: [...ALL_EQUIPMENT_ITEMS],
  splitStyle: 'auto',
  cardio: 'ai_picks',
  warmups: 'auto',
  excludedExercises: '',
  extraNote: ''
};

function createStarterPlan() {
  return {
    id: 'plan_default_1',
    title: 'Базовый сплит · Full Body',
    type: 'plan',
    createdAt: new Date().toLocaleDateString('ru-RU'),
    weeksCount: 4,
    weeks: [1, 2, 3, 4].map(w => ({
      weekNumber: w,
      days: [
        {
          dayName: 'Пн',
          focus: 'Верх тела (База)',
          completed: false,
          skipped: false,
          skipReason: '',
          exercises: [
            {
              id: `w${w}_d1_1`,
              name: 'Жим в грудном тренажере сидя',
              enName: 'Leverage Chest Press',
              type: 'weighted',
              muscle: 'Грудь',
              lastResult: `Нед ${w} · План: ${55 + (w - 1) * 2.5} кг × 10`,
              sets: Array.from({ length: 3 }, () => ({ weight: 55 + (w - 1) * 2.5, reps: 10, done: false, rpe: 'good' }))
            },
            {
              id: `w${w}_d1_2`,
              name: 'Тяга верхнего блока широким хватом',
              enName: 'Wide-Grip Lat Pulldown',
              type: 'weighted',
              muscle: 'Спина',
              lastResult: `Нед ${w} · План: ${50 + (w - 1) * 2.5} кг × 12`,
              sets: Array.from({ length: 3 }, () => ({ weight: 50 + (w - 1) * 2.5, reps: 12, done: false, rpe: 'good' }))
            },
            {
              id: `w${w}_d1_3`,
              name: 'Махи гантелями в стороны стоя',
              enName: 'Side Lateral Raise',
              type: 'weighted',
              muscle: 'Плечи',
              lastResult: `Нед ${w} · План: 10 кг × ${13 + w}`,
              sets: Array.from({ length: 3 }, () => ({ weight: 10, reps: 13 + w, done: false, rpe: 'good' }))
            }
          ]
        },
        {
          dayName: 'Ср',
          focus: 'Низ тела (Ноги)',
          completed: false,
          skipped: false,
          skipReason: '',
          exercises: [
            {
              id: `w${w}_d2_1`,
              name: 'Жим ногами в тренажере',
              enName: 'Leg Press',
              type: 'weighted',
              muscle: 'Квадрицепс',
              lastResult: `Нед ${w} · План: ${100 + (w - 1) * 5} кг × 12`,
              sets: Array.from({ length: 3 }, () => ({ weight: 100 + (w - 1) * 5, reps: 12, done: false, rpe: 'good' }))
            },
            {
              id: `w${w}_d2_2`,
              name: 'Сгибание ног лежа в тренажере',
              enName: 'Lying Leg Curls',
              type: 'weighted',
              muscle: 'Бицепс бедра',
              lastResult: `Нед ${w} · План: ${35 + (w - 1) * 2.5} кг × 12`,
              sets: Array.from({ length: 3 }, () => ({ weight: 35 + (w - 1) * 2.5, reps: 12, done: false, rpe: 'good' }))
            }
          ]
        },
        {
          dayName: 'Пт',
          focus: 'Фулбади и руки',
          completed: false,
          skipped: false,
          skipReason: '',
          exercises: [
            {
              id: `w${w}_d3_1`,
              name: 'Тяга нижнего блока к поясу',
              enName: 'Seated Cable Rows',
              type: 'weighted',
              muscle: 'Спина',
              lastResult: `Нед ${w} · План: ${45 + (w - 1) * 2.5} кг × 12`,
              sets: Array.from({ length: 3 }, () => ({ weight: 45 + (w - 1) * 2.5, reps: 12, done: false, rpe: 'good' }))
            },
            {
              id: `w${w}_d3_2`,
              name: 'Разгибание рук на верхнем блоке (канат)',
              enName: 'Triceps Pushdown - Rope Attachment',
              type: 'weighted',
              muscle: 'Трицепс',
              lastResult: `Нед ${w} · План: 25 кг × 12`,
              sets: Array.from({ length: 3 }, () => ({ weight: 25, reps: 12, done: false, rpe: 'good' }))
            }
          ]
        }
      ]
    }))
  };
}

const initialPlans = JSON.parse(localStorage.getItem('setlab_plans'));
const starterPlan = createStarterPlan();
const savedProfile = { ...DEFAULT_PROFILE, ...(JSON.parse(localStorage.getItem('setlab_profile')) || {}) };
const savedWeightLog = JSON.parse(localStorage.getItem('setlab_weight_log'));
const savedCoachChats = JSON.parse(localStorage.getItem('setlab_coach_chats_by_plan'));
const savedNutritionLog = JSON.parse(localStorage.getItem('setlab_nutrition_log'));
const savedWaterLog = JSON.parse(localStorage.getItem('setlab_water_log'));
const savedCustomMacros = JSON.parse(localStorage.getItem('setlab_custom_macros'));
const savedMealPlan = JSON.parse(localStorage.getItem('setlab_meal_plan'));

const state = {
  onboarded: localStorage.getItem('setlab_onboarded') === 'true',
  profile: savedProfile,
  plans: Array.isArray(initialPlans) ? initialPlans : [starterPlan],
  activePlanId: localStorage.getItem('setlab_active_plan_id') || starterPlan.id,
  activeWeek: Number(localStorage.getItem('setlab_active_week')) || 0,
  activeDay: Number(localStorage.getItem('setlab_active_day')) || 0,
  defaultRest: Number(localStorage.getItem('setlab_rest')) || 90,
  dailyGenerations: JSON.parse(localStorage.getItem('setlab_daily_gen')) || { date: '', count: 0 },
  workoutHistory: JSON.parse(localStorage.getItem('setlab_history')) || [],
  coachChatsByPlan: (savedCoachChats && typeof savedCoachChats === 'object') ? savedCoachChats : {},
  weightLog: Array.isArray(savedWeightLog) ? savedWeightLog : [],
  nutritionLog: (savedNutritionLog && typeof savedNutritionLog === 'object') ? savedNutritionLog : {},
  waterLog: (savedWaterLog && typeof savedWaterLog === 'object') ? savedWaterLog : {},
  customMacros: savedCustomMacros || null,
  mealPlan: savedMealPlan || null
};

function saveState() {
  localStorage.setItem('setlab_onboarded', String(state.onboarded));
  localStorage.setItem('setlab_profile', JSON.stringify(state.profile));
  localStorage.setItem('setlab_plans', JSON.stringify(state.plans));
  localStorage.setItem('setlab_active_plan_id', String(state.activePlanId));
  localStorage.setItem('setlab_active_week', String(state.activeWeek));
  localStorage.setItem('setlab_active_day', String(state.activeDay));
  localStorage.setItem('setlab_rest', String(state.defaultRest));
  localStorage.setItem('setlab_daily_gen', JSON.stringify(state.dailyGenerations));
  localStorage.setItem('setlab_history', JSON.stringify(state.workoutHistory));
  localStorage.setItem('setlab_coach_chats_by_plan', JSON.stringify(state.coachChatsByPlan));
  localStorage.setItem('setlab_weight_log', JSON.stringify(state.weightLog));
  localStorage.setItem('setlab_nutrition_log', JSON.stringify(state.nutritionLog));
  localStorage.setItem('setlab_water_log', JSON.stringify(state.waterLog));
  localStorage.setItem('setlab_custom_macros', JSON.stringify(state.customMacros));
  localStorage.setItem('setlab_meal_plan', JSON.stringify(state.mealPlan));
}

function getActivePlan() {
  return state.plans.find(p => p.id === state.activePlanId) || state.plans[0] || null;
}

function getCurrentExercises() {
  const plan = getActivePlan();
  const week = plan?.weeks?.[state.activeWeek] || plan?.weeks?.[0];
  const day = week?.days?.[state.activeDay] || week?.days?.[0];
  return day?.exercises || [];
}

function getActivePlanChat() {
  const plan = getActivePlan();
  const key = plan?.id || 'default';
  if (!Array.isArray(state.coachChatsByPlan[key])) {
    state.coachChatsByPlan[key] = [];
  }
  return state.coachChatsByPlan[key];
}