const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor('#0f1115');
  tg.setBackgroundColor('#0f1115');
}

function haptic(type = 'light') {
  if (tg?.HapticFeedback) {
    if (type === 'success') tg.HapticFeedback.notificationOccurred('success');
    else tg.HapticFeedback.impactOccurred(type);
  }
}

function setStatus(text, isError = false) {
  const el = document.getElementById('ai-status');
  if (!el) return;
  el.textContent = text;
  el.className = `text-[11px] min-h-[14px] ${isError ? 'text-rose-400' : 'text-zinc-400'}`;
}

// ================= ОНБОРДИНГ (АНКЕТА) =================
let obStep = 1;
let draftProfile = JSON.parse(JSON.stringify(state.profile));

function openOnboarding(canCancel = false) {
  obStep = 1;
  draftProfile = JSON.parse(JSON.stringify(state.profile));
  document.getElementById('onboarding-screen').classList.remove('hidden');
  document.getElementById('main-app').classList.add('hidden');
  document.getElementById('bottom-nav').classList.add('hidden');
  document.getElementById('ob-close-btn').classList.toggle('hidden', !canCancel);
  document.getElementById('ob-status').textContent = '';
  renderOnboardingStep();
}

function closeOnboarding() {
  document.getElementById('onboarding-screen').classList.add('hidden');
  document.getElementById('main-app').classList.remove('hidden');
  document.getElementById('bottom-nav').classList.remove('hidden');
}

function renderOnboardingStep() {
  const titles = {
    1: 'Параметры тела и опыт',
    2: 'Цель и ограничения',
    3: 'График тренировок',
    4: 'Оборудование зала'
  };

  document.getElementById('ob-step-label').textContent = `Шаг ${obStep} из 4`;
  document.getElementById('ob-title').textContent = titles[obStep];

  for (let i = 1; i <= 4; i++) {
    document.getElementById(`ob-step-${i}`).classList.toggle('hidden', i !== obStep);
    document.getElementById(`ob-bar-${i}`).className = `h-1.5 rounded-full ${i <= obStep ? 'bg-emerald-500' : 'bg-zinc-800'}`;
  }

  document.getElementById('ob-prev-btn').classList.toggle('hidden', obStep === 1);
  const nextBtn = document.getElementById('ob-next-btn');
  nextBtn.textContent = obStep === 4 ? 'Собрать план на 4 недели' : 'Далее';
  nextBtn.disabled = false;

  // Заполнение полей
  document.querySelectorAll('.ob-gender-btn').forEach(btn => {
    const active = btn.dataset.val === draftProfile.gender;
    btn.className = `ob-gender-btn py-2.5 rounded-xl border text-xs font-semibold ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-300'}`;
  });
  document.getElementById('ob-age').value = draftProfile.age;
  document.getElementById('ob-height').value = draftProfile.height;
  document.getElementById('ob-weight').value = draftProfile.weight;
  document.getElementById('ob-exp').value = draftProfile.experience;

  document.getElementById('ob-goal').value = draftProfile.goal;
  document.getElementById('ob-focus').value = draftProfile.focus || '';
  document.getElementById('ob-injuries').value = draftProfile.injuries || '';

  document.querySelectorAll('.ob-freq-btn').forEach(btn => {
    const active = Number(btn.dataset.freq) === draftProfile.frequency;
    btn.className = `ob-freq-btn py-2 rounded-xl border text-xs font-semibold ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-300'}`;
  });

  const autoBtn = document.getElementById('ob-auto-days-btn');
  autoBtn.className = `text-[11px] px-2.5 py-1 rounded-lg border font-medium transition ${draftProfile.autoDays ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}`;

  const daysGrid = document.getElementById('ob-days-grid');
  daysGrid.innerHTML = WEEK_DAYS.map(day => {
    const selected = !draftProfile.autoDays && draftProfile.days.includes(day);
    return `
      <button type="button" onclick="toggleObDay('${day}')"
        class="py-2.5 rounded-xl border text-xs font-bold transition ${selected ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
        ${day}
      </button>
    `;
  }).join('');

  document.getElementById('ob-days-hint').textContent = draftProfile.autoDays
    ? `ИИ сам подберет оптимальные ${draftProfile.frequency} дн. в неделю с учетом восстановления`
    : `Выбрано дней: ${draftProfile.days.length} из ${draftProfile.frequency}`;

  const obEq = document.getElementById('ob-equipment-list');
  obEq.innerHTML = EQUIPMENT_OPTIONS.map(item => {
    const checked = draftProfile.equipment.includes(item);
    return `
      <label class="flex items-center gap-3 p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 cursor-pointer">
        <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleObEq('${item}')" class="accent-emerald-500 w-4 h-4" />
        <span class="text-xs text-zinc-200">${item}</span>
      </label>
    `;
  }).join('');
}

