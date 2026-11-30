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
  el.textContent = text;
  el.className = `text-[11px] min-h-[16px] ${isError ? 'text-rose-400' : 'text-zinc-400'}`;
}

async function generateWorkoutWithAI() {
  const promptText = document.getElementById('ai-prompt-input').value.trim() || 'Тренировка всего тела для тренажерного зала, 4 упражнения';
  const btn = document.getElementById('generate-ai-btn');
  btn.disabled = true;
  btn.textContent = '...';
  setStatus('ИИ собирает тренировку под твой зал...');

  try {
    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты фитнес-тренер для тренажерного зала. Отвечай ТОЛЬКО валидным JSON без markdown-пояснений. Формат: {"exercises":[{"name":"название на русском","muscle":"группа мышц","weight":20,"reps":10,"setsCount":3}]}.'
      },
      {
        role: 'user',
        content: `Запрос: ${promptText}. Цель: ${state.goal}. Доступное оборудование: ${state.equipment.join(', ')}. Подбери реалистичные стартовые веса в кг и повторения.`
      }
    ]);

    const list = Array.isArray(parsed) ? parsed : parsed.exercises;
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('ИИ вернул пустой список упражнений');
    }

    state.exercises = list.map((item, idx) => {
      const setsCount = Math.min(Math.max(Number(item.setsCount) || 3, 1), 6);
      const w = Number(item.weight) || 20;
      const r = Number(item.reps) || 10;
      return {
        id: `ai_${Date.now()}_${idx}`,
        name: String(item.name || 'Упражнение'),
        muscle: String(item.muscle || 'Мышцы'),
        lastResult: `План ИИ: ${w} кг × ${r}`,
        sets: Array.from({ length: setsCount }, () => ({ weight: w, reps: r, done: false }))
      };
    });

    saveState();
    renderExercises();
    setStatus(`Готово! Загружено упражнений: ${state.exercises.length}`);
    haptic('success');
  } catch (err) {
    setStatus(err.message, true);
    haptic('light');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Собрать';
  }
}

async function swapExercise(exIdx) {
  const ex = state.exercises[exIdx];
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
        content: `Тренажер занят: "${ex.name}" (${ex.muscle}). Предложи 1 эффективный аналог на ту же мышечную группу с учетом оборудования: ${state.equipment.join(', ')}.`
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

  state.exercises.forEach((ex, exIdx) => {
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
  state.exercises[exIdx].sets[sIdx][field] = Number(val);
  saveState();
}

function toggleSet(exIdx, sIdx) {
  const set = state.exercises[exIdx].sets[sIdx];
  set.done = !set.done;
  haptic(set.done ? 'medium' : 'light');
  if (set.done) startTimer(state.defaultRest);
  saveState();
  renderExercises();
}

function resetWorkout() {
  state.exercises.forEach(ex => ex.sets.forEach(s => s.done = false));
  stopTimer();
  saveState();
  renderExercises();
  setStatus('Подходы сброшены');
  haptic('light');
}

// Таймер отдыха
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

// Настройки профиля и зала
function renderSettings() {
  document.getElementById('goal-select').value = state.goal;

  document.querySelectorAll('.rest-preset').forEach(btn => {
    const active = Number(btn.dataset.sec) === state.defaultRest;
    btn.className = `rest-preset py-2 rounded-xl border text-sm font-medium ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-300'}`;
  });

  const eqContainer = document.getElementById('equipment-list');
  eqContainer.innerHTML = EQUIPMENT_OPTIONS.map(item => {
    const checked = state.equipment.includes(item);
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

function saveProfile() {
  state.goal = document.getElementById('goal-select').value;
  saveState();
}

function toggleEq(item) {
  if (state.equipment.includes(item)) {
    state.equipment = state.equipment.filter(i => i !== item);
  } else {
    state.equipment.push(item);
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

renderExercises();
renderSettings();
