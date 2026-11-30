const EQUIPMENT_OPTIONS = [
  'Блочные рамы и кроссоверы',
  'Рычажные тренажеры (Technogym / Matrix)',
  'Гантели и скамьи',
  'Штанги и силовые стойки',
  'Гравитрон и брусья'
];

const WEEK_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const DEFAULT_PROFILE = {
  gender: 'male',
  age: 26,
  height: 180,
  weight: 80,
  experience: 'intermediate',
  goal: 'hypertrophy',
  focus: '',
  injuries: '',
  frequency: 3,
  autoDays: true,
  days: ['Пн', 'Ср', 'Пт'],
  equipment: [...EQUIPMENT_OPTIONS]
};

const DEFAULT_PLAN = {
  title: 'Базовый сплит (3 дня)',
  weeksCount: 4,
  weeks: [1, 2, 3, 4].map(w => ({
    weekNumber: w,
    days: [
      {
        dayName: 'Пн',
        focus: 'Верх тела (Жим/Тяга)',
        exercises: [
          {
            id: `w${w}_d1_1`,
            name: 'Жим в грудном тренажере сидя',
            muscle: 'Грудь',
            lastResult: `Неделя ${w}: 55 кг × 10`,
            sets: Array.from({ length: 3 }, () => ({ weight: 55 + (w - 1) * 2.5, reps: 10, done: false }))
          },
          {
            id: `w${w}_d1_2`,
            name: 'Тяга верхнего блока широким хватом',
            muscle: 'Спина',
            lastResult: `Неделя ${w}: 50 кг × 12`,
            sets: Array.from({ length: 3 }, () => ({ weight: 50 + (w - 1) * 2.5, reps: 12, done: false }))
          },
          {
            id: `w${w}_d1_3`,
            name: 'Махи гантелями в стороны стоя',
            muscle: 'Плечи',
            lastResult: `Неделя ${w}: 10 кг × 15`,
            sets: Array.from({ length: 3 }, () => ({ weight: 10, reps: 14 + w, done: false }))
          }
        ]
      },
      {
        dayName: 'Ср',
        focus: 'Низ тела (Ноги/Кор)',
        exercises: [
          {
            id: `w${w}_d2_1`,
            name: 'Жим ногами в тренажере',
            muscle: 'Ноги (квадрицепс)',
            lastResult: `Неделя ${w}: 100 кг × 12`,
            sets: Array.from({ length: 3 }, () => ({ weight: 100 + (w - 1) * 5, reps: 12, done: false }))
          },
          {
            id: `w${w}_d2_2`,
            name: 'Сгибание ног лежа в тренажере',
            muscle: 'Бицепс бедра',
            lastResult: `Неделя ${w}: 35 кг × 12`,
            sets: Array.from({ length: 3 }, () => ({ weight: 35 + (w - 1) * 2.5, reps: 12, done: false }))
          },
          {
            id: `w${w}_d2_3`,
            name: 'Скручивания в тренажере на пресс',
            muscle: 'Пресс',
            lastResult: `Неделя ${w}: 30 кг × 15`,
            sets: Array.from({ length: 3 }, () => ({ weight: 30, reps: 15, done: false }))
          }
        ]
      },
      {
        dayName: 'Пт',
        focus: 'Фулбади и руки',
        exercises: [
          {
            id: `w${w}_d3_1`,
            name: 'Тяга нижнего блока к поясу сидя',
            muscle: 'Спина',
            lastResult: `Неделя ${w}: 45 кг × 12`,
            sets: Array.from({ length: 3 }, () => ({ weight: 45 + (w - 1) * 2.5, reps: 12, done: false }))
          },
          {
            id: `w${w}_d3_2`,
            name: 'Жим гантелей на наклонной скамье',
            muscle: 'Верх груди',
            lastResult: `Неделя ${w}: 18 кг × 10`,
            sets: Array.from({ length: 3 }, () => ({ weight: 18, reps: 10, done: false }))
          },
          {
            id: `w${w}_d3_3`,
            name: 'Разгибание рук на верхнем блоке (канат)',
            muscle: 'Трицепс',
            lastResult: `Неделя ${w}: 25 кг × 12`,
            sets: Array.from({ length: 3 }, () => ({ weight: 25, reps: 12, done: false }))
          }
        ]
      }
    ]
  }))
};

const state = {
  onboarded: localStorage.getItem('setlab_onboarded') === 'true',
  profile: JSON.parse(localStorage.getItem('setlab_profile')) || { ...DEFAULT_PROFILE },
  plan: JSON.parse(localStorage.getItem('setlab_plan')) || DEFAULT_PLAN,
  activeWeek: Number(localStorage.getItem('setlab_active_week')) || 0,
  activeDay: Number(localStorage.getItem('setlab_active_day')) || 0,
  defaultRest: Number(localStorage.getItem('setlab_rest')) || 90
};

function saveState() {
  localStorage.setItem('setlab_onboarded', String(state.onboarded));
  localStorage.setItem('setlab_profile', JSON.stringify(state.profile));
  localStorage.setItem('setlab_plan', JSON.stringify(state.plan));
  localStorage.setItem('setlab_active_week', String(state.activeWeek));
  localStorage.setItem('setlab_active_day', String(state.activeDay));
  localStorage.setItem('setlab_rest', String(state.defaultRest));
}

function getCurrentExercises() {
  const week = state.plan?.weeks?.[state.activeWeek];
  const day = week?.days?.[state.activeDay];
  return day?.exercises || [];
}