function selectObGender(val) {
  draftProfile.gender = val;
  renderOnboardingStep();
  haptic('light');
}

function selectObFreq(freq) {
  draftProfile.frequency = freq;
  if (!draftProfile.autoDays && draftProfile.days.length > freq) {
    draftProfile.days = draftProfile.days.slice(0, freq);
  }
  renderOnboardingStep();
  haptic('light');
}

function toggleAutoDays() {
  draftProfile.autoDays = !draftProfile.autoDays;
  renderOnboardingStep();
  haptic('light');
}

function toggleObDay(day) {
  draftProfile.autoDays = false;
  if (draftProfile.days.includes(day)) {
    draftProfile.days = draftProfile.days.filter(d => d !== day);
  } else {
    draftProfile.days.push(day);
  }
  renderOnboardingStep();
  haptic('light');
}

function toggleObEq(item) {
  if (draftProfile.equipment.includes(item)) {
    draftProfile.equipment = draftProfile.equipment.filter(i => i !== item);
  } else {
    draftProfile.equipment.push(item);
  }
}

function syncDraftInputs() {
  if (obStep === 1) {
    draftProfile.age = Number(document.getElementById('ob-age').value) || 26;
    draftProfile.height = Number(document.getElementById('ob-height').value) || 180;
    draftProfile.weight = Number(document.getElementById('ob-weight').value) || 80;
    draftProfile.experience = document.getElementById('ob-exp').value;
  } else if (obStep === 2) {
    draftProfile.goal = document.getElementById('ob-goal').value;
    draftProfile.focus = document.getElementById('ob-focus').value.trim();
    draftProfile.injuries = document.getElementById('ob-injuries').value.trim();
  }
}

function prevObStep() {
  syncDraftInputs();
  if (obStep > 1) {
    obStep--;
    renderOnboardingStep();
    haptic('light');
  }
}

