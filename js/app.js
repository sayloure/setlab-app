const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor('#090a0d');
  tg.setBackgroundColor('#090a0d');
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

// ================= НАВИГАЦИЯ ПО ПЛАНУ =================
function renderPlanNavigation() {
  const plan = getActivePlan();
  if (!plan) return;

  document.getElementById('workout-badge').textContent =
    plan.weeksCount > 1 ? `Нед ${state.activeWeek + 1}/${plan.weeksCount}` : 'Сегодня';
  document.getElementById('plan-title').textContent = plan.title;

  const weekContainer = document.getElementById('week-selector');
  if (plan.weeksCount <= 1) {
    weekContainer.classList.add('hidden');
  } else {
    weekContainer.classList.remove('hidden');
    weekContainer.innerHTML = plan.weeks.map((w, idx) => {
      const active = idx === state.activeWeek;
      return `
        <button onclick="selectWeek(${idx})"
          class="py-1.5 rounded-xl text-xs font-bold border transition ${active ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-950 text-zinc-400 border-zinc-800'}">
          Нед ${w.weekNumber}
        </button>
      `;
    }).join('');
  }

  const currentWeek = plan.weeks[state.activeWeek] || plan.weeks[0];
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

// ================= МОДАЛКА ТЕХНИКИ И ВИДЕО =================
function openExerciseModal(exIdx) {
  const ex = getCurrentExercises()[exIdx];
  if (!ex) return;
  const vis = getExerciseVisual(ex.name);

  document.getElementById('modal-ex-muscle').textContent = ex.muscle;
  document.getElementById('modal-ex-title').textContent = ex.name;
  document.getElementById('modal-ex-img-1').src = vis.img1;
  document.getElementById('modal-ex-img-2').src = vis.img2;
  document.getElementById('modal-ex-tip').textContent = vis.tip;
  document.getElementById('modal-ex-video-link').href = vis.videoSearchUrl;

  document.getElementById('exercise-modal').classList.remove('hidden');
  haptic('light');
}

function closeExerciseModal() {
  document.getElementById('exercise-modal').classList.add('hidden');
}

// ================= УПРАЖНЕНИЯ, ПОДХОДЫ И ОБРАТНАЯ СВЯЗЬ =================
function setExerciseFeedback(exIdx, level) {
  const ex = getCurrentExercises()[exIdx];
  if (!ex) return;
  ex.feedback = ex.feedback === level ? null : level;
  saveState();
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
    ex.feedback = null;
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

function addCustomExercise() {
  const name = prompt('Название упражнения:');
  if (!name || !name.trim()) return;
  const exercises = getCurrentExercises();
  exercises.push({
    id: `custom_${Date.now()}`,
    name: name.trim(),
    muscle: 'Своё упражнение',
    feedback: null,
    lastResult: 'Добавлено вручную',
    sets: [
      { weight: 20, reps: 10, done: false },
      { weight: 20, reps: 10, done: false },
      { weight: 20, reps: 10, done: false }
    ]
  });
  saveState();
  renderExercises();
  haptic('light');
}

function addSetToExercise(exIdx) {
  const exercises = getCurrentExercises();
  const sets = exercises[exIdx]?.sets;
  if (!sets) return;
  const last = sets[sets.length - 1] || { weight: 20, reps: 10 };
  sets.push({ weight: last.weight, reps: last.reps, done: false });
  saveState();
  renderExercises();
  haptic('light');
}

function renderExercises() {
  const container = document.getElementById('exercises-list');
  container.innerHTML = '';
  const exercises = getCurrentExercises();

  exercises.forEach((ex, exIdx) => {
    const vis = getExerciseVisual(ex.name);
    const card = document.createElement('div');
    card.className = 'bg-[#13161c] border border-zinc-800/90 rounded-2xl p-4 space-y-3 animate-msg';

    const setsHtml = ex.sets.map((s, sIdx) => `
      <div class="grid grid-cols-12 gap-2 items-center ${s.done ? 'opacity-55' : ''}">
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

    const fb = ex.feedback;
    card.innerHTML = `
      <div class="flex items-start justify-between gap-2.5">
        <div onclick="openExerciseModal(${exIdx})" class="flex items-center gap-3 min-w-0 cursor-pointer">
          <div class="relative shrink-0">
            <img src="${vis.img1}" alt="" class="w-12 h-12 rounded-xl object-cover bg-zinc-800 border border-zinc-700/60" />
            <span class="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-zinc-950 border border-zinc-700 text-[10px] flex items-center justify-center text-emerald-400">▶</span>
          </div>
          <div class="min-w-0">
            <span class="text-[11px] font-medium text-emerald-400">${ex.muscle}</span>
            <h2 class="text-sm font-bold text-white leading-snug truncate">${ex.name}</h2>
            <div class="text-[11px] text-zinc-500 mt-0.5 truncate">${ex.lastResult}</div>
          </div>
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

      <!-- Оценка сложности упражнения для ИИ-прогрессии -->
      <div class="pt-1 border-t border-zinc-800/70 flex items-center justify-between gap-2">
        <button onclick="addSetToExercise(${exIdx})" class="text-[11px] text-zinc-400 hover:text-zinc-200 font-medium">
          + Подход
        </button>
        <div class="flex items-center gap-1">
          <button onclick="setExerciseFeedback(${exIdx}, 'easy')"
            class="text-[10px] px-2 py-1 rounded-lg border font-semibold transition ${fb === 'easy' ? 'bg-sky-500/20 border-sky-400 text-sky-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
            Легко
          </button>
          <button onclick="setExerciseFeedback(${exIdx}, 'good')"
            class="text-[10px] px-2 py-1 rounded-lg border font-semibold transition ${fb === 'good' ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
            Норм
          </button>
          <button onclick="setExerciseFeedback(${exIdx}, 'hard')"
            class="text-[10px] px-2 py-1 rounded-lg border font-semibold transition ${fb === 'hard' ? 'bg-rose-500/20 border-rose-400 text-rose-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
            Тяжело
          </button>
        </div>
      </div>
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
  getCurrentExercises().forEach(ex => {
    ex.feedback = null;
    ex.sets.forEach(s => s.done = false);
  });
  stopTimer();
  saveState();
  renderExercises();
  setStatus('Подходы текущего дня сброшены');
  haptic('light');
}

// ================= ЗАВЕРШЕНИЕ ТРЕНИРОВКИ И АВТОПРОГРЕССИЯ ИИ =================
let selectedSessionRpe = 'good';

function openFinishModal() {
  const exercises = getCurrentExercises();
  let doneSets = 0;
  let totalTonnage = 0;

  exercises.forEach(ex => {
    ex.sets.forEach(s => {
      if (s.done) {
        doneSets++;
        totalTonnage += (Number(s.weight) || 0) * (Number(s.reps) || 0);
      }
    });
  });

  document.getElementById('finish-stats-summary').innerHTML = `
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Упражнений</div>
      <div class="text-xs font-bold text-white">${exercises.length}</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Подходов</div>
      <div class="text-xs font-bold text-emerald-400">${doneSets}</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Тоннаж</div>
      <div class="text-xs font-bold text-white">${Math.round(totalTonnage)} кг</div>
    </div>
  `;

  document.getElementById('finish-ai-status').textContent = '';
  selectSessionRpe('good');
  document.getElementById('finish-modal').classList.remove('hidden');
  haptic('medium');
}

function closeFinishModal() {
  document.getElementById('finish-modal').classList.add('hidden');
}

function selectSessionRpe(val) {
  selectedSessionRpe = val;
  document.querySelectorAll('.session-rpe-btn').forEach(btn => {
    const active = btn.dataset.val === val;
    btn.className = `session-rpe-btn py-2.5 rounded-xl border text-xs font-bold transition ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}`;
  });
}

async function completeWorkoutAndProgress(useAI) {
  const plan = getActivePlan();
  const currentWeek = plan.weeks[state.activeWeek];
  const currentDay = currentWeek.days[state.activeDay];
  const statusEl = document.getElementById('finish-ai-status');
  const aiBtn = document.getElementById('finish-apply-ai-btn');

  // Записываем в журнал истории
  let totalTonnage = 0;
  currentDay.exercises.forEach(ex => {
    ex.sets.forEach(s => {
      if (s.done) totalTonnage += (Number(s.weight) || 0) * (Number(s.reps) || 0);
    });
  });

  state.workoutHistory.unshift({
    id: `hist_${Date.now()}`,
    date: new Date().toLocaleDateString('ru-RU'),
    planTitle: plan.title,
    dayTitle: `Нед ${state.activeWeek + 1} · ${currentDay.dayName} (${currentDay.focus})`,
    tonnage: Math.round(totalTonnage),
    rpe: selectedSessionRpe
  });

  if (useAI && plan.weeksCount > 1 && state.activeWeek < plan.weeksCount - 1) {
    aiBtn.disabled = true;
    statusEl.className = 'text-[11px] text-center text-emerald-400 min-h-[16px]';
    statusEl.textContent = 'ИИ анализирует твои веса и оценки упражнений...';

    try {
      const nextWeek = plan.weeks[state.activeWeek + 1];
      const nextDay = nextWeek.days[state.activeDay];
      const summary = currentDay.exercises.map(ex => ({
        name: ex.name,
        doneWeight: ex.sets[0]?.weight || 20,
        doneReps: ex.sets[0]?.reps || 10,
        setsCount: ex.sets.length,
        feedback: ex.feedback || 'good'
      }));

      const parsed = await callAI([
        {
          role: 'system',
          content: 'Ты тренер по силовой прогрессии. На основе выполненной тренировки и оценок каждого упражнения (easy=легко, good=нормально, hard=тяжело) и общей усталости скорректируй веса/повторения/подходы на следующую неделю. Отвечай ТОЛЬКО валидным JSON: {"exercises":[{"name":"название","weight":25,"reps":10,"setsCount":3}]}'
        },
        {
          role: 'user',
          content: `Общая оценка тренировки: ${selectedSessionRpe}. Упражнения текущей недели: ${JSON.stringify(summary)}. План следующей недели: ${JSON.stringify(nextDay.exercises.map(e => e.name))}.`
        }
      ], 0.4);

      if (Array.isArray(parsed?.exercises)) {
        nextDay.exercises.forEach((ex, idx) => {
          const adj = parsed.exercises[idx];
          if (!adj) return;
          const newW = Number(adj.weight) || ex.sets[0]?.weight || 20;
          const newR = Number(adj.reps) || ex.sets[0]?.reps || 10;
          const newSets = Math.min(Math.max(Number(adj.setsCount) || ex.sets.length, 2), 6);
          const prevW = summary[idx]?.doneWeight || newW;
          const prevR = summary[idx]?.doneReps || newR;

          ex.lastResult = `Прошлый раз: ${prevW} кг × ${prevR} → Новая цель: ${newW} кг × ${newR}`;
          ex.sets = Array.from({ length: newSets }, () => ({ weight: newW, reps: newR, done: false }));
        });
      }

      setStatus('Следующая неделя адаптирована под твои результаты!');
    } catch (err) {
      setStatus(`Сохранено в журнал (автопересчёт: ${err.message})`, true);
    } finally {
      aiBtn.disabled = false;
    }
  } else {
    setStatus('Тренировка сохранена в журнал!');
  }

  saveState();
  closeFinishModal();
  renderAll();
  haptic('success');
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

// ================= УПРАВЛЕНИЕ ПЛАНАМИ, ИСТОРИЯ И ПРОФИЛЬ =================
function switchActivePlan(planId) {
  state.activePlanId = planId;
  state.activeWeek = 0;
  state.activeDay = 0;
  saveState();
  renderAll();
  switchTab('workout');
  haptic('medium');
}

function deletePlan(planId) {
  if (state.plans.length <= 1) return;
  state.plans = state.plans.filter(p => p.id !== planId);
  if (state.activePlanId === planId) {
    state.activePlanId = state.plans[0].id;
    state.activeWeek = 0;
    state.activeDay = 0;
  }
  saveState();
  renderAll();
  haptic('light');
}

function renderSettings() {
  document.getElementById('plans-count-badge').textContent = `Всего: ${state.plans.length}`;
  const plansContainer = document.getElementById('saved-plans-list');
  plansContainer.innerHTML = state.plans.map(p => {
    const isActive = p.id === state.activePlanId;
    return `
      <div class="p-3 rounded-xl border flex items-center justify-between gap-2 ${isActive ? 'bg-emerald-500/10 border-emerald-500/50' : 'bg-zinc-950 border-zinc-800'}">
        <div onclick="switchActivePlan('${p.id}')" class="flex-1 cursor-pointer min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold text-white truncate">${p.title}</span>
            ${isActive ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500 text-zinc-950 font-bold shrink-0">Активен</span>' : ''}
          </div>
          <div class="text-[11px] text-zinc-400 mt-0.5">
            ${p.weeksCount > 1 ? `${p.weeksCount} нед.` : 'Разовая'} · Создан ${p.createdAt || 'сегодня'}
          </div>
        </div>
        ${state.plans.length > 1 ? `
          <button onclick="deletePlan('${p.id}')" class="text-xs text-zinc-500 hover:text-rose-400 px-2 py-1">✕</button>
        ` : ''}
      </div>
    `;
  }).join('');

  // Журнал тренировок
  document.getElementById('history-count-badge').textContent = `${state.workoutHistory.length} сессий`;
  const histContainer = document.getElementById('workout-history-list');
  if (state.workoutHistory.length === 0) {
    histContainer.innerHTML = '<div class="text-xs text-zinc-500">Заверши тренировку, чтобы здесь появилась история и тоннаж.</div>';
  } else {
    const rpeLabels = { easy: 'Легко', good: 'Норм', hard: 'Тяжело' };
    histContainer.innerHTML = state.workoutHistory.slice(0, 5).map(h => `
      <div class="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between">
        <div>
          <div class="text-xs font-bold text-white">${h.dayTitle}</div>
          <div class="text-[10px] text-zinc-400">${h.date} · Тоннаж: ${h.tonnage} кг</div>
        </div>
        <span class="text-[10px] px-2 py-0.5 rounded-lg bg-zinc-900 border border-zinc-800 text-emerald-400 font-semibold">
          ${rpeLabels[h.rpe] || 'Норм'}
        </span>
      </div>
    `).join('');
  }

  const mainGoal = GOAL_ITEMS.find(g => g.id === state.profile.goals?.[0])?.label || 'Набор мышц';
  document.getElementById('profile-summary').innerHTML = `
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Вес / Цель</div>
      <div class="text-xs font-bold text-white">${state.profile.weight} → ${state.profile.targetWeight} кг</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Приоритет</div>
      <div class="text-xs font-bold text-emerald-400 truncate">${mainGoal}</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Сессия</div>
      <div class="text-xs font-bold text-white">${state.profile.duration} мин</div>
    </div>
  `;

  document.querySelectorAll('.rest-preset').forEach(btn => {
    const active = Number(btn.dataset.sec) === state.defaultRest;
    btn.className = `rest-preset py-2 rounded-xl border text-sm font-medium ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-300'}`;
  });
}

function setDefaultRest(sec) {
  state.defaultRest = sec;
  saveState();
  renderSettings();
  haptic('light');
}

function switchTab(tab) {
  document.getElementById('tab-workout').classList.toggle('hidden', tab !== 'workout');
  document.getElementById('tab-coach').classList.toggle('hidden', tab !== 'coach');
  document.getElementById('tab-settings').classList.toggle('hidden', tab !== 'settings');

  document.getElementById('nav-workout').className = `flex flex-col items-center justify-center text-xs font-semibold ${tab === 'workout' ? 'text-emerald-400' : 'text-zinc-500'}`;
  document.getElementById('nav-coach').className = `flex flex-col items-center justify-center text-xs font-semibold ${tab === 'coach' ? 'text-emerald-400' : 'text-zinc-500'}`;
  document.getElementById('nav-settings').className = `flex flex-col items-center justify-center text-xs font-semibold ${tab === 'settings' ? 'text-emerald-400' : 'text-zinc-500'}`;

  if (tab === 'coach') renderCoachChat();
  haptic('light');
}

function renderAll() {
  renderPlanNavigation();
  renderExercises();
  renderSettings();
}

if (!state.onboarded) {
  openOnboarding(false, 'mode');
} else {
  renderAll();
}