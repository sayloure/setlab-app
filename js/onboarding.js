// Интерактивный чат-онбординг и конструктор планов SETLAB с полноценным откатом шагов

const GOAL_ITEMS = [
  { id: 'lose_fat', label: 'Похудеть', icon: '📉' },
  { id: 'build_muscle', label: 'Набрать мышцы', icon: '💪' },
  { id: 'get_stronger', label: 'Стать сильнее', icon: '🏋️' },
  { id: 'stamina', label: 'Выносливость', icon: '⚡' },
  { id: 'health', label: 'Здоровье и тонус', icon: '❤️' },
  { id: 'mobility', label: 'Подвижность', icon: '🧘' }
];

const EXP_ITEMS = [
  { id: 'beginner', title: 'Новичок', sub: 'Только начинаю или был большой перерыв' },
  { id: 'intermediate', title: 'Средний уровень', sub: 'Знаю базовую технику, тренируюсь регулярно' },
  { id: 'advanced', title: 'Опытный', sub: 'Уверенный стаж в зале, работаю на прогрессию' }
];

const FIT_ITEMS = [
  { id: 'out_of_shape', title: 'Не в форме', sub: 'Нужен плавный старт' },
  { id: 'somewhat_active', title: 'Умеренно активен', sub: 'Выдержу среднюю нагрузку' },
  { id: 'fairly_fit', title: 'В хорошей форме', sub: 'Тренируюсь стабильно' },
  { id: 'very_fit', title: 'Отличная форма', sub: 'Готов к высокой интенсивности' }
];

const SPLIT_ITEMS = [
  { id: 'auto', title: 'Пусть решит ИИ', badge: 'Рекомендуем', sub: 'Подберу оптимальный сплит под твои дни и цели' },
  { id: 'ppl', title: 'Push / Pull / Legs', badge: 'Классика', sub: 'Жимовые мышцы · Тяговые мышцы · Ноги' },
  { id: 'upper_lower', title: 'Верх / Низ (Upper/Lower)', badge: 'Баланс', sub: 'Чередование верха тела и ног' },
  { id: 'full_body', title: 'Всё тело (Full Body)', badge: '3 дня', sub: 'Проработка всех основных групп за тренировку' },
  { id: 'custom', title: 'Свой сплит', badge: 'Свободный', sub: 'Укажешь пожелания по дням в заметке' }
];

const CARDIO_LABELS = {
  ai_picks: 'подберёт ИИ',
  finisher: 'в конце силовой',
  own_days: 'отдельный день',
  none: 'без кардио'
};

const WARMUP_LABELS = {
  auto: 'добавить',
  skip: 'пропустить'
};

// История хранит объекты вида { step: 'schedule', feedCount: 14 }
let obHistory = [];
let obCurrentStep = 'mode';
let obDraft = JSON.parse(JSON.stringify(state.profile));
let todayFocusInput = 'Всё тело, 45 минут';
let generatedPreviewPlan = null;
let previewDayIdx = 0;
let previewSwappingKey = null;

const STEP_FLOW_PLAN = [
  'mode', 'experience', 'fitness', 'goals', 'body', 'lifestyle',
  'injuries', 'schedule', 'duration', 'equipment', 'split', 'finishing', 'notes', 'blueprint'
];

const STEP_FLOW_TODAY = [
  'mode', 'today_focus', 'duration', 'equipment', 'blueprint'
];

function openOnboarding(canCancel = false, startStep = 'mode') {
  obDraft = JSON.parse(JSON.stringify(state.profile));
  obHistory = [];
  obCurrentStep = startStep;
  generatedPreviewPlan = null;
  previewDayIdx = 0;
  previewSwappingKey = null;

  document.getElementById('onboarding-screen').classList.remove('hidden');
  document.getElementById('main-app').classList.add('hidden');
  document.getElementById('main-header').classList.add('hidden');
  document.getElementById('bottom-nav').classList.add('hidden');
  document.getElementById('ob-close-btn').classList.toggle('hidden', !canCancel);

  const feed = document.getElementById('ob-chat-feed');
  feed.innerHTML = '';

  if (startStep === 'blueprint') {
    addCoachMsg('Вот твой текущий профиль. Нажми на любой блок, чтобы изменить, или сгенерируй новый план.');
    renderObStep('blueprint', false);
  } else {
    addCoachMsg('Привет! Я твой ИИ-тренер SETLAB. С чего начнём?');
    renderObStep('mode', false);
  }
}

function closeOnboarding() {
  document.getElementById('onboarding-screen').classList.add('hidden');
  document.getElementById('main-app').classList.remove('hidden');
  document.getElementById('main-header').classList.remove('hidden');
  document.getElementById('bottom-nav').classList.remove('hidden');
}

function addCoachMsg(text) {
  const feed = document.getElementById('ob-chat-feed');
  const div = document.createElement('div');
  div.className = 'flex items-start gap-2.5 animate-msg';
  div.innerHTML = `
    <div class="w-7 h-7 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-300 flex items-center justify-center font-black text-zinc-950 text-[10px] shrink-0 mt-0.5">AI</div>
    <div class="bg-[#161a22] border border-zinc-800/80 text-zinc-100 text-xs leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-tl-sm max-w-[85%]">
      ${text}
    </div>
  `;
  feed.appendChild(div);
  feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
}

function addUserMsg(text) {
  const feed = document.getElementById('ob-chat-feed');
  const div = document.createElement('div');
  div.className = 'flex justify-end animate-msg';
  div.innerHTML = `
    <div class="bg-emerald-500 text-zinc-950 font-semibold text-xs leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-tr-sm max-w-[82%] shadow-md shadow-emerald-950/30">
      ${text}
    </div>
  `;
  feed.appendChild(div);
  feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
}

function updateObProgress() {
  const flow = obDraft.mode === 'today' ? STEP_FLOW_TODAY : STEP_FLOW_PLAN;
  const idx = obCurrentStep === 'result_preview' ? flow.length - 1 : Math.max(flow.indexOf(obCurrentStep), 0);
  const pct = Math.min(Math.round(((idx + 1) / flow.length) * 100), 100);
  document.getElementById('ob-progress-line').style.width = `${pct}%`;

  const canGoBack = obHistory.length > 0 && obCurrentStep !== 'result_preview';
  document.getElementById('ob-back-btn').classList.toggle('hidden', !canGoBack);

  const stageNames = {
    mode: 'Выбор формата',
    today_focus: 'Тренировка на сегодня',
    experience: 'Опыт тренировок',
    fitness: 'Текущая форма',
    goals: 'Цели',
    body: 'Параметры тела',
    lifestyle: 'Режим и восстановление',
    injuries: 'Безопасность',
    schedule: 'График недели',
    duration: 'Длительность',
    equipment: 'Оборудование',
    split: 'Структура сплита',
    finishing: 'Кардио и разминка',
    notes: 'Пожелания',
    blueprint: 'Твой чертёж плана',
    result_preview: 'Готовая программа'
  };
  document.getElementById('ob-stage-subtitle').textContent = stageNames[obCurrentStep] || 'Настройка';
}