async function nextObStep() {
  syncDraftInputs();
  const statusEl = document.getElementById('ob-status');
  statusEl.textContent = '';

  if (obStep === 3 && !draftProfile.autoDays && draftProfile.days.length === 0) {
    statusEl.textContent = 'Выбери хотя бы один день или нажми «ИИ выберет сам»';
    statusEl.className = 'text-xs text-center text-rose-400 min-h-[18px]';
    return;
  }

  if (obStep < 4) {
    obStep++;
    renderOnboardingStep();
    haptic('light');
    return;
  }

  // Шаг 4 -> Генерация программы на 4 недели
  const nextBtn = document.getElementById('ob-next-btn');
  nextBtn.disabled = true;
  nextBtn.textContent = 'ИИ строит цикл на 4 недели...';
  statusEl.className = 'text-xs text-center text-emerald-400 min-h-[18px]';
  statusEl.textContent = 'Подбираю упражнения, сплит и прогрессию нагрузок...';

  try {
    const daysInstruction = draftProfile.autoDays
      ? `Выбери сам ${draftProfile.frequency} оптимальных дня недели (из Пн, Вт, Ср, Чт, Пт, Сб, Вс) с учетом восстановления.`
      : `Используй строго эти дни недели: ${draftProfile.days.join(', ')}.`;

    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты элитный фитнес-тренер. Составь базовый недельный сплит для тренажерного зала (по 4-5 упражнений в день). Отвечай ТОЛЬКО валидным JSON без пояснений: {"planTitle":"Название сплита","days":[{"dayName":"Пн","focus":"Группа мышц","exercises":[{"name":"Упражнение на русском","muscle":"Мышца","weight":30,"reps":10,"setsCount":3}]}]}'
      },
      {
        role: 'user',
        content: `Анкета: пол ${draftProfile.gender}, возраст ${draftProfile.age}, рост ${draftProfile.height} см, вес ${draftProfile.weight} кг, опыт ${draftProfile.experience}, цель ${draftProfile.goal}. Акцент: ${draftProfile.focus || 'равномерно'}. Травмы/ограничения: ${draftProfile.injuries || 'нет'}. ${daysInstruction} Оборудование: ${draftProfile.equipment.join(', ')}.`
      }
    ], 0.5);

    if (!Array.isArray(parsed?.days) || parsed.days.length === 0) {
      throw new Error('ИИ вернул некорректную структуру плана. Попробуй еще раз.');
    }

    // Разворачиваем недельный сплит в 4-недельный мезоцикл с плановой прогрессией
    const weeks = [1, 2, 3, 4].map(weekNum => ({
      weekNumber: weekNum,
      days: parsed.days.map((d, dIdx) => ({
        dayName: String(d.dayName || WEEK_DAYS[dIdx] || `День ${dIdx + 1}`),
        focus: String(d.focus || 'Тренировка'),
        exercises: (d.exercises || []).map((ex, exIdx) => {
          const baseW = Number(ex.weight) || 20;
          const baseR = Number(ex.reps) || 10;
          const setsCount = Math.min(Math.max(Number(ex.setsCount) || 3, 2), 5);
          // Неделя 1-3: плавный рост веса/повторений, Неделя 4: закрепление/разгрузка объема
          const progWeight = weekNum === 1 ? baseW : Math.round((baseW * (1 + (weekNum - 1) * 0.03)) * 2) / 2;
          const progReps = weekNum === 4 ? baseR : baseR + (weekNum - 1);

          return {
            id: `w${weekNum}_d${dIdx}_${exIdx}_${Date.now()}`,
            name: String(ex.name || 'Упражнение'),
            muscle: String(ex.muscle || 'Мышцы'),
            lastResult: `Нед ${weekNum} · План: ${progWeight} кг × ${progReps}`,
            sets: Array.from({ length: setsCount }, () => ({
              weight: progWeight,
              reps: progReps,
              done: false
            }))
          };
        })
      }))
    }));

    state.profile = draftProfile;
    state.plan = {
      title: String(parsed.planTitle || 'Персональный план (4 нед.)'),
      weeksCount: 4,
      weeks
    };
    state.activeWeek = 0;
    state.activeDay = 0;
    state.onboarded = true;

    saveState();
    closeOnboarding();
    renderAll();
    haptic('success');
  } catch (err) {
    statusEl.className = 'text-xs text-center text-rose-400 min-h-[18px]';
    statusEl.textContent = err.message;
    nextBtn.disabled = false;
    nextBtn.textContent = 'Повторить генерацию';
  }
}

// ================= ЭКРАН ТРЕНИРОВКИ =================
function renderPlanNavigation() {
  document.getElementById('workout-badge').textContent = `Неделя ${state.activeWeek + 1} / ${state.plan.weeksCount}`;
  document.getElementById('plan-title').textContent = state.plan.title;

  const weekContainer = document.getElementById('week-selector');
  weekContainer.innerHTML = state.plan.weeks.map((w, idx) => {
    const active = idx === state.activeWeek;
    return `
      <button onclick="selectWeek(${idx})"
        class="py-1.5 rounded-xl text-xs font-bold border transition ${active ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-950 text-zinc-400 border-zinc-800'}">
        Нед ${w.weekNumber}
      </button>
    `;
  }).join('');

  const currentWeek = state.plan.weeks[state.activeWeek] || state.plan.weeks[0];
  const dayContainer = document.getElementById('day-selector');
  dayContainer.innerHTML = currentWeek.days.map((d, idx) => {
    const active = idx === state.activeDay;
    return `
      <button onclick="selectDay(${idx})"
        class="shrink-0 px-3 py-2 rounded-xl text-xs font-semibold border transition ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
        ${d.dayName} · ${d.focus}
      </button>
    `;
  }).join('');

  const activeDayObj = currentWeek.days[state.activeDay];
  document.getElementById('plan-subtitle').textContent = activeDayObj ? activeDayObj.focus : '';
}

