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

function getCurrentDayObj() {
  const plan = getActivePlan();
  const week = plan?.weeks?.[state.activeWeek] || plan?.weeks?.[0];
  return week?.days?.[state.activeDay] || week?.days?.[0];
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
    const doneMark = d.completed ? '✓ ' : '';
    return `
      <button onclick="selectDay(${idx})"
        class="shrink-0 px-3 py-2 rounded-xl text-xs font-semibold border transition ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
        ${doneMark}${d.dayName} · ${d.focus}
      </button>
    `;
  }).join('');

  const activeDayObj = currentWeek.days[state.activeDay];
  document.getElementById('plan-subtitle').textContent = activeDayObj
    ? `${activeDayObj.focus}${activeDayObj.completed ? ' · Завершено' : ''}`
    : '';

  const topActions = document.getElementById('workout-top-actions');
  if (topActions) {
    topActions.classList.toggle('hidden', Boolean(activeDayObj?.completed));
  }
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

// ================= МОДАЛКА ТЕХНИКИ, ВИДЕО И ПОЛНОЭКРАННОГО ЗУМА ФОТО =================
let activeModalVisual = null;

function openExerciseModal(exIdx) {
  const ex = getCurrentExercises()[exIdx];
  if (!ex) return;
  const exType = detectExerciseType(ex.name, ex.type);
  const vis = getExerciseVisual(ex.name, ex.enName, exType);
  activeModalVisual = { ...vis, title: ex.name };

  document.getElementById('modal-ex-muscle').textContent = sanitizeMuscleLabel(ex.muscle);
  document.getElementById('modal-ex-title').textContent = ex.name;
  document.getElementById('modal-ex-img-1').src = vis.img1;
  document.getElementById('modal-ex-img-2').src = vis.img2;
  document.getElementById('modal-ex-video-link').href = vis.videoSearchUrl;

  document.getElementById('modal-ex-details').innerHTML = `
    <div>
      <span class="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">1. Исходное положение</span>
      <p class="mt-0.5 text-zinc-200 leading-relaxed">${vis.guide.setup}</p>
    </div>
    <div class="pt-1.5 border-t border-zinc-800/80">
      <span class="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">2. Выполнение</span>
      <p class="mt-0.5 text-zinc-200 leading-relaxed">${vis.guide.execution}</p>
    </div>
    <div class="pt-1.5 border-t border-zinc-800/80">
      <span class="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">3. Дыхание и контроль</span>
      <p class="mt-0.5 text-zinc-300 leading-relaxed">${vis.guide.breathing}</p>
    </div>
  `;

  document.getElementById('exercise-modal').classList.remove('hidden');
  haptic('light');
}

function closeExerciseModal() {
  document.getElementById('exercise-modal').classList.add('hidden');
}

function openImageZoom(frameIdx) {
  if (!activeModalVisual) return;
  switchZoomFrame(frameIdx);
  document.getElementById('image-zoom-modal').classList.remove('hidden');
  haptic('light');
}

function switchZoomFrame(frameIdx) {
  if (!activeModalVisual) return;
  const isFirst = frameIdx === 0;
  document.getElementById('zoom-img').src = isFirst ? activeModalVisual.img1 : activeModalVisual.img2;
  document.getElementById('zoom-caption').textContent = `${activeModalVisual.title} · ${isFirst ? 'Фаза 1 (Старт)' : 'Фаза 2 (Пик)'}`;

  document.getElementById('zoom-btn-0').className = `py-2.5 rounded-xl text-xs font-bold border ${isFirst ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-900 text-zinc-300 border-zinc-800'}`;
  document.getElementById('zoom-btn-1').className = `py-2.5 rounded-xl text-xs font-bold border ${!isFirst ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-900 text-zinc-300 border-zinc-800'}`;
}

function closeImageZoom() {
  document.getElementById('image-zoom-modal').classList.add('hidden');
}

// ================= УПРАЖНЕНИЯ, ПОДХОДЫ И ОБРАТНАЯ СВЯЗЬ =================
function setExerciseFeedback(exIdx, level) {
  if (getCurrentDayObj()?.completed) return;
  const ex = getCurrentExercises()[exIdx];
  if (!ex) return;
  ex.feedback = ex.feedback === level ? null : level;
  saveState();
  renderExercises();
  haptic('light');
}