function goToStep(nextStep, userAnswerText, coachQuestionText) {
  const feed = document.getElementById('ob-chat-feed');
  // Запоминаем точное количество сообщений в чате ДО добавления текущего ответа
  obHistory.push({
    step: obCurrentStep,
    feedCount: feed ? feed.children.length : 0
  });

  if (userAnswerText) addUserMsg(userAnswerText);
  obCurrentStep = nextStep;
  if (coachQuestionText) {
    setTimeout(() => addCoachMsg(coachQuestionText), 100);
  }
  renderObStep(nextStep, true);
  haptic('light');
}

function obGoBack() {
  if (obHistory.length === 0) return;
  const prevState = obHistory.pop();
  const feed = document.getElementById('ob-chat-feed');

  // Удаляем из чата ответ и следующий вопрос, относящиеся к отменённому шагу
  if (feed && typeof prevState.feedCount === 'number') {
    while (feed.children.length > prevState.feedCount) {
      feed.removeChild(feed.lastElementChild);
    }
    feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
  }

  obCurrentStep = prevState.step;
  renderObStep(prevState.step, true);
  haptic('light');
}

function renderObBackFooterLink() {
  if (obHistory.length === 0 || obCurrentStep === 'result_preview') return '';
  return `
    <button type="button" onclick="obGoBack()"
      class="w-full pt-1 text-center text-[11px] text-zinc-400 hover:text-emerald-400 font-medium transition">
      ← Вернуться к предыдущему вопросу
    </button>
  `;
}