function selectWeek(idx) {
  state.activeWeek = idx;
  saveState();
  renderPlanNavigation();
  renderExercises();
  haptic('light');
}

function selectDay(idx) {
  state.activeDay = idx;
  saveState();
  renderPlanNavigation();
  renderExercises();
  haptic('light');
}

async function swapExercise(exIdx) {
  const exercises = getCurrentExercises();
  const ex = exercises[exIdx];
  if (!ex) return;

  setStatus(`Ищу замену для «${ex.name}»...`);
  try {
    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты фитнес-тренер. Отвечай ТОЛЬКО валидным JSON вида {"name":"новое упражнение на русском","muscle":"группа мышц","weight":20,"reps":10}.'
      },
      {
        role: 'user',
        content: `Тренажер занят: "${ex.name}" (${ex.muscle}). Предложи 1 эффективный аналог на ту же мышечную группу с учетом оборудования: ${state.profile.equipment.join(', ')}. Ограничения: ${state.profile.injuries || 'нет'}.`
      }
    ]);

    if (!parsed?.name) throw new Error('Не удалось получить аналог');

    const w = Number(parsed.weight) || (ex.sets[0]?.weight ?? 20);
    const r = Number(parsed.reps) || (ex.sets[0]?.reps ?? 10);
    ex.name = String(parsed.name);
    ex.muscle = String(parsed.muscle || ex.muscle);
    ex.lastResult = `Замена ИИ: ${w} кг × ${r}`;
    ex.sets = ex.sets.map(s => ({ ...s, weight: w, reps: r, done: false }));

    saveState();
    renderExercises();
    setStatus(`Заменено на: ${ex.name}`);
    haptic('medium');
  } catch (err) {
    setStatus(err.message, true);
  }
}

