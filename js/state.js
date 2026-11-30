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
  mode: 'plan', // 'today' | 'plan' | 'custom'
  experience: 'intermediate', // 'beginner' | 'intermediate' | 'advanced'
  fitnessLevel: 'fairly_fit', // 'out_of_shape' | 'somewhat_active' | 'fairly_fit' | 'very_fit'
  goals: ['build_muscle'], // до 3 целей, первая — главная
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
  splitStyle: 'auto', // 'auto' | 'ppl' | 'upper_lower' | 'full_body' | 'custom'
  cardio: 'ai_picks', // 'ai_picks' | 'finisher' | 'own_days' | 'none'
  warmups: 'auto', // 'auto' | 'skip'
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
          exercises: [
            {
              id: `w${w}_d1_1`,
              name: 'Жим в грудном тренажере сидя',
              muscle: 'Грудь',
              lastResult: `Нед ${w} · План: ${55 + (w - 1) * 2.5} кг × 10`,
              sets: Array.from({ length: 3 }, () => ({ weight: 55 + (w - 1) * 2.5, reps: 10, done: false }))
            },
            {
              id: `w${w}_d1_2`,
              name: 'Тяга верхнего блока широким хватом',
              muscle: 'Спина',
              lastResult: `Нед ${w} · План: ${50 + (w - 1) * 2.5} кг × 12`,
              sets: Array.from({ length: 3 }, () => ({ weight: 50 + (w - 1) * 2.5, reps: 12, done: false }))
            },
            {
              id: `w${w}_d1_3`,
              name: 'Махи гантелями в стороны стоя',
              muscle: 'Плечи',
              lastResult: `Нед ${w} · План: 10 кг × ${13 + w}`,
              sets: Array.from({ length: 3 }, () => ({ weight: 10, reps: 13 + w, done: false }))
            }
          ]
        },
        {
          dayName: 'Ср',
          focus: 'Низ тела (Ноги)',
          exercises: [
            {
              id: `w${w}_d2_1`,
              name: 'Жим ногами в тренажере',
              muscle: 'Квадрицепс',
              lastResult: `Нед ${w} · План: ${100 + (w - 1) * 5} кг × 12`,
              sets: Array.from({ length: 3 }, () => ({ weight: 100 + (w - 1) * 5, reps: 12, done: false }))
            },
            {
              id: `w${w}_d2_2`,
              name: 'Сгибание ног лежа в тренажере',
              muscle: 'Бицепс бедра',
              lastResult: `Нед ${w} · План: ${35 + (w - 1) * 2.5} кг × 12`,
              sets: Array.from({ length: 3 }, () => ({ weight: 35 + (w - 1) * 2.5, reps: 12, done: false }))
            }
          ]
        },
        {
          dayName: 'Пт',
          focus: 'Фулбади и руки',
          exercises: [
            {
              id: `w${w}_d3_1`,
              name: 'Тяга нижнего блока к поясу',
              muscle: 'Спина',
              lastResult: `Нед ${w} · План: ${45 + (w - 1) * 2.5} кг × 12`,
              sets: Array.from({ length: 3 }, () => ({ weight: 45 + (w - 1) * 2.5, reps: 12, done: false }))
            },
            {
              id: `w${w}_d3_2`,
              name: 'Разгибание рук на верхнем блоке (канат)',
              muscle: 'Трицепс',
              lastResult: `Нед ${w} · План: 25 кг × 12`,
              sets: Array.from({ length: 3 }, () => ({ weight: 25, reps: 12, done: false }))
            }
          ]
        }
      ]
    }))
  };
}

const initialPlans = JSON.parse(localStorage.getItem('setlab_plans'));
const starterPlan = createStarterPlan();

const state = {
  onboarded: localStorage.getItem('setlab_onboarded') === 'true',
  profile: { ...DEFAULT_PROFILE, ...(JSON.parse(localStorage.getItem('setlab_profile')) || {}) },
  plans: Array.isArray(initialPlans) && initialPlans.length > 0 ? initialPlans : [starterPlan],
  activePlanId: localStorage.getItem('setlab_active_plan_id') || starterPlan.id,
  activeWeek: Number(localStorage.getItem('setlab_active_week')) || 0,
  activeDay: Number(localStorage.getItem('setlab_active_day')) || 0,
  defaultRest: Number(localStorage.getItem('setlab_rest')) || 90,
  dailyGenerations: JSON.parse(localStorage.getItem('setlab_daily_gen')) || { date: '', count: 0 }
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
}

function getActivePlan() {
  return state.plans.find(p => p.id === state.activePlanId) || state.plans[0];
}

function getCurrentExercises() {
  const plan = getActivePlan();
  const week = plan?.weeks?.[state.activeWeek] || plan?.weeks?.[0];
  const day = week?.days?.[state.activeDay] || week?.days?.[0];
  return day?.exercises || [];
}