function renderObStep(step, animate = true) {
  updateObProgress();
  const box = document.getElementById('ob-sheet-content');
  if (animate) {
    box.classList.remove('animate-sheet');
    void box.offsetWidth;
    box.classList.add('animate-sheet');
  }

  const backLink = renderObBackFooterLink();

  if (step === 'mode') {
    box.innerHTML = `
      <div class="space-y-2.5">
        <button onclick="selectObMode('today')" class="w-full text-left p-3.5 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800/90 border border-zinc-800 flex items-center gap-3.5 transition">
          <div class="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-lg shrink-0">⚡</div>
          <div class="flex-1">
            <div class="flex items-center gap-2">
              <span class="text-sm font-bold text-white">Тренировка на сегодня</span>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold">БЫСТРО</span>
            </div>
            <p class="text-xs text-zinc-400 mt-0.5">Одна тренировка прямо сейчас под твои задачи и инвентарь</p>
          </div>
        </button>

        <button onclick="selectObMode('plan')" class="w-full text-left p-3.5 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800/90 border border-emerald-500/40 flex items-center gap-3.5 transition">
          <div class="w-11 h-11 rounded-xl bg-emerald-500 text-zinc-950 flex items-center justify-center text-lg font-bold shrink-0">📅</div>
          <div class="flex-1">
            <div class="flex items-center gap-2">
              <span class="text-sm font-bold text-white">План на 4 недели</span>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500 text-zinc-950 font-bold">ПРОГРЕССИЯ</span>
            </div>
            <p class="text-xs text-zinc-400 mt-0.5">Полноценный цикл с расписанием и ростом рабочих весов</p>
          </div>
        </button>

        <button onclick="createBlankCustomWorkout()" class="w-full text-left p-3 rounded-2xl bg-zinc-950 border border-zinc-800/80 flex items-center gap-3 transition">
          <div class="w-9 h-9 rounded-xl bg-zinc-900 flex items-center justify-center text-sm shrink-0">✏️</div>
          <div>
            <div class="text-xs font-bold text-zinc-200">Свободная тренировка без плана</div>
            <div class="text-[11px] text-zinc-500">Записывай упражнения по ходу занятия</div>
          </div>
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'today_focus') {
    const quickTags = ['Всё тело (Full Body)', 'Грудь и трицепс', 'Спина и бицепс', 'Ноги и плечи', 'Памп верха тела'];
    box.innerHTML = `
      <div class="space-y-3">
        <div class="text-xs font-semibold text-zinc-300">Что тренируем сегодня?</div>
        <div class="flex flex-wrap gap-1.5">
          ${quickTags.map(tag => `
            <button onclick="document.getElementById('today-focus-val').value='${tag}'"
              class="text-xs px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 hover:border-emerald-500">
              ${tag}
            </button>
          `).join('')}
        </div>
        <input id="today-focus-val" type="text" value="${todayFocusInput}" placeholder="Или впиши свой запрос..."
          class="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-emerald-500" />
        <button onclick="submitTodayFocus()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
          Продолжить →
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'experience') {
    box.innerHTML = `
      <div class="space-y-2.5">
        ${EXP_ITEMS.map(item => `
          <button onclick="pickExperience('${item.id}', '${item.title}')"
            class="w-full text-left p-3.5 rounded-2xl border transition flex items-center justify-between ${obDraft.experience === item.id ? 'bg-emerald-500/15 border-emerald-500 text-white' : 'bg-zinc-900 border-zinc-800 text-zinc-200'}">
            <div>
              <div class="text-sm font-bold">${item.title}</div>
              <div class="text-xs text-zinc-400 mt-0.5">${item.sub}</div>
            </div>
            <span class="text-emerald-400 font-bold">${obDraft.experience === item.id ? '✓' : '›'}</span>
          </button>
        `).join('')}
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'fitness') {
    box.innerHTML = `
      <div class="space-y-2.5">
        <div class="grid grid-cols-2 gap-2.5">
          ${FIT_ITEMS.map(item => `
            <button onclick="pickFitness('${item.id}', '${item.title}')"
              class="text-left p-3.5 rounded-2xl border transition ${obDraft.fitnessLevel === item.id ? 'bg-emerald-500/15 border-emerald-500' : 'bg-zinc-900 border-zinc-800'}">
              <div class="text-xs font-bold text-white">${item.title}</div>
              <div class="text-[11px] text-zinc-400 mt-1">${item.sub}</div>
            </button>
          `).join('')}
        </div>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'goals') {
    box.innerHTML = `
      <div class="space-y-3">
        <div class="flex items-center justify-between text-[11px] text-zinc-400">
          <span>Выбери до 3 целей (№1 — основная)</span>
          <span class="text-emerald-400 font-semibold">${obDraft.goals.length} / 3</span>
        </div>
        <div class="grid grid-cols-2 gap-2">
          ${GOAL_ITEMS.map(g => {
            const idx = obDraft.goals.indexOf(g.id);
            const active = idx !== -1;
            return `
              <button onclick="toggleObGoal('${g.id}')"
                class="p-3 rounded-2xl border text-left transition relative ${active ? 'bg-emerald-500/15 border-emerald-500' : 'bg-zinc-900 border-zinc-800'}">
                <div class="flex items-center justify-between">
                  <span class="text-base">${g.icon}</span>
                  ${active ? `<span class="w-5 h-5 rounded-full bg-emerald-500 text-zinc-950 text-[11px] font-black flex items-center justify-center">${idx + 1}</span>` : ''}
                </div>
                <div class="text-xs font-bold text-white mt-2">${g.label}</div>
                ${idx === 0 ? '<div class="text-[10px] text-emerald-400">Главная цель</div>' : ''}
              </button>
            `;
          }).join('')}
        </div>
        <button onclick="submitGoals()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
          Продолжить →
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'body') {
    box.innerHTML = `
      <div class="space-y-3">
        <div class="grid grid-cols-2 gap-2">
          <button onclick="obDraft.gender='male'; renderObStep('body', false)"
            class="py-2.5 rounded-xl border text-xs font-bold ${obDraft.gender === 'male' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-900 border-zinc-800 text-zinc-400'}">
            Мужчина
          </button>
          <button onclick="obDraft.gender='female'; renderObStep('body', false)"
            class="py-2.5 rounded-xl border text-xs font-bold ${obDraft.gender === 'female' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-900 border-zinc-800 text-zinc-400'}">
            Женщина
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5">
            <label class="text-[10px] text-zinc-400 block">Возраст</label>
            <input id="ob-in-age" type="number" value="${obDraft.age}" class="w-full bg-transparent text-base font-bold text-white outline-none mt-0.5" />
          </div>
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5">
            <label class="text-[10px] text-zinc-400 block">Рост (см)</label>
            <input id="ob-in-height" type="number" value="${obDraft.height}" class="w-full bg-transparent text-base font-bold text-white outline-none mt-0.5" />
          </div>
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5">
            <label class="text-[10px] text-zinc-400 block">Текущий вес (кг)</label>
            <input id="ob-in-weight" type="number" step="0.5" value="${obDraft.weight}" class="w-full bg-transparent text-base font-bold text-white outline-none mt-0.5" />
          </div>
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5">
            <label class="text-[10px] text-zinc-400 block">Целевой вес (кг)</label>
            <input id="ob-in-target" type="number" step="0.5" value="${obDraft.targetWeight}" class="w-full bg-transparent text-base font-bold text-emerald-400 outline-none mt-0.5" />
          </div>
        </div>

        <button onclick="submitBody()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
          Продолжить →
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'lifestyle') {
    const sleepOpts = ['<5ч', '5-6ч', '6-7ч', '7-8ч', '8+ч'];
    const stepOpts = [
      { id: '3k', label: '≈ 3k шагов', sub: 'Сидячая работа' },
      { id: '6k', label: '≈ 6k шагов', sub: 'Немного ходьбы' },
      { id: '10k', label: '≈ 10k шагов', sub: 'Активный день' },
      { id: '15k', label: '15k+ шагов', sub: 'Весь день на ногах' }
    ];
    const stressOpts = [
      { id: 'calm', label: 'Спокойно' },
      { id: 'some', label: 'Умеренный' },
      { id: 'high', label: 'Высокий' }
    ];

    box.innerHTML = `
      <div class="space-y-3.5">
        <div>
          <div class="text-xs text-zinc-400 mb-1.5">Сколько часов обычно спишь?</div>
          <div class="grid grid-cols-5 gap-1.5">
            ${sleepOpts.map(s => `
              <button onclick="obDraft.sleep='${s}'; renderObStep('lifestyle', false)"
                class="py-2 rounded-xl border text-xs font-bold ${obDraft.sleep === s ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}">
                ${s}
              </button>
            `).join('')}
          </div>
        </div>

        <div>
          <div class="text-xs text-zinc-400 mb-1.5">Активность вне зала</div>
          <div class="grid grid-cols-2 gap-1.5">
            ${stepOpts.map(st => `
              <button onclick="obDraft.activity='${st.id}'; renderObStep('lifestyle', false)"
                class="p-2.5 rounded-xl border text-left ${obDraft.activity === st.id ? 'bg-emerald-500/15 border-emerald-500' : 'bg-zinc-900 border-zinc-800'}">
                <div class="text-xs font-bold text-white">${st.label}</div>
                <div class="text-[10px] text-zinc-400">${st.sub}</div>
              </button>
            `).join('')}
          </div>
        </div>

        <div>
          <div class="text-xs text-zinc-400 mb-1.5">Уровень стресса за неделю</div>
          <div class="grid grid-cols-3 gap-1.5">
            ${stressOpts.map(sr => `
              <button onclick="obDraft.stress='${sr.id}'; renderObStep('lifestyle', false)"
                class="py-2 rounded-xl border text-xs font-semibold ${obDraft.stress === sr.id ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}">
                ${sr.label}
              </button>
            `).join('')}
          </div>
        </div>

        <button onclick="submitLifestyle()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
          Продолжить →
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'injuries') {
    const injuryChips = ['Без ограничений', 'Беречь поясницу', 'Беречь колени', 'Дискомфорт в плечах'];
    box.innerHTML = `
      <div class="space-y-3">
        <div class="flex flex-wrap gap-1.5">
          ${injuryChips.map(ch => `
            <button onclick="document.getElementById('ob-in-inj').value='${ch === 'Без ограничений' ? '' : ch}'"
              class="text-xs px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 hover:border-emerald-500">
              ${ch}
            </button>
          `).join('')}
        </div>
        <input id="ob-in-inj" type="text" value="${obDraft.injuries || ''}" placeholder="Если есть нюансы по здоровью — напиши здесь"
          class="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-emerald-500" />
        <button onclick="submitInjuries()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
          Продолжить →
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'schedule') {
    box.innerHTML = `
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <span class="text-xs text-zinc-400">Твоя неделя</span>
          <span class="text-xs font-bold text-emerald-400">
            ${obDraft.flexibleDays ? `${obDraft.frequency} дн. (выберет ИИ)` : `${obDraft.days.length} дн. выбрано`}
          </span>
        </div>

        <div class="grid grid-cols-7 gap-1.5">
          ${WEEK_DAYS.map(d => {
            const active = !obDraft.flexibleDays && obDraft.days.includes(d);
            return `
              <button onclick="toggleScheduleDay('${d}')"
                class="py-3 rounded-xl border text-xs font-bold transition ${active ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-900 border-zinc-800 text-zinc-400'}">
                ${d}
              </button>
            `;
          }).join('')}
        </div>

        <div class="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between">
          <div>
            <div class="text-xs font-bold text-white">Гибкий график (ИИ решит сам)</div>
            <div class="text-[11px] text-zinc-400">Распределю дни для лучшего восстановления</div>
          </div>
          <button onclick="obDraft.flexibleDays = !obDraft.flexibleDays; renderObStep('schedule', false)"
            class="w-11 h-6 rounded-full transition p-0.5 ${obDraft.flexibleDays ? 'bg-emerald-500' : 'bg-zinc-700'}">
            <div class="w-5 h-5 rounded-full bg-white transition transform ${obDraft.flexibleDays ? 'translate-x-5' : ''}"></div>
          </button>
        </div>

        ${obDraft.flexibleDays ? `
          <div class="grid grid-cols-4 gap-1.5">
            ${[2, 3, 4, 5].map(f => `
              <button onclick="obDraft.frequency=${f}; renderObStep('schedule', false)"
                class="py-2 rounded-xl border text-xs font-bold ${obDraft.frequency === f ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-900 border-zinc-800 text-zinc-400'}">
                ${f} дня
              </button>
            `).join('')}
          </div>
        ` : ''}

        <button onclick="submitSchedule()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
          Продолжить →
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'duration') {
    const durOpts = [
      { id: '20-30', title: '20–30 мин', sub: 'Быстро и интенсивно (~4 упр.)' },
      { id: '30-45', title: '30–45 мин', sub: 'Сфокусированно (~5 упр.)' },
      { id: '45-60', title: '45–60 мин', sub: 'Оптимальный баланс (~6 упр.)' },
      { id: '60+', title: '60+ мин', sub: 'Объёмная проработка (~7 упр.)' }
    ];
    box.innerHTML = `
      <div class="space-y-3">
        <div class="grid grid-cols-2 gap-2">
          ${durOpts.map(d => `
            <button onclick="obDraft.duration='${d.id}'; renderObStep('duration', false)"
              class="p-3.5 rounded-2xl border text-left transition ${obDraft.duration === d.id ? 'bg-emerald-500/15 border-emerald-500' : 'bg-zinc-900 border-zinc-800'}">
              <div class="text-sm font-bold text-white">${d.title}</div>
              <div class="text-[11px] text-zinc-400 mt-0.5">${d.sub}</div>
            </button>
          `).join('')}
        </div>
        <button onclick="submitDuration()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
          Продолжить →
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'equipment') {
    box.innerHTML = `
      <div class="space-y-3">
        <div class="grid grid-cols-3 gap-1.5">
          ${Object.entries(EQUIPMENT_PRESETS).map(([key, preset]) => `
            <button onclick="applyEqPreset('${key}')"
              class="p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500 text-center">
              <div class="text-[11px] font-bold text-white">${preset.label}</div>
              <div class="text-[10px] text-zinc-400">${preset.items.length} поз.</div>
            </button>
          `).join('')}
        </div>

        <div class="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto no-scrollbar">
          ${ALL_EQUIPMENT_ITEMS.map(item => {
            const active = obDraft.equipment.includes(item);
            return `
              <button onclick="toggleDraftEq('${item}')"
                class="p-2.5 rounded-xl border text-left text-xs font-medium flex items-center justify-between ${active ? 'bg-emerald-500/15 border-emerald-500 text-white' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
                <span class="truncate pr-1">${item}</span>
                <span class="text-emerald-400 text-xs">${active ? '✓' : ''}</span>
              </button>
            `;
          }).join('')}
        </div>

        <button onclick="submitEquipment()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
          Продолжить (${obDraft.equipment.length} выбрано) →
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'split') {
    box.innerHTML = `
      <div class="space-y-2">
        ${SPLIT_ITEMS.map(sp => `
          <button onclick="pickSplit('${sp.id}', '${sp.title}')"
            class="w-full text-left p-3 rounded-2xl border transition ${obDraft.splitStyle === sp.id ? 'bg-emerald-500/15 border-emerald-500' : 'bg-zinc-900 border-zinc-800'}">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-white">${sp.title}</span>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-emerald-400 font-semibold">${sp.badge}</span>
            </div>
            <p class="text-[11px] text-zinc-400 mt-1">${sp.sub}</p>
          </button>
        `).join('')}
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'finishing') {
    const cardioOpts = [
      { id: 'ai_picks', label: 'Подберёт ИИ' },
      { id: 'finisher', label: 'В конце силовой' },
      { id: 'own_days', label: 'Отдельный день' },
      { id: 'none', label: 'Без кардио' }
    ];
    box.innerHTML = `
      <div class="space-y-3">
        <div>
          <div class="text-xs font-bold text-white mb-1.5">Кардио в плане</div>
          <div class="grid grid-cols-2 gap-1.5">
            ${cardioOpts.map(c => `
              <button onclick="obDraft.cardio='${c.id}'; renderObStep('finishing', false)"
                class="py-2.5 px-3 rounded-xl border text-xs font-semibold ${obDraft.cardio === c.id ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}">
                ${c.label}
              </button>
            `).join('')}
          </div>
        </div>

        <div>
          <div class="text-xs font-bold text-white mb-1.5">Разминка перед тренировкой</div>
          <div class="grid grid-cols-2 gap-1.5">
            <button onclick="obDraft.warmups='auto'; renderObStep('finishing', false)"
              class="py-2.5 rounded-xl border text-xs font-semibold ${obDraft.warmups === 'auto' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}">
              Добавить разминку
            </button>
            <button onclick="obDraft.warmups='skip'; renderObStep('finishing', false)"
              class="py-2.5 rounded-xl border text-xs font-semibold ${obDraft.warmups === 'skip' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}">
              Сразу к делу
            </button>
          </div>
        </div>

        <button onclick="submitFinishing()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
          Продолжить →
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'notes') {
    box.innerHTML = `
      <div class="space-y-3">
        <div>
          <label class="text-xs text-zinc-400 block mb-1">Какие упражнения убрать из плана? (если есть)</label>
          <input id="ob-in-excl" type="text" value="${obDraft.excludedExercises || ''}" placeholder="Например: без приседаний со штангой и берпи"
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-500" />
        </div>
        <div>
          <label class="text-xs text-zinc-400 block mb-1">Личная заметка для ИИ-тренера</label>
          <input id="ob-in-note" type="text" value="${obDraft.extraNote || ''}" placeholder="Например: хочу акцент на широчайшие и среднюю дельту"
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-500" />
        </div>
        <button onclick="submitNotes()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
          Показать чертёж плана →
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  if (step === 'blueprint') {
    const goalNames = obDraft.goals.map(id => GOAL_ITEMS.find(g => g.id === id)?.label || id).join(', ');
    const splitName = SPLIT_ITEMS.find(s => s.id === obDraft.splitStyle)?.title || 'Авто';
    const todayStr = new Date().toISOString().slice(0, 10);
    const usedToday = state.dailyGenerations.date === todayStr ? state.dailyGenerations.count : 0;

    box.innerHTML = `
      <div class="space-y-3">
        <div class="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3.5 space-y-2.5 text-xs">
          <div class="flex items-center justify-between border-b border-zinc-800 pb-2">
            <span class="font-bold text-white">Чертёж твоей программы</span>
            <span class="text-[11px] text-emerald-400">${obDraft.mode === 'today' ? '1 тренировка' : 'Цикл 4 недели'}</span>
          </div>

          <div class="flex flex-wrap gap-1.5">
            <button onclick="renderObStep('body', true)" class="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-200">
              ${obDraft.gender === 'male' ? 'М' : 'Ж'}, ${obDraft.age} л · ${obDraft.height} см · ${obDraft.weight}→${obDraft.targetWeight} кг
            </button>
            <button onclick="renderObStep('goals', true)" class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
              🎯 ${goalNames}
            </button>
            <button onclick="renderObStep('schedule', true)" class="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-200">
              📅 ${obDraft.flexibleDays ? `${obDraft.frequency} дн/нед (Авто)` : obDraft.days.join(', ')} · ${obDraft.duration} мин
            </button>
            <button onclick="renderObStep('split', true)" class="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-200">
              🧩 ${splitName}
            </button>
            <button onclick="renderObStep('equipment', true)" class="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-200">
              🏋️ Инвентарь: ${obDraft.equipment.length} поз.
            </button>
          </div>
        </div>

        <div id="ob-gen-status" class="text-[11px] text-center text-zinc-400 min-h-[16px]">
          Генераций сегодня: ${usedToday}
        </div>

        <button id="ob-generate-final-btn" onclick="runPlanGeneration()"
          class="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black tracking-wide shadow-lg shadow-emerald-950/40 transition">
          ✨ Сгенерировать план с ИИ
        </button>
        ${backLink}
      </div>
    `;
    return;
  }

  // 15. Итоговый шаблон плана с предпросмотром техники и заменой любого упражнения
  if (step === 'result_preview' && generatedPreviewPlan) {
    const week1 = generatedPreviewPlan.weeks[0];
    const selectedDay = week1.days[previewDayIdx] || week1.days[0];
    const mainGoal = GOAL_ITEMS.find(g => g.id === obDraft.goals[0])?.label || 'Цель';

    box.innerHTML = `
      <div class="space-y-3">
        <div class="rounded-2xl overflow-hidden border border-emerald-500/40 bg-zinc-950">
          <div class="bg-gradient-to-r from-emerald-600 to-teal-600 p-3.5 text-zinc-950">
            <div class="text-[10px] font-black uppercase tracking-wider opacity-80">
              ${generatedPreviewPlan.weeksCount > 1 ? `${generatedPreviewPlan.weeksCount} НЕДЕЛИ · ПРОГРЕССИЯ` : 'ТРЕНИРОВКА НА СЕГОДНЯ'}
            </div>
            <div class="text-base font-black leading-tight mt-0.5">${generatedPreviewPlan.title}</div>
            <div class="flex flex-wrap gap-1.5 mt-2">
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-zinc-950/20 font-bold">${week1.days.length} дн/нед</span>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-zinc-950/20 font-bold">${obDraft.duration} мин</span>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-zinc-950/20 font-bold">${mainGoal}</span>
            </div>
          </div>

          <div class="p-3 space-y-2.5">
            <div class="flex gap-1.5 overflow-x-auto no-scrollbar">
              ${week1.days.map((d, idx) => `
                <button onclick="previewDayIdx=${idx}; renderObStep('result_preview', false)"
                  class="shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${idx === previewDayIdx ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-900 border-zinc-800 text-zinc-400'}">
                  ${d.dayName} · ${d.focus}
                </button>
              `).join('')}
            </div>

            <div class="flex items-center justify-between text-[11px] text-zinc-400 px-0.5">
              <span>Нажми на упражнение для техники, «↻» — заменить</span>
              <span>${selectedDay.exercises.length} упр.</span>
            </div>

            <div class="space-y-2 max-h-52 overflow-y-auto no-scrollbar">
              ${selectedDay.exercises.map((ex, exIdx) => {
                const exType = detectExerciseType(ex.name, ex.type);
                const vis = getExerciseVisual(ex.name, ex.enName, exType);
                const setsCount = ex.sets.length;
                const reps = ex.sets[0]?.reps || 10;
                const weight = ex.sets[0]?.weight ?? 0;
                const swapKey = `${previewDayIdx}_${exIdx}`;
                const isSwapping = previewSwappingKey === swapKey;

                const subInfo = exType === 'cardio'
                  ? `${reps} мин · кардио`
                  : exType === 'plank'
                    ? `${reps} сек · удержание`
                    : (exType === 'bodyweight' || weight === 0 ? `Свой вес · ${setsCount} × ${reps}` : `${weight} кг · ${setsCount} × ${reps}`);

                return `
                  <div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-zinc-900/90 border ${isSwapping ? 'border-emerald-500/50' : 'border-zinc-800/80'}">
                    <div onclick="openPreviewExerciseDetails(${previewDayIdx}, ${exIdx})" class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <div class="relative shrink-0">
                        <img src="${vis.img1}" alt="" class="w-11 h-11 rounded-lg object-cover bg-zinc-800" />
                        <span class="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-zinc-950 border border-zinc-700 text-[9px] flex items-center justify-center text-emerald-400">▶</span>
                      </div>
                      <div class="min-w-0">
                        <div class="text-xs font-bold text-white truncate">${ex.name}</div>
                        <div class="text-[10px] text-zinc-400">${isSwapping ? 'Подбираю аналог...' : subInfo}</div>
                      </div>
                    </div>
                    <button onclick="swapPreviewExercise(${previewDayIdx}, ${exIdx})" ${isSwapping ? 'disabled' : ''}
                      title="Заменить упражнение"
                      class="shrink-0 px-2.5 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 font-bold">
                      <span class="inline-block ${isSwapping ? 'animate-spin text-emerald-400' : ''}">↻</span>
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <button onclick="finishOnboardingPreview('settings')" class="py-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-bold text-zinc-200">
            Все планы
          </button>
          <button onclick="finishOnboardingPreview('workout')" class="py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-black">
            Начать тренировку →
          </button>
        </div>
      </div>
    `;
  }
}

function openPreviewExerciseDetails(dIdx, exIdx) {
  if (!generatedPreviewPlan) return;
  const ex = generatedPreviewPlan.weeks[0]?.days?.[dIdx]?.exercises?.[exIdx];
  if (!ex) return;
  openCustomExerciseDetailsModal({
    name: ex.name,
    enName: ex.enName,
    type: ex.type,
    muscle: ex.muscle
  });
}

async function swapPreviewExercise(dIdx, exIdx) {
  if (!generatedPreviewPlan || previewSwappingKey) return;
  const dayObj = generatedPreviewPlan.weeks[0]?.days?.[dIdx];
  const ex = dayObj?.exercises?.[exIdx];
  if (!ex) return;

  previewSwappingKey = `${dIdx}_${exIdx}`;
  renderObStep('result_preview', false);
  haptic('light');

  const otherNames = dayObj.exercises.filter((_, i) => i !== exIdx).map(e => e.name);
  const goalNames = obDraft.goals.map(id => GOAL_ITEMS.find(g => g.id === id)?.label || id).join(', ');

  try {
    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты персональный тренер. Замени указанное упражнение в шаблоне плана на оптимальный аналог под цели ученика и его инвентарь. Отвечай ТОЛЬКО валидным JSON: {"name":"Название на русском","enName":"Exact English Exercise Name","type":"weighted","muscle":"Мышца","weight":20,"reps":10,"setsCount":3}. Поле "type": "weighted", "bodyweight" (weight: 0), "cardio" (weight: 0), "plank" (weight: 0).'
      },
      {
        role: 'user',
        content: `Цели: ${goalNames}. День: "${dayObj.focus}". Заменить: "${ex.name}" (${ex.muscle}). Остальные упражнения дня: ${otherNames.join(', ') || 'нет'}. Инвентарь: ${obDraft.equipment.join(', ')}. Травмы: ${obDraft.injuries || 'нет'}.`
      }
    ], 0.45);

    if (parsed?.name) {
      const exType = detectExerciseType(parsed.name, parsed.type);
      const baseW = exType === 'weighted' ? Math.max(Number(parsed.weight) || 0, 0) : 0;
      const baseR = Number(parsed.reps) || (exType === 'cardio' ? 15 : exType === 'plank' ? 45 : 10);
      const baseSets = exType === 'cardio' ? 1 : Math.min(Math.max(Number(parsed.setsCount) || 3, 2), 5);

      generatedPreviewPlan.weeks.forEach((w, wIdx) => {
        const weekNum = wIdx + 1;
        const targetEx = w.days[dIdx]?.exercises?.[exIdx];
        if (!targetEx) return;
        const progW = (exType === 'weighted' && baseW > 0)
          ? (weekNum === 1 ? baseW : Math.round((baseW * (1 + (weekNum - 1) * 0.03)) * 2) / 2)
          : 0;
        const progR = weekNum === 4 ? baseR : (exType === 'cardio' ? baseR + (weekNum - 1) * 2 : baseR + (weekNum - 1));
        const label = exType === 'cardio'
          ? `Кардио: ${progR} мин`
          : exType === 'plank'
            ? `Удержание: ${progR} сек`
            : (exType === 'bodyweight' || progW === 0 ? `Свой вес × ${progR}` : `План: ${progW} кг × ${progR}`);

        targetEx.name = String(parsed.name);
        targetEx.enName = String(parsed.enName || '');
        targetEx.type = exType;
        targetEx.muscle = sanitizeMuscleLabel(parsed.muscle || targetEx.muscle);
        targetEx.lastResult = generatedPreviewPlan.weeksCount > 1 ? `Нед ${weekNum} · ${label}` : label;
        targetEx.sets = Array.from({ length: baseSets }, () => ({ weight: progW, reps: progR, done: false, rpe: 'good' }));
      });

      saveState();
      haptic('medium');
    }
  } catch (e) {
  } finally {
    previewSwappingKey = null;
    renderObStep('result_preview', false);
  }
}

function selectObMode(mode) {
  obDraft.mode = mode;
  if (mode === 'today') {
    goToStep('today_focus', 'Тренировка на сегодня', 'Отлично! На чём сфокусируемся сегодня?');
  } else {
    goToStep('experience', 'План на 4 недели', 'Супер. Какой у тебя опыт силовых тренировок?');
  }
}

function submitTodayFocus() {
  todayFocusInput = document.getElementById('today-focus-val').value.trim() || 'Всё тело';
  goToStep('duration', todayFocusInput, 'Сколько времени есть на тренировку?');
}

function pickExperience(id, title) {
  obDraft.experience = id;
  goToStep('fitness', title, 'Как оценишь свою текущую физическую форму?');
}

function pickFitness(id, title) {
  obDraft.fitnessLevel = id;
  goToStep('goals', title, 'Чего хочешь добиться в первую очередь? Выбери до 3 целей.');
}

function toggleObGoal(id) {
  if (obDraft.goals.includes(id)) {
    if (obDraft.goals.length > 1) {
      obDraft.goals = obDraft.goals.filter(g => g !== id);
    }
  } else if (obDraft.goals.length < 3) {
    obDraft.goals.push(id);
  }
  renderObStep('goals', false);
  haptic('light');
}

function submitGoals() {
  const names = obDraft.goals.map(id => GOAL_ITEMS.find(g => g.id === id)?.label).join(', ');
  goToStep('body', names, 'Укажи параметры тела, чтобы я точнее подбирал рабочие веса.');
}

function submitBody() {
  obDraft.age = Number(document.getElementById('ob-in-age').value) || 26;
  obDraft.height = Number(document.getElementById('ob-in-height').value) || 180;
  obDraft.weight = Number(document.getElementById('ob-in-weight').value) || 80;
  obDraft.targetWeight = Number(document.getElementById('ob-in-target').value) || obDraft.weight;
  goToStep(
    'lifestyle',
    `${obDraft.height} см, ${obDraft.weight} кг → цель ${obDraft.targetWeight} кг`,
    'Восстановление решает половину успеха. Как обстоят дела со сном, шагами и стрессом?'
  );
}

function submitLifestyle() {
  goToStep(
    'injuries',
    `Сон ${obDraft.sleep}, активность ~${obDraft.activity}`,
    'Есть ли травмы или суставы, которые нужно поберечь?'
  );
}

function submitInjuries() {
  obDraft.injuries = document.getElementById('ob-in-inj').value.trim();
  goToStep(
    'schedule',
    obDraft.injuries || 'Без ограничений',
    'В какие дни недели планируешь тренироваться?'
  );
}

function toggleScheduleDay(day) {
  obDraft.flexibleDays = false;
  if (obDraft.days.includes(day)) {
    if (obDraft.days.length > 1) obDraft.days = obDraft.days.filter(d => d !== day);
  } else {
    obDraft.days.push(day);
  }
  obDraft.frequency = obDraft.days.length;
  renderObStep('schedule', false);
  haptic('light');
}

function submitSchedule() {
  const txt = obDraft.flexibleDays
    ? `${obDraft.frequency} дн/нед (гибкий график)`
    : `${obDraft.days.length} дн: ${obDraft.days.join(', ')}`;
  goToStep('duration', txt, 'Сколько времени готова занять одна сессия?');
}

function submitDuration() {
  goToStep('equipment', `${obDraft.duration} мин`, 'Какое оборудование есть в твоём распоряжении?');
}

function applyEqPreset(key) {
  obDraft.equipment = [...EQUIPMENT_PRESETS[key].items];
  renderObStep('equipment', false);
  haptic('light');
}

function toggleDraftEq(item) {
  if (obDraft.equipment.includes(item)) {
    obDraft.equipment = obDraft.equipment.filter(i => i !== item);
  } else {
    obDraft.equipment.push(item);
  }
  renderObStep('equipment', false);
  haptic('light');
}

function submitEquipment() {
  if (obDraft.equipment.length === 0) obDraft.equipment = ['Свой вес'];
  if (obDraft.mode === 'today') {
    goToStep('blueprint', `Инвентарь: ${obDraft.equipment.length} поз.`, 'Чертёж тренировки готов. Запускаем сборку?');
  } else {
    goToStep('split', `Инвентарь: ${obDraft.equipment.length} поз.`, 'Как организовать твои тренировочные дни?');
  }
}

function pickSplit(id, title) {
  obDraft.splitStyle = id;
  goToStep('finishing', title, 'Последние штрихи: что насчёт кардио и разминки?');
}

function submitFinishing() {
  const cardioRu = CARDIO_LABELS[obDraft.cardio] || obDraft.cardio;
  const warmupRu = WARMUP_LABELS[obDraft.warmups] || obDraft.warmups;
  goToStep('notes', `Кардио: ${cardioRu}, разминка: ${warmupRu}`, 'Есть упражнения, которые точно не хочешь делать, или особые пожелания?');
}

function submitNotes() {
  obDraft.excludedExercises = document.getElementById('ob-in-excl').value.trim();
  obDraft.extraNote = document.getElementById('ob-in-note').value.trim();
  goToStep('blueprint', obDraft.extraNote || 'Всё готово', 'Отлично! Проверь сводку и жми генерацию.');
}

function createBlankCustomWorkout() {
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const customPlan = {
    id: `plan_${Date.now()}`,
    title: 'Свободная тренировка',
    type: 'custom',
    createdAt: now.toLocaleDateString('ru-RU'),
    startDate: todayIso,
    weeksCount: 1,
    weeks: [{
      weekNumber: 1,
      days: [{
        dayName: 'Сегодня',
        scheduledDate: todayIso,
        focus: 'Своя программа',
        completed: false,
        skipped: false,
        skipReason: '',
        exercises: [{
          id: `ex_${Date.now()}`,
          name: 'Жим гантелей лёжа',
          enName: 'Dumbbell Bench Press',
          type: 'weighted',
          muscle: 'Грудь',
          lastResult: 'Свободная запись',
          sets: [{ weight: 20, reps: 10, done: false, rpe: 'good' }]
        }]
      }]
    }]
  };

  state.plans.unshift(customPlan);
  state.activePlanId = customPlan.id;
  state.activeWeek = 0;
  state.activeDay = 0;
  state.onboarded = true;
  saveState();
  closeOnboarding();
  renderAll();
  haptic('success');
}

function finishOnboardingPreview(targetTab) {
  closeOnboarding();
  renderAll();
  switchTab(targetTab);
  haptic('medium');
}

async function runPlanGeneration() {
  const btn = document.getElementById('ob-generate-final-btn');
  const statusEl = document.getElementById('ob-gen-status');
  btn.disabled = true;
  btn.textContent = 'ИИ собирает программу...';
  statusEl.className = 'text-[11px] text-center text-emerald-400 min-h-[16px]';
  statusEl.textContent = 'Подбираю упражнения, сплит, подходы и рабочие веса...';

  try {
    const isToday = obDraft.mode === 'today';
    const goalNames = obDraft.goals.map(id => GOAL_ITEMS.find(g => g.id === id)?.label || id).join(', ');
    const daysRule = isToday
      ? 'Составь ОДНУ тренировку на сегодня (dayName: "Сегодня").'
      : (obDraft.flexibleDays
        ? `Выбери сам ${obDraft.frequency} оптимальных дня недели (Пн-Вс).`
        : `Используй строго дни: ${obDraft.days.join(', ')}.`);

    const promptUser = isToday
      ? `Разовая тренировка на сегодня. Фокус: ${todayFocusInput}. Главная цель: ${goalNames}. Длительность: ${obDraft.duration} мин. Пол: ${obDraft.gender}, вес ${obDraft.weight} кг, опыт ${obDraft.experience}. Оборудование: ${obDraft.equipment.join(', ')}. Травмы: ${obDraft.injuries || 'нет'}.`
      : `Анкета: пол ${obDraft.gender}, ${obDraft.age} лет, рост ${obDraft.height} см, вес ${obDraft.weight} кг (цель ${obDraft.targetWeight} кг). Опыт: ${obDraft.experience}, форма: ${obDraft.fitnessLevel}. Цели (по приоритету): ${goalNames}. Сон: ${obDraft.sleep}, шаги: ${obDraft.activity}, стресс: ${obDraft.stress}. ${daysRule} Длительность: ${obDraft.duration} мин. Стиль сплита: ${obDraft.splitStyle}. Кардио: ${obDraft.cardio}, разминка: ${obDraft.warmups}. Оборудование: ${obDraft.equipment.join(', ')}. Травмы: ${obDraft.injuries || 'нет'}. Исключить: ${obDraft.excludedExercises || 'нет'}. Пожелания: ${obDraft.extraNote || 'нет'}.`;

    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты персональный тренер. Отвечай ТОЛЬКО валидным JSON без markdown: {"planTitle":"Короткое название","days":[{"dayName":"Пн","focus":"Фокус дня","exercises":[{"name":"Упражнение на русском","enName":"Exact English Exercise Name","type":"weighted","muscle":"Мышца","weight":25,"reps":10,"setsCount":3}]}]}. Поле "type": "weighted" (упражнения с весом/тренажеры), "bodyweight" (отжимания, подтягивания, брусья, берпи — ВСЕГДА weight: 0), "cardio" (бег/вело/эллипс, в reps минуты, weight: 0), "plank" (планка, в reps секунды, weight: 0).'
      },
      { role: 'user', content: promptUser }
    ], 0.5);

    if (!Array.isArray(parsed?.days) || parsed.days.length === 0) {
      throw new Error('ИИ вернул пустой план. Нажми ещё раз.');
    }

    const dayIndexMap = { 'Пн': 0, 'Вт': 1, 'Ср': 2, 'Чт': 3, 'Пт': 4, 'Сб': 5, 'Вс': 6 };
    const now = new Date();
    const todayDow = (now.getDay() + 6) % 7;
    const mondayBase = new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayDow);

    const weeksCount = isToday ? 1 : 4;
    const weeks = Array.from({ length: weeksCount }, (_, wIdx) => {
      const weekNum = wIdx + 1;
      return {
        weekNumber: weekNum,
        days: parsed.days.map((d, dIdx) => {
          const dName = String(d.dayName || WEEK_DAYS[dIdx] || `День ${dIdx + 1}`);
          const offsetDow = dayIndexMap[dName] !== undefined ? dayIndexMap[dName] : dIdx;
          const targetDate = isToday
            ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
            : new Date(mondayBase.getFullYear(), mondayBase.getMonth(), mondayBase.getDate() + wIdx * 7 + offsetDow);
          const isoDate = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`;

          return {
            dayName: dName,
            scheduledDate: isoDate,
            focus: String(d.focus || 'Тренировка'),
            completed: false,
            skipped: false,
            skipReason: '',
            exercises: (d.exercises || []).map((ex, exIdx) => {
              const exType = detectExerciseType(ex.name, ex.type);
              const rawW = ex.weight !== undefined && ex.weight !== null ? Number(ex.weight) : 0;
              const baseW = exType === 'weighted' ? Math.max(rawW, 0) : 0;
              const baseR = Number(ex.reps) || (exType === 'cardio' ? 15 : exType === 'plank' ? 45 : 10);
              const baseSets = exType === 'cardio' ? 1 : Math.min(Math.max(Number(ex.setsCount) || 3, 2), 5);

              const progWeight = (exType === 'weighted' && baseW > 0)
                ? (weekNum === 1 ? baseW : Math.round((baseW * (1 + (weekNum - 1) * 0.03)) * 2) / 2)
                : 0;
              const progReps = weekNum === 4 ? baseR : (exType === 'cardio' ? baseR + (weekNum - 1) * 2 : baseR + (weekNum - 1));
              const progSets = (exType !== 'cardio' && weekNum === 3 && exIdx < 2) ? Math.min(baseSets + 1, 5) : baseSets;

              const planLabel = exType === 'cardio'
                ? `Кардио: ${progReps} мин`
                : exType === 'plank'
                  ? `Удержание: ${progReps} сек`
                  : (exType === 'bodyweight' || progWeight === 0
                    ? `Свой вес × ${progReps}`
                    : `План: ${progWeight} кг × ${progReps}`);

              return {
                id: `p_${Date.now()}_w${weekNum}_d${dIdx}_${exIdx}`,
                name: String(ex.name || 'Упражнение'),
                enName: String(ex.enName || ''),
                type: exType,
                muscle: sanitizeMuscleLabel(ex.muscle || 'Мышцы'),
                lastResult: isToday ? planLabel : `Нед ${weekNum} · ${planLabel}`,
                sets: Array.from({ length: progSets }, () => ({
                  weight: progWeight,
                  reps: progReps,
                  done: false,
                  rpe: 'good'
                }))
              };
            })
          };
        })
      };
    });

    const newPlan = {
      id: `plan_${Date.now()}`,
      title: `${GOAL_ITEMS.find(g => g.id === state.profile.goals?.[0])?.label || 'Тренировки'} · ${state.profile.frequency} дн/нед`,
      type: isToday ? 'today' : 'plan',
      createdAt: new Date().toLocaleDateString('ru-RU'),
      startDate: `${mondayBase.getFullYear()}-${String(mondayBase.getMonth() + 1).padStart(2, '0')}-${String(mondayBase.getDate()).padStart(2, '0')}`,
      weeksCount,
      weeks
    };

    const todayStr = new Date().toISOString().slice(0, 10);
    if (state.dailyGenerations.date !== todayStr) {
      state.dailyGenerations = { date: todayStr, count: 1 };
    } else {
      state.dailyGenerations.count += 1;
    }

    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (!state.weightLog.some(w => w.date === todayIso)) {
      state.weightLog.push({ date: todayIso, weight: obDraft.weight, condition: 'fasted' });
      state.weightLog.sort((a, b) => a.date.localeCompare(b.date));
    }

    let firstValidDayIdx = 0;
    const foundIdx = weeks[0].days.findIndex(d => d.scheduledDate >= todayIso);
    if (foundIdx !== -1) firstValidDayIdx = foundIdx;

    state.profile = obDraft;
    state.plans.unshift(newPlan);
    state.activePlanId = newPlan.id;
    state.activeWeek = 0;
    state.activeDay = firstValidDayIdx;
    state.onboarded = true;
    saveState();

    generatedPreviewPlan = newPlan;
    previewDayIdx = firstValidDayIdx;
    goToStep('result_preview', null, 'Готово! Вот твоя программа — нажимай на дни недели, чтобы посмотреть упражнения.');
    haptic('success');
  } catch (err) {
    statusEl.className = 'text-[11px] text-center text-rose-400 min-h-[16px]';
    statusEl.textContent = err.message;
    btn.disabled = false;
    btn.textContent = 'Повторить генерацию';
  }
}