function renderExercises() {
  const container = document.getElementById('exercises-list');
  container.innerHTML = '';
  const exercises = getCurrentExercises();

  exercises.forEach((ex, exIdx) => {
    const card = document.createElement('div');
    card.className = 'bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3';

    const setsHtml = ex.sets.map((s, sIdx) => `
      <div class="grid grid-cols-12 gap-2 items-center ${s.done ? 'opacity-60' : ''}">
        <div class="col-span-2 text-xs font-bold text-zinc-400 text-center">#${sIdx + 1}</div>
        <div class="col-span-4">
          <input type="number" step="0.5" value="${s.weight}"
            onchange="updateSet(${exIdx}, ${sIdx}, 'weight', this.value)"
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-2 text-center text-sm font-semibold text-white focus:border-emerald-500 outline-none" />
        </div>
        <div class="col-span-4">
          <input type="number" value="${s.reps}"
            onchange="updateSet(${exIdx}, ${sIdx}, 'reps', this.value)"
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-2 text-center text-sm font-semibold text-white focus:border-emerald-500 outline-none" />
        </div>
        <div class="col-span-2 flex justify-center">
          <button onclick="toggleSet(${exIdx}, ${sIdx})"
            class="w-9 h-9 rounded-xl flex items-center justify-center font-bold transition ${s.done ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'}">
            ✓
          </button>
        </div>
      </div>
    `).join('');

    card.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div>
          <span class="text-[11px] font-medium text-emerald-400">${ex.muscle}</span>
          <h2 class="text-sm font-bold text-white leading-snug">${ex.name}</h2>
          <div class="text-[11px] text-zinc-500 mt-0.5">${ex.lastResult}</div>
        </div>
        <button onclick="swapExercise(${exIdx})" class="shrink-0 text-[11px] px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium">
          Занят ↻
        </button>
      </div>

      <div class="grid grid-cols-12 gap-2 text-[10px] uppercase tracking-wider text-zinc-500 text-center pt-1">
        <div class="col-span-2">Сет</div>
        <div class="col-span-4">Вес (кг)</div>
        <div class="col-span-4">Повторы</div>
        <div class="col-span-2">Готово</div>
      </div>

      <div class="space-y-2">${setsHtml}</div>
    `;
    container.appendChild(card);
  });
}

function updateSet(exIdx, sIdx, field, val) {
  getCurrentExercises()[exIdx].sets[sIdx][field] = Number(val);
  saveState();
}

function toggleSet(exIdx, sIdx) {
  const set = getCurrentExercises()[exIdx].sets[sIdx];
  set.done = !set.done;
  haptic(set.done ? 'medium' : 'light');
  if (set.done) startTimer(state.defaultRest);
  saveState();
  renderExercises();
}

function resetWorkout() {
  getCurrentExercises().forEach(ex => ex.sets.forEach(s => s.done = false));
  stopTimer();
  saveState();
  renderExercises();
  setStatus('Подходы текущего дня сброшены');
  haptic('light');
}

// ================= ТАЙМЕР ОТДЫХА =================
let timerInterval = null;
let secondsLeft = 0;

function startTimer(sec) {
  clearInterval(timerInterval);
  secondsLeft = sec;
  document.getElementById('rest-timer-bar').classList.remove('hidden');
  updateTimerUI();
  timerInterval = setInterval(() => {
    secondsLeft--;
    if (secondsLeft <= 0) {
      stopTimer();
      haptic('success');
    } else {
      updateTimerUI();
    }
  }, 1000);
}

function adjustTimer(delta) {
  secondsLeft += delta;
  updateTimerUI();
  haptic('light');
}

function stopTimer() {
  clearInterval(timerInterval);
  document.getElementById('rest-timer-bar').classList.add('hidden');
}

function updateTimerUI() {
  const m = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const s = String(secondsLeft % 60).padStart(2, '0');
  document.getElementById('timer-display').textContent = `${m}:${s}`;
}

// ================= ПРОФИЛЬ И НАСТРОЙКИ =================
function renderSettings() {
  const goalLabels = { hypertrophy: 'Масса', fatloss: 'Рельеф', strength: 'Сила' };
  document.getElementById('profile-summary').innerHTML = `
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Вес / Рост</div>
      <div class="text-xs font-bold text-white">${state.profile.weight} кг / ${state.profile.height}</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Цель</div>
      <div class="text-xs font-bold text-emerald-400">${goalLabels[state.profile.goal] || 'Масса'}</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">График</div>
      <div class="text-xs font-bold text-white">${state.profile.frequency} дн/нед</div>
    </div>
  `;

  document.querySelectorAll('.rest-preset').forEach(btn => {
    const active = Number(btn.dataset.sec) === state.defaultRest;
    btn.className = `rest-preset py-2 rounded-xl border text-sm font-medium ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-300'}`;
  });

  const eqContainer = document.getElementById('equipment-list');
  eqContainer.innerHTML = EQUIPMENT_OPTIONS.map(item => {
    const checked = state.profile.equipment.includes(item);
    return `
      <label class="flex items-center gap-3 p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 cursor-pointer">
        <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleEq('${item}')" class="accent-emerald-500 w-4 h-4" />
        <span class="text-xs text-zinc-200">${item}</span>
      </label>
    `;
  }).join('');
}

function setDefaultRest(sec) {
  state.defaultRest = sec;
  saveState();
  renderSettings();
  haptic('light');
}

function toggleEq(item) {
  if (state.profile.equipment.includes(item)) {
    state.profile.equipment = state.profile.equipment.filter(i => i !== item);
  } else {
    state.profile.equipment.push(item);
  }
  saveState();
}

function switchTab(tab) {
  document.getElementById('tab-workout').classList.toggle('hidden', tab !== 'workout');
  document.getElementById('tab-settings').classList.toggle('hidden', tab !== 'settings');
  document.getElementById('nav-workout').className = `flex flex-col items-center justify-center text-xs font-semibold ${tab === 'workout' ? 'text-emerald-400' : 'text-zinc-500'}`;
  document.getElementById('nav-settings').className = `flex flex-col items-center justify-center text-xs font-semibold ${tab === 'settings' ? 'text-emerald-400' : 'text-zinc-500'}`;
  haptic('light');
}

function renderAll() {
  renderPlanNavigation();
  renderExercises();
  renderSettings();
}

if (!state.onboarded) {
  openOnboarding(false);
} else {
  renderAll();
}