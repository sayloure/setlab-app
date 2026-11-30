const EQUIPMENT_OPTIONS = [
  'Блочные рамы и кроссоверы',
  'Рычажные тренажеры (Technogym / Matrix)',
  'Гантели и скамьи',
  'Штанги и силовые стойки',
  'Гравитрон и брусья'
];

const DEFAULT_EXERCISES = [
  {
    id: 'ex1',
    name: 'Жим в грудном тренажере сидя',
    muscle: 'Грудь',
    lastResult: '55 кг × 10',
    sets: [
      { weight: 55, reps: 10, done: false },
      { weight: 55, reps: 10, done: false },
      { weight: 55, reps: 9, done: false }
    ]
  },
  {
    id: 'ex2',
    name: 'Тяга верхнего блока широким хватом',
    muscle: 'Спина',
    lastResult: '50 кг × 12',
    sets: [
      { weight: 50, reps: 12, done: false },
      { weight: 50, reps: 11, done: false },
      { weight: 50, reps: 10, done: false }
    ]
  },
  {
    id: 'ex3',
    name: 'Махи гантелями в стороны стоя',
    muscle: 'Плечи (средняя дельта)',
    lastResult: '10 кг × 15',
    sets: [
      { weight: 10, reps: 15, done: false },
      { weight: 10, reps: 14, done: false },
      { weight: 10, reps: 12, done: false }
    ]
  },
  {
    id: 'ex4',
    name: 'Разгибание рук на верхнем блоке (канат)',
    muscle: 'Трицепс',
    lastResult: '25 кг × 12',
    sets: [
      { weight: 25, reps: 12, done: false },
      { weight: 25, reps: 12, done: false },
      { weight: 25, reps: 10, done: false }
    ]
  }
];

const state = {
  exercises: JSON.parse(localStorage.getItem('setlab_exercises')) || DEFAULT_EXERCISES,
  defaultRest: Number(localStorage.getItem('setlab_rest')) || 90,
  goal: localStorage.getItem('setlab_goal') || 'hypertrophy',
  equipment: JSON.parse(localStorage.getItem('setlab_eq')) || EQUIPMENT_OPTIONS
};

function saveState() {
  localStorage.setItem('setlab_exercises', JSON.stringify(state.exercises));
  localStorage.setItem('setlab_rest', state.defaultRest);
  localStorage.setItem('setlab_goal', state.goal);
  localStorage.setItem('setlab_eq', JSON.stringify(state.equipment));
}