async function swapExercise(exIdx) {
  if (getCurrentDayObj()?.completed) return;
  const exercises = getCurrentExercises();
  const ex = exercises[exIdx];
  if (!ex) return;

  setStatus(`Ищу замену для «${ex.name}»...`);
  try {
    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты фитнес-тренер. Отвечай ТОЛЬКО валидным JSON вида {"name":"новое упражнение на русском","enName":"Exact English Exercise Name","type":"strength","muscle":"группа мышц","weight":20,"reps":10}. Если упражнение со своим весом или кардио — ставь weight: 0.'
      },
      {
        role: 'user',
        content: `Тренажер занят: "${ex.name}" (${ex.muscle}). Предложи 1 эффективный аналог на ту же мышечную группу с учетом оборудования: ${state.profile.equipment.join(', ')}. Ограничения: ${state.profile.injuries || 'нет'}.`
      }
    ]);

    if (!parsed?.name) throw new Error('Не удалось получить аналог');

    const exType = detectExerciseType(parsed.name, parsed.type);
    const w = exType === 'strength' ? Math.max(Number(parsed.weight) || 0, 0) : 0;
    const r = Number(parsed.reps) || (exType === 'cardio' ? 15 : 10);
    ex.name = String(parsed.name);
    ex.enName = String(parsed.enName || '');
    ex.type = exType;
    ex.muscle = sanitizeMuscleLabel(parsed.muscle || ex.muscle);
    ex.feedback = null;
    ex.lastResult = exType === 'cardio'
      ? `Замена ИИ: ${r} мин`
      : (w > 0 ? `Замена ИИ: ${w} кг × ${r}` : `Замена ИИ: свой вес × ${r}`);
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
  if (getCurrentDayObj()?.completed) return;
  const name = prompt('Название упражнения:');
  if (!name || !name.trim()) return;
  const exType = detectExerciseType(name.trim());
  const exercises = getCurrentExercises();
  exercises.push({
    id: `custom_${Date.now()}`,
    name: name.trim(),
    enName: '',
    type: exType,
    muscle: exType === 'cardio' ? 'Кардио' : 'Своё упражнение',
    feedback: null,
    lastResult: 'Добавлено вручную',
    sets: exType === 'cardio'
      ? [{ weight: 0, reps: 15, done: false }]
      : [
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
  if (getCurrentDayObj()?.completed) return;
  const exercises = getCurrentExercises();
  const sets = exercises[exIdx]?.sets;
  if (!sets) return;
  const last = sets[sets.length - 1] || { weight: 0, reps: 10 };
  sets.push({ weight: last.weight, reps: last.reps, done: false });
  saveState();
  renderExercises();
  haptic('light');
}

function renderExercises() {
  const container = document.getElementById('exercises-list');
  container.innerHTML = '';
  const dayObj = getCurrentDayObj();
  const isLocked = Boolean(dayObj?.completed);
  const exercises = getCurrentExercises();

  exercises.forEach((ex, exIdx) => {
    const exType = detectExerciseType(ex.name, ex.type);
    const vis = getExerciseVisual(ex.name, ex.enName, exType);
    const muscleText = sanitizeMuscleLabel(ex.muscle);

    // Очищаем ошибочные старые подписи вроде "20 кг × 20" на кардио
    let subtitleText = ex.lastResult || '';
    if (exType === 'cardio' && subtitleText.includes('кг')) {
      subtitleText = `Интервальное кардио · ${ex.sets[0]?.reps || 15} мин`;
    }

    const card = document.createElement('div');
    card.className = `bg-[#13161c] border border-zinc-800/90 rounded-2xl p-4 space-y-3 animate-msg ${isLocked ? 'opacity-85' : ''}`;

    const col1Label = exType === 'cardio' ? 'СЕГМЕНТ' : 'СЕТ';
    const col2Label = exType === 'cardio' ? 'УРОВЕНЬ' : exType === 'plank' ? 'ТИП' : 'ВЕС (КГ)';
    const col3Label = exType === 'cardio' ? 'МИНУТЫ' : exType === 'plank' ? 'СЕКУНДЫ' : 'ПОВТОРЫ';

    const setsHtml = ex.sets.map((s, sIdx) => {
      let middleInput = '';
      if (exType === 'plank') {
        middleInput = `<div class="w-full bg-zinc-950/60 border border-zinc-800/70 rounded-xl py-2 text-center text-xs font-semibold text-zinc-400">Статика</div>`;
      } else if (exType === 'cardio') {
        middleInput = `<div class="w-full bg-zinc-950/60 border border-zinc-800/70 rounded-xl py-2 text-center text-xs font-semibold text-emerald-400">Интервалы</div>`;
      } else {
        middleInput = `<input type="number" step="0.5" value="${s.weight}" ${isLocked ? 'disabled' : ''}
          onchange="updateSet(${exIdx}, ${sIdx}, 'weight', this.value)"
          class="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-2 text-center text-sm font-semibold text-white focus:border-emerald-500 outline-none disabled:opacity-60" />`;
      }

      return `
        <div class="grid grid-cols-12 gap-2 items-center ${s.done ? 'opacity-65' : ''}">
          <div class="col-span-2 text-xs font-bold text-zinc-400 text-center">#${sIdx + 1}</div>
          <div class="col-span-4">${middleInput}</div>
          <div class="col-span-4">
            <input type="number" value="${s.reps}" ${isLocked ? 'disabled' : ''}
              onchange="updateSet(${exIdx}, ${sIdx}, 'reps', this.value)"
              class="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-2 text-center text-sm font-semibold text-white focus:border-emerald-500 outline-none disabled:opacity-60" />
          </div>
          <div class="col-span-2 flex justify-center">
            <button onclick="toggleSet(${exIdx}, ${sIdx})" ${isLocked ? 'disabled' : ''}
              class="w-9 h-9 rounded-xl flex items-center justify-center font-bold transition ${s.done ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'} disabled:cursor-default">
              ✓
            </button>
          </div>
        </div>
      `;
    }).join('');

    const fb = ex.feedback;
    card.innerHTML = `
      <div class="flex items-start justify-between gap-2.5">
        <div onclick="openExerciseModal(${exIdx})" class="flex items-center gap-3 min-w-0 cursor-pointer">
          <div class="relative shrink-0">
            <img src="${vis.img1}" alt="" class="w-12 h-12 rounded-xl object-cover bg-zinc-800 border border-zinc-700/60" />
            <span class="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-zinc-950 border border-zinc-700 text-[10px] flex items-center justify-center text-emerald-400">▶</span>
          </div>
          <div class="min-w-0">
            <span class="text-[11px] font-medium text-emerald-400">${muscleText}</span>
            <h2 class="text-sm font-bold text-white leading-snug truncate">${ex.name}</h2>
            <div class="text-[11px] text-zinc-500 mt-0.5 truncate">${subtitleText}</div>
          </div>
        </div>
        ${!isLocked ? `
          <button onclick="swapExercise(${exIdx})" class="shrink-0 text-[11px] px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium">
            Занят ↻
          </button>
        ` : ''}
      </div>

      <div class="grid grid-cols-12 gap-2 text-[10px] uppercase tracking-wider text-zinc-500 text-center pt-1">
        <div class="col-span-2">${col1Label}</div>
        <div class="col-span-4">${col2Label}</div>
        <div class="col-span-4">${col3Label}</div>
        <div class="col-span-2">Готово</div>
      </div>

      <div class="space-y-2">${setsHtml}</div>

      <div class="pt-1 border-t border-zinc-800/70 flex items-center justify-between gap-2">
        ${!isLocked ? `
          <button onclick="addSetToExercise(${exIdx})" class="text-[11px] text-zinc-400 hover:text-zinc-200 font-medium">
            + Подход
          </button>
        ` : '<span class="text-[10px] text-zinc-500">Зафиксировано</span>'}
        <div class="flex items-center gap-1">
          <button onclick="setExerciseFeedback(${exIdx}, 'easy')" ${isLocked ? 'disabled' : ''}
            class="text-[10px] px-2 py-1 rounded-lg border font-semibold transition ${fb === 'easy' ? 'bg-sky-500/20 border-sky-400 text-sky-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
            Легко
          </button>
          <button onclick="setExerciseFeedback(${exIdx}, 'good')" ${isLocked ? 'disabled' : ''}
            class="text-[10px] px-2 py-1 rounded-lg border font-semibold transition ${fb === 'good' ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
            Норм
          </button>
          <button onclick="setExerciseFeedback(${exIdx}, 'hard')" ${isLocked ? 'disabled' : ''}
            class="text-[10px] px-2 py-1 rounded-lg border font-semibold transition ${fb === 'hard' ? 'bg-rose-500/20 border-rose-400 text-rose-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
            Тяжело
          </button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });

  renderBottomWorkoutFooter(dayObj);
}

function renderBottomWorkoutFooter(dayObj) {
  const box = document.getElementById('finish-workout-box');
  if (!box) return;

  if (!dayObj?.completed) {
    box.innerHTML = `
      <button onclick="openFinishModal()" class="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black tracking-wide shadow-lg shadow-emerald-950/30 transition">
        🏁 Завершить тренировку и обновить прогрессию
      </button>
    `;
    return;
  }

  const sum = dayObj.summary || {};
  const rpeLabels = { easy: '😎 Легко', good: '🔥 В самый раз', hard: '🥵 Тяжело' };
  box.innerHTML = `
    <div class="bg-[#13161c] border border-emerald-500/40 rounded-2xl p-4 space-y-3 animate-msg">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="w-6 h-6 rounded-full bg-emerald-500 text-zinc-950 font-black text-xs flex items-center justify-center">✓</span>
          <div>
            <div class="text-xs font-bold text-white">Тренировка завершена</div>
            <div class="text-[10px] text-zinc-400">${sum.date || 'Сегодня'} · Записано в журнал</div>
          </div>
        </div>
        <span class="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold">
          ${rpeLabels[sum.rpe] || '🔥 В самый раз'}
        </span>
      </div>

      <div class="grid grid-cols-3 gap-2 text-center">
        <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
          <div class="text-[10px] text-zinc-500">Подходов</div>
          <div class="text-xs font-bold text-white">${sum.doneSets || 0}</div>
        </div>
        <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
          <div class="text-[10px] text-zinc-500">Тоннаж</div>
          <div class="text-xs font-bold text-emerald-400">${sum.tonnage || 0} кг</div>
        </div>
        <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
          <div class="text-[10px] text-zinc-500">Сожжено</div>
          <div class="text-xs font-bold text-amber-400">~${sum.calories || 0} ккал</div>
        </div>
      </div>

      ${sum.note ? `<div class="text-[11px] text-zinc-300 bg-zinc-950/80 border border-zinc-800 rounded-xl p-2.5">💬 Твой отзыв: ${sum.note}</div>` : ''}

      <button onclick="reopenCompletedDay()" class="w-full py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-400 hover:text-zinc-200 font-medium">
        ↻ Сбросить и пройти этот день заново
      </button>
    </div>
  `;
}

function reopenCompletedDay() {
  const dayObj = getCurrentDayObj();
  if (!dayObj) return;
  dayObj.completed = false;
  dayObj.summary = null;
  dayObj.exercises.forEach(ex => {
    ex.feedback = null;
    ex.sets.forEach(s => s.done = false);
  });
  saveState();
  renderAll();
  haptic('light');
}

function updateSet(exIdx, sIdx, field, val) {
  if (getCurrentDayObj()?.completed) return;
  getCurrentExercises()[exIdx].sets[sIdx][field] = Number(val);
  saveState();
}

function toggleSet(exIdx, sIdx) {
  if (getCurrentDayObj()?.completed) return;
  const set = getCurrentExercises()[exIdx].sets[sIdx];
  set.done = !set.done;
  haptic(set.done ? 'medium' : 'light');
  if (set.done) startTimer(state.defaultRest);
  saveState();
  renderExercises();
}

function resetWorkout() {
  if (getCurrentDayObj()?.completed) return;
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

// ================= РАСЧЁТ СТАТИСТИКИ, ОПРОС И АДАПТАЦИЯ СЛЕДУЮЩИХ ТРЕНИРОВОК =================
let selectedSessionRpe = 'good';
let dislikedExercisesSet = new Set();

function calcWorkoutMetrics(exercises) {
  const bodyWeight = Number(state.profile.weight) || 80;
  let doneSets = 0;
  let totalTonnage = 0;
  let cardioMinutes = 0;

  exercises.forEach(ex => {
    const exType = detectExerciseType(ex.name, ex.type);
    ex.sets.forEach(s => {
      if (s.done) {
        doneSets++;
        if (exType === 'cardio') {
          cardioMinutes += Number(s.reps) || 10;
        } else if (exType === 'strength') {
          totalTonnage += (Number(s.weight) || 0) * (Number(s.reps) || 0);
        }
      }
    });
  });

  const strengthSets = Math.max(doneSets - (cardioMinutes > 0 ? 1 : 0), 0);
  const strengthHours = (strengthSets * 2.5) / 60;
  const strengthKcal = 5.5 * bodyWeight * strengthHours;
  const cardioKcal = 9.0 * bodyWeight * (cardioMinutes / 60);
  const calories = Math.round(strengthKcal + cardioKcal);

  return {
    doneSets,
    tonnage: Math.round(totalTonnage),
    calories
  };
}

function openFinishModal() {
  const exercises = getCurrentExercises();
  const metrics = calcWorkoutMetrics(exercises);
  dislikedExercisesSet = new Set();

  document.getElementById('finish-stats-summary').innerHTML = `
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Подходов</div>
      <div class="text-xs font-bold text-white">${metrics.doneSets}</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Тоннаж</div>
      <div class="text-xs font-bold text-emerald-400">${metrics.tonnage} кг</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Расход</div>
      <div class="text-xs font-bold text-amber-400">~${metrics.calories} ккал</div>
    </div>
  `;

  renderDislikeChips();
  document.getElementById('finish-note-input').value = '';
  document.getElementById('finish-ai-status').textContent = '';
  selectSessionRpe('good');
  document.getElementById('finish-modal').classList.remove('hidden');
  haptic('medium');
}

function renderDislikeChips() {
  const exercises = getCurrentExercises();
  const box = document.getElementById('finish-dislike-chips');
  if (!box) return;
  box.innerHTML = exercises.map(ex => {
    const active = dislikedExercisesSet.has(ex.name);
    return `
      <button type="button" onclick="toggleDislikeExercise('${ex.name.replace(/'/g, "\\'")}')"
        class="text-[11px] px-2.5 py-1.5 rounded-xl border transition ${active ? 'bg-rose-500/20 border-rose-400 text-rose-300 font-semibold' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
        ${active ? '✕ ' : ''}${ex.name}
      </button>
    `;
  }).join('');
}

function toggleDislikeExercise(name) {
  if (dislikedExercisesSet.has(name)) dislikedExercisesSet.delete(name);
  else dislikedExercisesSet.add(name);
  renderDislikeChips();
  haptic('light');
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
  if (currentDay.completed) return;

  const statusEl = document.getElementById('finish-ai-status');
  const aiBtn = document.getElementById('finish-apply-ai-btn');
  const metrics = calcWorkoutMetrics(currentDay.exercises);
  const dateStr = new Date().toLocaleDateString('ru-RU');
  const userNote = document.getElementById('finish-note-input')?.value.trim() || '';
  const dislikedList = Array.from(dislikedExercisesSet);

  const detailedExercises = currentDay.exercises.map(ex => {
    const exType = detectExerciseType(ex.name, ex.type);
    const doneSetsList = ex.sets.filter(s => s.done);
    const workingSets = doneSetsList.length > 0 ? doneSetsList : ex.sets;
    return {
      name: ex.name,
      muscle: sanitizeMuscleLabel(ex.muscle),
      type: exType,
      weight: workingSets[0]?.weight ?? 0,
      reps: workingSets[0]?.reps || 10,
      setsCount: workingSets.length,
      setsDetail: workingSets.map(s => ({ weight: s.weight, reps: s.reps })),
      feedback: ex.feedback || 'good',
      disliked: dislikedList.includes(ex.name)
    };
  });

  currentDay.completed = true;
  currentDay.summary = {
    date: dateStr,
    doneSets: metrics.doneSets,
    tonnage: metrics.tonnage,
    calories: metrics.calories,
    rpe: selectedSessionRpe,
    note: userNote
  };

  state.workoutHistory.unshift({
    id: `hist_${Date.now()}`,
    date: dateStr,
    planTitle: plan.title,
    dayTitle: `Нед ${state.activeWeek + 1} · ${currentDay.dayName} (${currentDay.focus})`,
    doneSets: metrics.doneSets,
    tonnage: metrics.tonnage,
    calories: metrics.calories,
    rpe: selectedSessionRpe,
    note: userNote,
    exercises: detailedExercises
  });

  // Адаптируем и следующую тренировку этой же недели (если есть), и следующую неделю
  if (useAI) {
    aiBtn.disabled = true;
    statusEl.className = 'text-[11px] text-center text-emerald-400 min-h-[16px]';
    statusEl.textContent = 'ИИ пересчитывает веса и замены под следующие тренировки...';

    try {
      const nextSameWeekDay = currentWeek.days[state.activeDay + 1] || null;
      const nextWeekDay = plan.weeks[state.activeWeek + 1]?.days?.[state.activeDay] || null;

      const summary = detailedExercises.map(ex => ({
        name: ex.name,
        type: ex.type,
        doneWeight: ex.weight,
        doneReps: ex.reps,
        setsCount: ex.setsCount,
        feedback: ex.feedback,
        replaceRequested: ex.disliked
      }));

      const parsed = await callAI([
        {
          role: 'system',
          content: `Ты тренер по силовой прогрессии. Проанализируй завершённую тренировку: оценки упражнений (easy=легко -> подними вес/повторы; good=нормально -> небольшой шаг прогрессии; hard=тяжело -> оставь или снизь), флаг replaceRequested=true (замени это упражнение на аналог) и заметку ученика.
Отвечай ТОЛЬКО валидным JSON:
{
  "nextWeekExercises": [{"name":"Название на русском","enName":"Exact English Exercise Name","type":"strength","muscle":"Мышца","weight":25,"reps":10,"setsCount":3}],
  "nextDayTip": "короткий совет для следующей тренировки"
}
Для кардио и упражнений со своим весом ставь weight: 0.`
        },
        {
          role: 'user',
          content: `Оценка тренировки: ${selectedSessionRpe}. Заметка: "${userNote || 'нет'}". Выполненные упражнения: ${JSON.stringify(summary)}. Оборудование: ${state.profile.equipment.join(', ')}. Травмы: ${state.profile.injuries || 'нет'}.`
        }
      ], 0.4);

      if (nextWeekDay && Array.isArray(parsed?.nextWeekExercises) && parsed.nextWeekExercises.length > 0) {
        nextWeekDay.exercises = parsed.nextWeekExercises.map((adj, idx) => {
          const exType = detectExerciseType(adj.name, adj.type);
          const newW = exType === 'strength' ? Math.max(Number(adj.weight) || 0, 0) : 0;
          const newR = Number(adj.reps) || (exType === 'cardio' ? 15 : 10);
          const newSets = exType === 'cardio' ? 1 : Math.min(Math.max(Number(adj.setsCount) || 3, 2), 6);
          const prev = summary[idx];

          const label = exType === 'cardio'
            ? `Адаптация ИИ: ${newR} мин`
            : (newW > 0
              ? `Прошлый раз: ${prev?.doneWeight ?? newW} кг × ${prev?.doneReps ?? newR} → Цель: ${newW} кг × ${newR}`
              : `Адаптация ИИ: свой вес × ${newR}`);

          return {
            id: `prog_${Date.now()}_${idx}`,
            name: String(adj.name || 'Упражнение'),
            enName: String(adj.enName || ''),
            type: exType,
            muscle: sanitizeMuscleLabel(adj.muscle || 'Мышцы'),
            feedback: null,
            lastResult: label,
            sets: Array.from({ length: newSets }, () => ({ weight: newW, reps: newR, done: false }))
          };
        });
      }

      // Если в текущей неделе есть следующая тренировка и пользователь отметил нелюбимые упражнения — заменяем их и там
      if (nextSameWeekDay && dislikedList.length > 0) {
        nextSameWeekDay.exercises.forEach(ex => {
          if (dislikedList.includes(ex.name)) {
            const replacement = parsed?.nextWeekExercises?.find(r => !dislikedList.includes(r.name));
            if (replacement) {
              ex.name = String(replacement.name);
              ex.enName = String(replacement.enName || '');
              ex.lastResult = 'Заменено по итогам прошлой тренировки';
            }
          }
        });
      }

      setStatus(parsed?.nextDayTip ? `ИИ: ${parsed.nextDayTip}` : 'Следующие тренировки адаптированы под твой результат!');
    } catch (err) {
      setStatus(`Сохранено в журнал (автопересчёт: ${err.message})`, true);
    } finally {
      aiBtn.disabled = false;
    }
  } else {
    setStatus('Тренировка завершена и сохранена в журнал!');
  }

  stopTimer();
  saveState();
  closeFinishModal();
  renderAll();
  haptic('success');
}

// ================= МОДАЛКА СВОДКИ ИЗ ЖУРНАЛА =================
function openHistoryDetailModal(histIdx) {
  const item = state.workoutHistory[histIdx];
  if (!item) return;

  const rpeLabels = { easy: '😎 Легко', good: '🔥 В самый раз', hard: '🥵 Тяжело' };
  const fbLabels = { easy: 'Легко', good: 'Норм', hard: 'Тяжело' };

  document.getElementById('hd-date').textContent = `${item.date} · ${rpeLabels[item.rpe] || '🔥 В самый раз'}`;
  document.getElementById('hd-title').textContent = item.dayTitle;
  document.getElementById('hd-plan').textContent = `Программа: ${item.planTitle}`;

  document.getElementById('hd-metrics').innerHTML = `
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Подходов</div>
      <div class="text-xs font-bold text-white">${item.doneSets || item.exercises?.length || 0}</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Тоннаж</div>
      <div class="text-xs font-bold text-emerald-400">${item.tonnage || 0} кг</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Сожжено</div>
      <div class="text-xs font-bold text-amber-400">~${item.calories || 0} ккал</div>
    </div>
  `;

  const exList = document.getElementById('hd-exercises');
  if (!Array.isArray(item.exercises) || item.exercises.length === 0) {
    exList.innerHTML = '<div class="text-xs text-zinc-500">Детали упражнений доступны для новых тренировок.</div>';
  } else {
    exList.innerHTML = item.exercises.map(ex => {
      const exType = detectExerciseType(ex.name, ex.type);
      const setsText = Array.isArray(ex.setsDetail) && ex.setsDetail.length > 0
        ? ex.setsDetail.map(s => exType === 'cardio' ? `${s.reps} мин` : exType === 'plank' ? `${s.reps} сек` : (s.weight > 0 ? `${s.weight}×${s.reps}` : `${s.reps} повт`)).join(' · ')
        : (exType === 'cardio' ? `${ex.reps} мин` : `${ex.setsCount} × ${ex.reps}`);

      return `
        <div class="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${ex.name}</div>
            <div class="text-[11px] text-zinc-400 mt-0.5">${setsText}</div>
          </div>
          <span class="shrink-0 text-[10px] px-2 py-0.5 rounded-lg bg-zinc-900 border border-zinc-800 text-emerald-400 font-semibold">
            ${fbLabels[ex.feedback] || 'Норм'}
          </span>
        </div>
      `;
    }).join('');
  }

  document.getElementById('history-detail-modal').classList.remove('hidden');
  haptic('light');
}

function closeHistoryDetailModal() {
  document.getElementById('history-detail-modal').classList.add('hidden');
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

  document.getElementById('history-count-badge').textContent = `${state.workoutHistory.length} сессий`;
  const histContainer = document.getElementById('workout-history-list');
  if (state.workoutHistory.length === 0) {
    histContainer.innerHTML = '<div class="text-xs text-zinc-500">Заверши тренировку, чтобы здесь появилась история, тоннаж и ккал.</div>';
  } else {
    const rpeLabels = { easy: 'Легко', good: 'Норм', hard: 'Тяжело' };
    histContainer.innerHTML = state.workoutHistory.slice(0, 10).map((h, idx) => `
      <div onclick="openHistoryDetailModal(${idx})" class="p-3 rounded-xl bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 flex items-center justify-between cursor-pointer transition">
        <div class="min-w-0 pr-2">
          <div class="text-xs font-bold text-white truncate">${h.dayTitle}</div>
          <div class="text-[10px] text-zinc-400 mt-0.5">${h.date} · Тоннаж: ${h.tonnage || 0} кг · ~${h.calories || 0} ккал</div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <span class="text-[10px] px-2 py-0.5 rounded-lg bg-zinc-900 border border-zinc-800 text-emerald-400 font-semibold">
            ${rpeLabels[h.rpe] || 'Норм'}
          </span>
          <span class="text-zinc-500 text-xs">›</span>
        </div>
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