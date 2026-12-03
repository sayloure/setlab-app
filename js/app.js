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
  el.className = `text-[11px] min-h-[14px] truncate ${isError ? 'text-rose-400' : 'text-zinc-400'}`;
}

function getTodayIsoDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatShortRuDate(isoDate) {
  if (!isoDate || !isoDate.includes('-')) return '';
  const [, m, d] = isoDate.split('-');
  return `${d}.${m}`;
}

function formatDurationHms(totalSec) {
  const sec = Math.max(Math.floor(totalSec || 0), 0);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getCurrentDayObj() {
  const plan = getActivePlan();
  const week = plan?.weeks?.[state.activeWeek] || plan?.weeks?.[0];
  return week?.days?.[state.activeDay] || week?.days?.[0];
}

function getGoalNamesText() {
  return (state.profile.goals || ['build_muscle'])
    .map(id => GOAL_ITEMS.find(g => g.id === id)?.label || id)
    .join(', ');
}

// ================= ТАЙМЕР ТРЕНИРОВКИ И КАЛОРИИ В РЕАЛЬНОМ ВРЕМЕНИ =================
let sessionTickerInterval = null;

function ensureSessionTimerObj(dayObj) {
  if (!dayObj) return { isRunning: false, startedAt: null, elapsedSeconds: 0 };
  if (!dayObj.sessionTimer) {
    dayObj.sessionTimer = { isRunning: false, startedAt: null, elapsedSeconds: 0 };
  }
  return dayObj.sessionTimer;
}

function getLiveSessionSeconds(dayObj) {
  const st = ensureSessionTimerObj(dayObj);
  if (st.isRunning && st.startedAt) {
    const deltaSec = Math.max((Date.now() - Number(st.startedAt)) / 1000, 0);
    return Math.floor(Number(st.elapsedSeconds || 0) + deltaSec);
  }
  return Math.floor(Number(st.elapsedSeconds || 0));
}

function calcLiveCalories(dayObj, elapsedSec) {
  const bodyWeight = Number(state.profile.weight) || 80;
  const exercises = dayObj?.exercises || [];
  let doneSets = 0;
  let cardioMinutes = 0;

  exercises.forEach(ex => {
    const exType = detectExerciseType(ex.name, ex.type);
    ex.sets.forEach(s => {
      if (s.done) {
        doneSets++;
        if (exType === 'cardio') cardioMinutes += Number(s.reps) || 10;
      }
    });
  });

  const hours = Math.max(elapsedSec / 3600, 0);
  const timeKcal = 5.2 * bodyWeight * hours;
  const setsBonusKcal = doneSets * (bodyWeight * 0.035);
  const cardioBonusKcal = cardioMinutes * (bodyWeight * 0.09);
  return Math.round(timeKcal + setsBonusKcal + cardioBonusKcal);
}

function startWorkoutSession() {
  const dayObj = getCurrentDayObj();
  if (!dayObj || dayObj.completed || dayObj.skipped) return;
  const st = ensureSessionTimerObj(dayObj);
  if (!st.isRunning) {
    st.isRunning = true;
    st.startedAt = Date.now();
    saveState();
  }
  renderSessionTrackerBar();
  ensureSessionTicker();
  haptic('medium');
}

function pauseWorkoutSession() {
  const dayObj = getCurrentDayObj();
  if (!dayObj) return;
  const st = ensureSessionTimerObj(dayObj);
  if (st.isRunning && st.startedAt) {
    st.elapsedSeconds = getLiveSessionSeconds(dayObj);
    st.isRunning = false;
    st.startedAt = null;
    saveState();
  }
  renderSessionTrackerBar();
  haptic('light');
}

function renderSessionTrackerBar() {
  const bar = document.getElementById('session-tracker-bar');
  if (!bar) return;
  const dayObj = getCurrentDayObj();

  if (!dayObj || dayObj.completed || dayObj.skipped) {
    bar.classList.add('hidden');
    return;
  }

  bar.classList.remove('hidden');
  const st = ensureSessionTimerObj(dayObj);
  const sec = getLiveSessionSeconds(dayObj);
  const kcal = calcLiveCalories(dayObj, sec);
  const hasStarted = st.isRunning || sec > 0;

  if (!hasStarted) {
    bar.innerHTML = `
      <div class="bg-[#13161c] border border-zinc-800/90 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-md">
        <div class="text-[11px] text-zinc-400">Готов начать подход? Запусти таймер сессии</div>
        <button onclick="startWorkoutSession()" class="shrink-0 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black transition">
          ▶ Начать тренировку
        </button>
      </div>
    `;
    return;
  }

  bar.innerHTML = `
    <div class="flex items-center justify-between gap-2 bg-[#13161c] border ${st.isRunning ? 'border-emerald-500/40' : 'border-zinc-800'} rounded-2xl px-3.5 py-2 shadow-lg">
      <div class="flex items-center gap-3">
        <div class="flex items-center gap-1.5">
          <span class="w-2 h-2 rounded-full ${st.isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'}"></span>
          <div>
            <div class="text-[10px] uppercase tracking-wider text-zinc-500">Время</div>
            <div id="live-session-time" class="text-sm font-mono font-bold text-white">${formatDurationHms(sec)}</div>
          </div>
        </div>
        <div class="h-6 w-px bg-zinc-800"></div>
        <div>
          <div class="text-[10px] uppercase tracking-wider text-zinc-500">Сожжено</div>
          <div id="live-session-kcal" class="text-sm font-bold text-amber-400">~${kcal} ккал</div>
        </div>
      </div>
      <div class="flex items-center gap-1.5">
        ${st.isRunning ? `
          <button onclick="pauseWorkoutSession()" class="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold">
            ⏸ Пауза
          </button>
        ` : `
          <button onclick="startWorkoutSession()" class="px-3 py-1.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
            ▶ Далее
          </button>
        `}
      </div>
    </div>
  `;
}

function updateLiveSessionCountersOnly() {
  const dayObj = getCurrentDayObj();
  if (!dayObj || dayObj.completed || dayObj.skipped) return;
  const st = ensureSessionTimerObj(dayObj);
  if (!st.isRunning) return;

  const sec = getLiveSessionSeconds(dayObj);
  const kcal = calcLiveCalories(dayObj, sec);
  const timeEl = document.getElementById('live-session-time');
  const kcalEl = document.getElementById('live-session-kcal');
  if (timeEl) timeEl.textContent = formatDurationHms(sec);
  if (kcalEl) kcalEl.textContent = `~${kcal} ккал`;
}

function ensureSessionTicker() {
  if (sessionTickerInterval) return;
  sessionTickerInterval = setInterval(() => {
    updateLiveSessionCountersOnly();
  }, 1000);
}

ensureSessionTicker();

// ================= УЧЁТ ВЕСА, СКОЛЬЗЯЩЕЕ СРЕДНЕЕ И ГРАФИК =================
let selectedWeightCond = 'fasted';

function ensureBaselineWeightEntry() {
  if (!Array.isArray(state.weightLog)) state.weightLog = [];
  if (state.weightLog.length === 0 && state.profile.weight) {
    state.weightLog.push({
      date: getTodayIsoDate(),
      weight: Number(state.profile.weight),
      condition: 'fasted'
    });
    saveState();
  }
}

function renderMorningWeightBanner() {
  ensureBaselineWeightEntry();
  const banner = document.getElementById('morning-weight-banner');
  if (!banner) return;
  const todayIso = getTodayIsoDate();
  const hasToday = state.weightLog.some(w => w.date === todayIso);
  banner.classList.toggle('hidden', hasToday);
  const inp = document.getElementById('quick-weight-input');
  if (inp && !inp.value) inp.placeholder = String(state.profile.weight || 80);
}

function quickLogWeight() {
  const inp = document.getElementById('quick-weight-input');
  const val = Number(inp?.value);
  if (!val || val < 30 || val > 300) return;

  addOrUpdateWeightPoint(getTodayIsoDate(), val, 'fasted');
  inp.value = '';
  renderAll();
  setStatus(`Утренний вес ${val} кг записан!`);
  haptic('success');
}

function openWeightModal() {
  document.getElementById('modal-weight-val').value = state.profile.weight || 80;
  document.getElementById('modal-weight-date').value = getTodayIsoDate();
  selectWeightCondition('fasted');
  document.getElementById('weight-modal').classList.remove('hidden');
  haptic('light');
}

function closeWeightModal() {
  document.getElementById('weight-modal').classList.add('hidden');
}

function selectWeightCondition(cond) {
  selectedWeightCond = cond;
  document.querySelectorAll('.w-cond-btn').forEach(btn => {
    const active = btn.dataset.val === cond;
    btn.className = `w-cond-btn py-2 rounded-xl border text-xs font-semibold transition ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}`;
  });
}

function addOrUpdateWeightPoint(dateIso, weightVal, condition) {
  const existingIdx = state.weightLog.findIndex(w => w.date === dateIso);
  if (existingIdx !== -1) {
    state.weightLog[existingIdx] = { date: dateIso, weight: weightVal, condition };
  } else {
    state.weightLog.push({ date: dateIso, weight: weightVal, condition });
  }
  state.weightLog.sort((a, b) => a.date.localeCompare(b.date));

  const latest = state.weightLog[state.weightLog.length - 1];
  if (latest) {
    state.profile.weight = latest.weight;
  }
  saveState();
}

function saveWeightEntry() {
  const val = Number(document.getElementById('modal-weight-val').value);
  const dateIso = document.getElementById('modal-weight-date').value || getTodayIsoDate();
  if (!val || val < 30 || val > 300) return;

  addOrUpdateWeightPoint(dateIso, val, selectedWeightCond);
  closeWeightModal();
  renderAll();
  haptic('success');
}

function deleteWeightEntry(dateIso) {
  if (state.weightLog.length <= 1) return;
  state.weightLog = state.weightLog.filter(w => w.date !== dateIso);
  const latest = state.weightLog[state.weightLog.length - 1];
  if (latest) state.profile.weight = latest.weight;
  saveState();
  renderAll();
  haptic('light');
}

function calcWeightAnalytics() {
  ensureBaselineWeightEntry();
  const sorted = [...state.weightLog].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0];
  const latest = sorted[sorted.length - 1];

  const latestMs = new Date(latest.date).getTime();
  const last7DaysPoints = sorted.filter(p => (latestMs - new Date(p.date).getTime()) <= 7 * 86400000);
  const avg7 = last7DaysPoints.reduce((acc, p) => acc + p.weight, 0) / last7DaysPoints.length;

  const totalDelta = Number((latest.weight - first.weight).toFixed(1));
  const daysSpan = Math.max((new Date(latest.date) - new Date(first.date)) / 86400000, 1);
  const weeklyPace = sorted.length >= 2 && daysSpan >= 3
    ? Number(((latest.weight - first.weight) / (daysSpan / 7)).toFixed(2))
    : null;

  return {
    sorted,
    first,
    latest,
    avg7: Number(avg7.toFixed(1)),
    totalDelta,
    weeklyPace
  };
}

function renderWeightTracker() {
  const analytics = calcWeightAnalytics();
  const targetW = Number(state.profile.targetWeight) || analytics.latest.weight;
  const deltaSign = analytics.totalDelta > 0 ? '+' : '';

  document.getElementById('weight-metrics-grid').innerHTML = `
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Средний (7 дн)</div>
      <div class="text-xs font-bold text-white">${analytics.avg7} кг</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Изменение</div>
      <div class="text-xs font-bold ${analytics.totalDelta === 0 ? 'text-zinc-300' : 'text-emerald-400'}">${deltaSign}${analytics.totalDelta} кг</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">До цели (${targetW})</div>
      <div class="text-xs font-bold text-amber-400">${Math.abs(Number((analytics.avg7 - targetW).toFixed(1)))} кг</div>
    </div>
  `;

  const chartBox = document.getElementById('weight-chart-box');
  const points = analytics.sorted.slice(-14);

  if (points.length < 2) {
    chartBox.innerHTML = `
      <div class="text-center py-4 space-y-1">
        <div class="text-xs font-semibold text-zinc-300">Стартовый замер: ${points[0].weight} кг (${formatShortRuDate(points[0].date)})</div>
        <div class="text-[11px] text-zinc-500">Добавь второй замер через 2–3 дня утром натощак — здесь построится график тренда и темп в кг/нед.</div>
      </div>
    `;
  } else {
    const W = 320;
    const H = 115;
    const padX = 18;
    const padY = 18;
    const weights = points.map(p => p.weight);
    const minW = Math.min(...weights, targetW) - 0.8;
    const maxW = Math.max(...weights, targetW) + 0.8;
    const rangeW = Math.max(maxW - minW, 1);

    const coords = points.map((p, i) => {
      const x = padX + (i / (points.length - 1)) * (W - padX * 2);
      const y = padY + ((maxW - p.weight) / rangeW) * (H - padY * 2);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), weight: p.weight, date: formatShortRuDate(p.date) };
    });

    const targetY = Number((padY + ((maxW - targetW) / rangeW) * (H - padY * 2)).toFixed(1));
    const polylinePoints = coords.map(c => `${c.x},${c.y}`).join(' ');
    const areaPoints = `${coords[0].x},${H - 6} ${polylinePoints} ${coords[coords.length - 1].x},${H - 6}`;

    chartBox.innerHTML = `
      <div class="flex items-center justify-between text-[10px] text-zinc-500 mb-1">
        <span>Тренд веса (${points.length} зам.)</span>
        <span class="text-emerald-400">— Факт · --- Цель ${targetW} кг</span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-28 overflow-visible">
        <defs>
          <linearGradient id="weightGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10b981" stop-opacity="0.28" />
            <stop offset="100%" stop-color="#10b981" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        <line x1="${padX}" y1="${targetY}" x2="${W - padX}" y2="${targetY}" stroke="#f59e0b" stroke-width="1" stroke-dasharray="4 4" opacity="0.6" />
        <polygon points="${areaPoints}" fill="url(#weightGrad)" />
        <polyline fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polylinePoints}" />
        ${coords.map((c, idx) => `
          <circle cx="${c.x}" cy="${c.y}" r="${idx === coords.length - 1 ? 4 : 3}" fill="#10b981" stroke="#090a0d" stroke-width="1.5" />
          ${(idx === 0 || idx === coords.length - 1) ? `<text x="${c.x}" y="${c.y - 7}" text-anchor="middle" fill="#e4e4e7" font-size="9" font-weight="bold">${c.weight}</text>` : ''}
        `).join('')}
      </svg>
    `;
  }

  const forecastEl = document.getElementById('weight-forecast-banner');
  const diffToGoal = Math.abs(analytics.avg7 - targetW);
  if (diffToGoal < 0.5) {
    forecastEl.innerHTML = '🏆 Ты уже вышел на свой целевой вес! Можно зафиксировать результат или поставить новую цель в анкете.';
  } else if (analytics.weeklyPace !== null && Math.abs(analytics.weeklyPace) >= 0.1) {
    const movingRightDirection = (targetW < analytics.avg7 && analytics.weeklyPace < 0) || (targetW > analytics.avg7 && analytics.weeklyPace > 0);
    if (movingRightDirection) {
      const weeksLeft = Math.ceil(diffToGoal / Math.abs(analytics.weeklyPace));
      forecastEl.innerHTML = `📈 Реальный темп: <span class="text-emerald-400 font-bold">${analytics.weeklyPace > 0 ? '+' : ''}${analytics.weeklyPace} кг/нед</span>. При таком ритме выйдешь на цель <span class="text-white font-bold">${targetW} кг</span> примерно через <span class="text-white font-bold">${weeksLeft} нед.</span>`;
    } else {
      forecastEl.innerHTML = `⚠️ Сейчас вес движется в обратную от цели сторону (${analytics.weeklyPace > 0 ? '+' : ''}${analytics.weeklyPace} кг/нед). Скорректируем калорийность на следующем шаге.`;
    }
  } else {
    forecastEl.innerHTML = '💡 Взвешивайся 2–3 раза в неделю утром натощак — после 2–3 замеров здесь появится расчёт твоего темпа в кг/нед и точная дата цели.';
  }

  const histBox = document.getElementById('weight-history-list');
  const reversed = [...analytics.sorted].reverse().slice(0, 6);
  histBox.innerHTML = reversed.map(item => `
    <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-zinc-950/80 border border-zinc-800/80 text-xs">
      <div class="flex items-center gap-2">
        <span class="text-zinc-400">${formatShortRuDate(item.date)}</span>
        <span class="font-bold text-white">${item.weight} кг</span>
        <span class="text-[10px] text-zinc-500">${item.condition === 'fasted' ? 'натощак' : 'днём'}</span>
      </div>
      ${analytics.sorted.length > 1 ? `<button onclick="deleteWeightEntry('${item.date}')" class="text-[11px] text-zinc-500 hover:text-rose-400 px-1">✕</button>` : ''}
    </div>
  `).join('');
}

// ================= КАЛЕНДАРЬ И АВТОЗАКРЫТИЕ ПРОСРОЧЕННЫХ ТРЕНИРОВОК =================
function syncCalendarAndAutoSkip() {
  const plan = getActivePlan();
  if (!plan || !Array.isArray(plan.weeks)) return;

  const todayIso = getTodayIsoDate();
  let changed = false;

  plan.weeks.forEach(w => {
    w.days.forEach(d => {
      if (!d.scheduledDate) {
        const dayIndexMap = { 'Пн': 0, 'Вт': 1, 'Ср': 2, 'Чт': 3, 'Пт': 4, 'Сб': 5, 'Вс': 6 };
        const now = new Date();
        const todayDow = (now.getDay() + 6) % 7;
        const mondayBase = new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayDow);
        const offsetDow = dayIndexMap[d.dayName] !== undefined ? dayIndexMap[d.dayName] : 0;
        const dt = new Date(mondayBase.getFullYear(), mondayBase.getMonth(), mondayBase.getDate() + (w.weekNumber - 1) * 7 + offsetDow);
        d.scheduledDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        changed = true;
      }

      if (d.scheduledDate < todayIso && !d.completed && !d.skipped) {
        d.skipped = true;
        d.skipReason = 'auto';
        changed = true;
      }
    });
  });

  if (changed) saveState();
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
      const allClosed = w.days.every(d => d.completed || d.skipped);
      return `
        <button onclick="selectWeek(${idx})"
          class="py-1.5 rounded-xl text-xs font-bold border transition ${active ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-950 text-zinc-400 border-zinc-800'}">
          ${allClosed ? '✓ ' : ''}Нед ${w.weekNumber}
        </button>
      `;
    }).join('');
  }

  const currentWeek = plan.weeks[state.activeWeek] || plan.weeks[0];
  const dayContainer = document.getElementById('day-selector');
  const todayIso = getTodayIsoDate();

  // Чистые кнопки дней без перегруженного списка мышц
  dayContainer.innerHTML = currentWeek.days.map((d, idx) => {
    const active = idx === state.activeDay;
    const isToday = d.scheduledDate === todayIso;
    const statusMark = d.completed ? '✓ ' : d.skipped ? '⏭ ' : (isToday ? '● ' : '');
    const shortDate = formatShortRuDate(d.scheduledDate);

    return `
      <button onclick="selectDay(${idx})"
        class="shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : d.skipped ? 'bg-zinc-950/60 border-zinc-800/60 text-zinc-500' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
        ${statusMark}${d.dayName}${shortDate ? ` (${shortDate})` : ''}
      </button>
    `;
  }).join('');

  const activeDayObj = currentWeek.days[state.activeDay];
  const isLocked = Boolean(activeDayObj?.completed || activeDayObj?.skipped);
  const statusSuffix = activeDayObj?.completed
    ? 'Завершено'
    : activeDayObj?.skipped
      ? 'Пропущено'
      : (activeDayObj?.scheduledDate === todayIso ? 'Сегодня' : 'Запланировано');

  document.getElementById('plan-subtitle').textContent = activeDayObj
    ? `${activeDayObj.dayName} · ${statusSuffix}`
    : '';

  // Сводка по текущей неделе и выбранному дню
  const summaryBox = document.getElementById('plan-context-summary');
  if (summaryBox && activeDayObj) {
    const weekPhases = [
      'Втягивающая неделя: ставим технику, подбираем комфортные рабочие веса и запускаем адаптацию.',
      'Рабочий объём: плавно повышаем нагрузку и закрепляем прогрессию в базовых движениях.',
      'Пик цикла: максимальный рабочий объём для стимуляции роста силы и мышц.',
      'Закрепление и разгрузка: фиксируем новые веса без перетрена перед следующим циклом.'
    ];
    const weekNote = plan.weeksCount > 1
      ? (weekPhases[state.activeWeek] || weekPhases[1])
      : 'Разовая тренировка под твою текущую цель и доступный инвентарь.';

    const exCount = (activeDayObj.exercises || []).length;
    summaryBox.innerHTML = `
      <div class="text-zinc-400 leading-snug">
        <span class="text-emerald-400 font-bold">Неделя ${state.activeWeek + 1}:</span> ${weekNote}
      </div>
      <div class="pt-1.5 border-t border-zinc-800/80 text-zinc-300 leading-snug">
        <span class="text-white font-bold">Фокус дня (${activeDayObj.dayName}):</span> ${activeDayObj.focus} · <span class="text-zinc-400">${exCount} упр.</span>
      </div>
    `;
  }

  const topActions = document.getElementById('workout-top-actions');
  if (topActions) topActions.classList.toggle('hidden', isLocked);

  const extraBar = document.getElementById('add-extra-ex-bar');
  if (extraBar) extraBar.classList.toggle('hidden', isLocked);

  const earlyCycleBtn = document.getElementById('early-finish-cycle-btn');
  if (earlyCycleBtn) {
    earlyCycleBtn.classList.toggle('hidden', plan.weeksCount <= 1);
  }

  renderSessionTrackerBar();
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

// ================= МОДАЛКА ДОБАВЛЕНИЯ УПРАЖНЕНИЯ (ПРОСМОТР ПО КЛИКУ, ДОБАВЛЕНИЕ ПО "+") =================
let selectedCatalogCategory = 'Все';
let currentCatalogRenderedItems = [];
const CATALOG_CATEGORIES = ['Все', 'Грудь', 'Спина', 'Ноги', 'Плечи', 'Руки', 'Пресс и Кардио'];

function openAddExerciseModal() {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  selectedCatalogCategory = 'Все';
  const searchInput = document.getElementById('ex-catalog-search');
  if (searchInput) searchInput.value = '';
  renderExerciseCatalogModal();
  document.getElementById('add-exercise-modal').classList.remove('hidden');
  haptic('light');
}

function closeAddExerciseModal() {
  document.getElementById('add-exercise-modal').classList.add('hidden');
}

function selectCatalogCategory(cat) {
  selectedCatalogCategory = cat;
  renderExerciseCatalogModal();
  haptic('light');
}

function renderExerciseCatalogModal() {
  const catBox = document.getElementById('ex-catalog-categories');
  if (catBox) {
    catBox.innerHTML = CATALOG_CATEGORIES.map(cat => {
      const active = cat === selectedCatalogCategory;
      return `
        <button onclick="selectCatalogCategory('${cat}')"
          class="shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${active ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
          ${cat}
        </button>
      `;
    }).join('');
  }

  const rawQuery = document.getElementById('ex-catalog-search')?.value || '';
  currentCatalogRenderedItems = searchCombinedExerciseCatalog(selectedCatalogCategory, rawQuery);

  const listBox = document.getElementById('ex-catalog-list');
  if (!listBox) return;

  let html = currentCatalogRenderedItems.map((item, renderIdx) => {
    const vis = getExerciseVisual(item.name, item.enName, item.type);
    const meta = item.type === 'cardio'
      ? `${item.muscle} · ${item.reps} мин`
      : item.type === 'plank'
        ? `${item.muscle} · ${item.reps} сек`
        : (item.type === 'bodyweight' || item.weight === 0
          ? `${item.muscle} · свой вес × ${item.reps}`
          : `${item.muscle} · ~${item.weight} кг × ${item.reps}`);

    return `
      <div class="p-2.5 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2.5 transition">
        <div onclick="previewCatalogExercise(${renderIdx})" class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
          <div class="relative shrink-0">
            <img src="${vis.img1}" alt="" class="w-11 h-11 rounded-xl object-cover bg-zinc-800" />
            <span class="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-zinc-950 border border-zinc-700 text-[9px] flex items-center justify-center text-emerald-400">▶</span>
          </div>
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${item.name}</div>
            <div class="text-[10px] text-zinc-400 mt-0.5 truncate">${meta}</div>
            ${item.enName ? `<div class="text-[9px] text-zinc-500 truncate">${item.enName}</div>` : ''}
          </div>
        </div>
        <button onclick="addRenderedCatalogExercise(${renderIdx})" title="Добавить в тренировку"
          class="shrink-0 w-9 h-9 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-zinc-950 font-black text-base flex items-center justify-center transition">
          +
        </button>
      </div>
    `;
  }).join('');

  if (rawQuery.trim().length >= 2) {
    const rawTitle = rawQuery.trim();
    html += `
      <button onclick="addCustomNamedExercise('${rawTitle.replace(/'/g, "\\'")}')"
        class="w-full p-3 rounded-2xl bg-zinc-900 border border-dashed border-zinc-700 text-xs text-zinc-300 font-semibold text-center">
        + Добавить своё упражнение «${rawTitle}»
      </button>
    `;
  }

  listBox.innerHTML = html || '<div class="text-xs text-zinc-500 text-center py-6">Ничего не найдено</div>';
}

function previewCatalogExercise(renderIdx) {
  const item = currentCatalogRenderedItems[renderIdx];
  if (!item) return;
  openCustomExerciseDetailsModal(item);
}

function addRenderedCatalogExercise(renderIdx) {
  const item = currentCatalogRenderedItems[renderIdx];
  const dayObj = getCurrentDayObj();
  if (!item || dayObj?.completed || dayObj?.skipped) return;

  const setsCount = item.type === 'cardio' ? 1 : 3;
  const label = item.type === 'cardio'
    ? `Кардио: ${item.reps} мин`
    : item.type === 'plank'
      ? `Удержание: ${item.reps} сек`
      : (item.type === 'bodyweight' || item.weight === 0
        ? `Свой вес × ${item.reps}`
        : `База: ${item.weight} кг × ${item.reps}`);

  getCurrentExercises().push({
    id: `cat_${Date.now()}`,
    name: item.name,
    enName: item.enName,
    type: item.type,
    muscle: item.muscle,
    lastResult: label,
    sets: Array.from({ length: setsCount }, () => ({ weight: item.weight, reps: item.reps, done: false, rpe: 'good' }))
  });

  saveState();
  closeAddExerciseModal();
  renderExercises();
  setStatus(`Добавлено: ${item.name}`);
  haptic('success');
}

function addCustomNamedExercise(name) {
  const dayObj = getCurrentDayObj();
  if (!name || dayObj?.completed || dayObj?.skipped) return;
  const exType = detectExerciseType(name);
  const defaultW = exType === 'weighted' ? 20 : 0;
  const defaultR = exType === 'cardio' ? 15 : exType === 'plank' ? 45 : 12;
  const setsCount = exType === 'cardio' ? 1 : 3;

  getCurrentExercises().push({
    id: `custom_${Date.now()}`,
    name,
    enName: '',
    type: exType,
    muscle: exType === 'cardio' ? 'Кардио' : 'Своё упражнение',
    lastResult: 'Добавлено вручную',
    sets: Array.from({ length: setsCount }, () => ({ weight: defaultW, reps: defaultR, done: false, rpe: 'good' }))
  });
  saveState();
  closeAddExerciseModal();
  renderExercises();
  setStatus(`Добавлено: ${name}`);
  haptic('success');
}

async function suggestExerciseWithAI() {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  const btn = document.getElementById('ai-suggest-ex-btn');
  const currentNames = (dayObj?.exercises || []).map(e => e.name);

  btn.disabled = true;
  btn.innerHTML = '<span>⏳ ИИ подбирает упражнение под твою цель...</span>';

  try {
    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты фитнес-тренер. Подбери 1 дополнительное упражнение, которое идеально дополнит текущую тренировку под цель ученика и не дублирует уже имеющиеся. Отвечай ТОЛЬКО валидным JSON: {"name":"Название на русском","enName":"Exact English Exercise Name","type":"weighted","muscle":"Мышца","weight":20,"reps":12,"setsCount":3}. Поле "type": "weighted", "bodyweight" (отжимания, подтягивания, брусья — weight: 0), "cardio" (weight: 0), "plank" (weight: 0).'
      },
      {
        role: 'user',
        content: `Цели ученика (по приоритету): ${getGoalNamesText()}. Фокус дня: "${dayObj?.focus || 'Тренировка'}". Уже в тренировке: ${currentNames.join(', ') || 'пусто'}. Оборудование: ${state.profile.equipment.join(', ')}. Травмы: ${state.profile.injuries || 'нет'}.`
      }
    ], 0.5);

    if (!parsed?.name) throw new Error('Не удалось подобрать упражнение');

    const exType = detectExerciseType(parsed.name, parsed.type);
    const w = exType === 'weighted' ? Math.max(Number(parsed.weight) || 0, 0) : 0;
    const r = Number(parsed.reps) || (exType === 'cardio' ? 15 : 12);
    const setsCount = exType === 'cardio' ? 1 : Math.min(Math.max(Number(parsed.setsCount) || 3, 2), 4);

    getCurrentExercises().push({
      id: `ai_add_${Date.now()}`,
      name: String(parsed.name),
      enName: String(parsed.enName || ''),
      type: exType,
      muscle: sanitizeMuscleLabel(parsed.muscle || 'Мышцы'),
      lastResult: exType === 'cardio'
        ? `ИИ добавил: ${r} мин`
        : (exType === 'bodyweight' || w === 0 ? `ИИ добавил: свой вес × ${r}` : `ИИ добавил: ${w} кг × ${r}`),
      sets: Array.from({ length: setsCount }, () => ({ weight: w, reps: r, done: false, rpe: 'good' }))
    });

    saveState();
    closeAddExerciseModal();
    renderExercises();
    setStatus(`ИИ добавил упражнение: ${parsed.name}`);
    haptic('success');
  } catch (err) {
    setStatus(err.message, true);
    closeAddExerciseModal();
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span>✨ Подобрать упражнение через ИИ под твою цель</span>';
  }
}

// ================= МОДАЛКА ТЕХНИКИ, ВИДЕО И ПОЛНОЭКРАННОГО ЗУМА ФОТО =================
let activeModalVisual = null;

function openCustomExerciseDetailsModal(exObj) {
  if (!exObj) return;
  const exType = detectExerciseType(exObj.name, exObj.type);
  const vis = getExerciseVisual(exObj.name, exObj.enName, exType);
  activeModalVisual = { ...vis, title: exObj.name };

  document.getElementById('modal-ex-muscle').textContent = sanitizeMuscleLabel(exObj.muscle);
  document.getElementById('modal-ex-title').textContent = exObj.name;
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

function openExerciseModal(exIdx) {
  const ex = getCurrentExercises()[exIdx];
  if (!ex) return;
  openCustomExerciseDetailsModal(ex);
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

// ================= УПРАЖНЕНИЯ, ПОДХОДЫ, УМНАЯ ЗАМЕНА И ВОЗВРАТ ИСХОДНОГО =================
const swappingExerciseIds = new Set();

function setSetRpe(exIdx, sIdx, level) {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  const set = getCurrentExercises()[exIdx]?.sets?.[sIdx];
  if (!set) return;
  set.rpe = level;
  saveState();
  renderExercises();
  haptic('light');
}

async function swapExercise(exIdx) {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  const exercises = getCurrentExercises();
  const ex = exercises[exIdx];
  if (!ex || swappingExerciseIds.has(ex.id)) return;

  swappingExerciseIds.add(ex.id);
  renderExercises();
  setStatus(`ИИ подбирает замену для «${ex.name}»...`);
  haptic('light');

  const otherExercises = exercises
    .filter((_, idx) => idx !== exIdx)
    .map(e => `${e.name} (${e.muscle})`);

  try {
    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты персональный фитнес-тренер. Замени указанное упражнение на наиболее эффективное под цели ученика, фокус сегодняшней тренировки и его инвентарь (не дублируя остальные упражнения дня). Отвечай ТОЛЬКО валидным JSON: {"name":"название на русском","enName":"Exact English Exercise Name","type":"weighted","muscle":"группа мышц","weight":20,"reps":10}. Поле "type": "weighted", "bodyweight" (отжимания, подтягивания, брусья — weight: 0), "cardio" (weight: 0), "plank" (weight: 0).'
      },
      {
        role: 'user',
        content: `Цели ученика (по приоритету): ${getGoalNamesText()}. Фокус дня: "${dayObj?.focus || 'Тренировка'}". Нужно заменить: "${ex.name}" (${ex.muscle}). Остальные упражнения в этом дне: ${otherExercises.join(', ') || 'нет'}. Доступное оборудование: ${state.profile.equipment.join(', ')}. Травмы/ограничения: ${state.profile.injuries || 'нет'}.`
      }
    ], 0.45);

    if (!parsed?.name) throw new Error('Не удалось подобрать замену');

    if (!ex.originalExercise) {
      ex.originalExercise = {
        name: ex.name,
        enName: ex.enName || '',
        type: detectExerciseType(ex.name, ex.type),
        muscle: ex.muscle,
        lastResult: ex.lastResult,
        sets: JSON.parse(JSON.stringify(ex.sets))
      };
    }

    const exType = detectExerciseType(parsed.name, parsed.type);
    const w = exType === 'weighted' ? Math.max(Number(parsed.weight) || 0, 0) : 0;
    const r = Number(parsed.reps) || (exType === 'cardio' ? 15 : 10);
    ex.name = String(parsed.name);
    ex.enName = String(parsed.enName || '');
    ex.type = exType;
    ex.muscle = sanitizeMuscleLabel(parsed.muscle || ex.muscle);
    ex.lastResult = exType === 'cardio'
      ? `Замена ИИ: ${r} мин`
      : (exType === 'bodyweight' || w === 0 ? `Замена ИИ: свой вес × ${r}` : `Замена ИИ: ${w} кг × ${r}`);
    ex.sets = ex.sets.map(s => ({ ...s, weight: w, reps: r, done: false, rpe: 'good' }));

    saveState();
    setStatus(`Заменено на: ${ex.name}`);
    haptic('medium');
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    swappingExerciseIds.delete(ex.id);
    renderExercises();
  }
}

function restoreOriginalExercise(exIdx) {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  const exercises = getCurrentExercises();
  const ex = exercises[exIdx];
  if (!ex || !ex.originalExercise || swappingExerciseIds.has(ex.id)) return;

  const orig = ex.originalExercise;
  ex.name = orig.name;
  ex.enName = orig.enName;
  ex.type = orig.type;
  ex.muscle = orig.muscle;
  ex.lastResult = orig.lastResult;
  ex.sets = JSON.parse(JSON.stringify(orig.sets));
  delete ex.originalExercise;

  saveState();
  renderExercises();
  setStatus(`Возвращено упражнение из плана: ${ex.name}`);
  haptic('light');
}

function removeExercise(exIdx) {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  const exercises = getCurrentExercises();
  const target = exercises[exIdx];
  if (!target) return;
  exercises.splice(exIdx, 1);
  saveState();
  renderExercises();
  setStatus(`Удалено: ${target.name}`);
  haptic('light');
}

function addSetToExercise(exIdx) {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  const exercises = getCurrentExercises();
  const sets = exercises[exIdx]?.sets;
  if (!sets) return;
  const last = sets[sets.length - 1] || { weight: 0, reps: 10 };
  sets.push({ weight: last.weight, reps: last.reps, done: false, rpe: 'good' });
  saveState();
  renderExercises();
  haptic('light');
}

function removeSetFromExercise(exIdx) {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  const exercises = getCurrentExercises();
  const sets = exercises[exIdx]?.sets;
  if (!sets || sets.length <= 1) return;
  sets.pop();
  saveState();
  renderExercises();
  haptic('light');
}

function renderExercises() {
  const container = document.getElementById('exercises-list');
  container.innerHTML = '';
  const dayObj = getCurrentDayObj();
  const isLocked = Boolean(dayObj?.completed || dayObj?.skipped);
  const exercises = getCurrentExercises();

  if (exercises.length === 0) {
    container.innerHTML = `
      <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-6 text-center space-y-2">
        <div class="text-xs font-bold text-zinc-300">В этом дне пока нет упражнений</div>
        <div class="text-[11px] text-zinc-500">Нажми «+ Добавить ещё упражнение» ниже, чтобы выбрать из списка или подобрать через ИИ.</div>
      </div>
    `;
    renderBottomWorkoutFooter(dayObj);
    return;
  }

  exercises.forEach((ex, exIdx) => {
    const exType = detectExerciseType(ex.name, ex.type);
    const vis = getExerciseVisual(ex.name, ex.enName, exType);
    const muscleText = sanitizeMuscleLabel(ex.muscle);
    const isSwapping = swappingExerciseIds.has(ex.id);
    const hasOriginal = Boolean(ex.originalExercise);

    let subtitleText = ex.lastResult || '';
    if ((exType === 'bodyweight' || exType === 'cardio' || exType === 'plank') && subtitleText.includes('кг')) {
      const rVal = ex.sets[0]?.reps || 10;
      subtitleText = exType === 'cardio'
        ? `Кардио · ${rVal} мин`
        : exType === 'plank'
          ? `Удержание · ${rVal} сек`
          : `Свой вес × ${rVal}`;
    }

    const card = document.createElement('div');
    card.className = `bg-[#13161c] border ${isSwapping ? 'border-emerald-500/50' : 'border-zinc-800/90'} rounded-2xl p-4 space-y-3 animate-msg ${isLocked ? 'opacity-80' : ''}`;

    const col1Label = exType === 'cardio' ? 'СЕГМ' : 'СЕТ';
    const col2Label = exType === 'cardio' ? 'РЕЖИМ' : exType === 'plank' ? 'ТИП' : exType === 'bodyweight' ? 'НАГРУЗКА' : 'ВЕС (КГ)';
    const col3Label = exType === 'cardio' ? 'МИНУТЫ' : exType === 'plank' ? 'СЕКУНДЫ' : 'ПОВТОРЫ';

    const setsHtml = ex.sets.map((s, sIdx) => {
      let middleInput = '';
      if (exType === 'plank') {
        middleInput = `<div class="w-full bg-zinc-950/60 border border-zinc-800/70 rounded-xl py-2 text-center text-[11px] font-semibold text-zinc-400">Статика</div>`;
      } else if (exType === 'cardio') {
        middleInput = `<div class="w-full bg-zinc-950/60 border border-zinc-800/70 rounded-xl py-2 text-center text-[11px] font-semibold text-emerald-400">Интервалы</div>`;
      } else if (exType === 'bodyweight') {
        middleInput = `<div class="w-full bg-zinc-950/60 border border-zinc-800/70 rounded-xl py-2 text-center text-[11px] font-semibold text-zinc-300">Свой вес</div>`;
      } else {
        middleInput = `<input type="number" step="0.5" value="${s.weight}" ${isLocked || isSwapping ? 'disabled' : ''}
          onchange="updateSet(${exIdx}, ${sIdx}, 'weight', this.value)"
          class="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-2 text-center text-sm font-semibold text-white focus:border-emerald-500 outline-none disabled:opacity-60" />`;
      }

      const rpe = s.rpe || 'good';
      return `
        <div class="space-y-1.5 ${s.done ? 'opacity-70' : ''}">
          <div class="grid grid-cols-12 gap-2 items-center">
            <div class="col-span-2 text-xs font-bold text-zinc-400 text-center">#${sIdx + 1}</div>
            <div class="col-span-4">${middleInput}</div>
            <div class="col-span-4">
              <input type="number" value="${s.reps}" ${isLocked || isSwapping ? 'disabled' : ''}
                onchange="updateSet(${exIdx}, ${sIdx}, 'reps', this.value)"
                class="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-2 text-center text-sm font-semibold text-white focus:border-emerald-500 outline-none disabled:opacity-60" />
            </div>
            <div class="col-span-2 flex justify-center">
              <button onclick="toggleSet(${exIdx}, ${sIdx})" ${isLocked || isSwapping ? 'disabled' : ''}
                class="w-9 h-9 rounded-xl flex items-center justify-center font-bold transition ${s.done ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'} disabled:cursor-default">
                ✓
              </button>
            </div>
          </div>

          <div class="flex items-center justify-end gap-1 pr-0.5">
            <span class="text-[10px] text-zinc-500 mr-1">Ощущения:</span>
            <button onclick="setSetRpe(${exIdx}, ${sIdx}, 'easy')" ${isLocked || isSwapping ? 'disabled' : ''}
              class="text-[10px] px-2 py-0.5 rounded-md border font-semibold transition ${rpe === 'easy' ? 'bg-sky-500/20 border-sky-400 text-sky-300' : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-500'}">
              Легко
            </button>
            <button onclick="setSetRpe(${exIdx}, ${sIdx}, 'good')" ${isLocked || isSwapping ? 'disabled' : ''}
              class="text-[10px] px-2 py-0.5 rounded-md border font-semibold transition ${rpe === 'good' ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300' : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-500'}">
              Норм
            </button>
            <button onclick="setSetRpe(${exIdx}, ${sIdx}, 'hard')" ${isLocked || isSwapping ? 'disabled' : ''}
              class="text-[10px] px-2 py-0.5 rounded-md border font-semibold transition ${rpe === 'hard' ? 'bg-rose-500/20 border-rose-400 text-rose-300' : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-500'}">
              Тяжело
            </button>
          </div>
        </div>
      `;
    }).join('');

    const canRemoveSet = ex.sets.length > 1;
    card.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div onclick="openExerciseModal(${exIdx})" class="flex items-center gap-3 min-w-0 cursor-pointer">
          <div class="relative shrink-0">
            <img src="${vis.img1}" alt="" class="w-12 h-12 rounded-xl object-cover bg-zinc-800 border border-zinc-700/60" />
            <span class="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-zinc-950 border border-zinc-700 text-[10px] flex items-center justify-center text-emerald-400">▶</span>
          </div>
          <div class="min-w-0">
            <span class="text-[11px] font-medium text-emerald-400">${muscleText}</span>
            <h2 class="text-sm font-bold text-white leading-snug truncate">${ex.name}</h2>
            <div class="text-[11px] text-zinc-500 mt-0.5 truncate">${isSwapping ? 'ИИ подбирает оптимальный аналог...' : subtitleText}</div>
          </div>
        </div>
        ${!isLocked ? `
          <div class="flex flex-col items-end gap-1 shrink-0">
            <div class="flex items-center gap-1.5">
              <button onclick="swapExercise(${exIdx})" ${isSwapping ? 'disabled' : ''}
                class="text-[11px] px-2.5 py-1.5 rounded-xl border transition flex items-center gap-1 font-medium ${isSwapping ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 cursor-wait' : 'bg-zinc-800 hover:bg-zinc-700 border-transparent text-zinc-200'}">
                <span>${isSwapping ? 'Подбор' : 'Заменить'}</span>
                <span class="inline-block ${isSwapping ? 'animate-spin' : ''}">↻</span>
              </button>
              <button onclick="removeExercise(${exIdx})" ${isSwapping ? 'disabled' : ''} title="Удалить упражнение"
                class="w-7 h-7 rounded-xl bg-zinc-950 hover:bg-rose-950/60 border border-zinc-800 text-zinc-400 hover:text-rose-400 text-xs flex items-center justify-center disabled:opacity-40">
                🗑
              </button>
            </div>
            ${hasOriginal && !isSwapping ? `
              <button onclick="restoreOriginalExercise(${exIdx})"
                class="text-[10px] px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 font-semibold transition">
                ↩ Вернуть из плана
              </button>
            ` : ''}
          </div>
        ` : ''}
      </div>

      <div class="grid grid-cols-12 gap-2 text-[10px] uppercase tracking-wider text-zinc-500 text-center pt-1">
        <div class="col-span-2">${col1Label}</div>
        <div class="col-span-4">${col2Label}</div>
        <div class="col-span-4">${col3Label}</div>
        <div class="col-span-2">Готово</div>
      </div>

      <div class="space-y-2.5 ${isSwapping ? 'opacity-50 pointer-events-none' : ''}">${setsHtml}</div>

      ${!isLocked ? `
        <div class="pt-1.5 border-t border-zinc-800/70 flex items-center gap-1.5">
          <button onclick="addSetToExercise(${exIdx})" ${isSwapping ? 'disabled' : ''}
            class="text-[11px] px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white font-medium disabled:opacity-40">
            + Сет
          </button>
          <button onclick="removeSetFromExercise(${exIdx})" ${!canRemoveSet || isSwapping ? 'disabled' : ''}
            class="text-[11px] px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-rose-400 disabled:opacity-35 font-medium">
            − Сет
          </button>
        </div>
      ` : ''}
    `;
    container.appendChild(card);
  });

  renderBottomWorkoutFooter(dayObj);
}

// ================= ПРОПУСК ТРЕНИРОВКИ И НИЖНЯЯ ПАНЕЛЬ ДНЯ =================
function skipCurrentWorkout() {
  const plan = getActivePlan();
  const currentWeek = plan.weeks[state.activeWeek];
  const currentDay = currentWeek.days[state.activeDay];
  if (!currentDay || currentDay.completed || currentDay.skipped) return;

  currentDay.skipped = true;
  currentDay.skipReason = 'manual';
  if (currentDay.sessionTimer) {
    currentDay.sessionTimer.isRunning = false;
    currentDay.sessionTimer.startedAt = null;
  }

  const nextWeekDay = plan.weeks[state.activeWeek + 1]?.days?.[state.activeDay];
  if (nextWeekDay && !nextWeekDay.completed) {
    nextWeekDay.exercises.forEach(ex => {
      if (!ex.lastResult.includes('пропущена')) {
        ex.lastResult = `Прошлая сессия пропущена · плавная нагрузка`;
      }
    });
  }

  stopTimer();
  saveState();
  renderAll();
  setStatus('Тренировка отмечена как пропущенная — ИИ учтёт это в следующем цикле');
  haptic('medium');
}

function renderBottomWorkoutFooter(dayObj) {
  const box = document.getElementById('finish-workout-box');
  if (!box) return;

  const plan = getActivePlan();
  const isAllPlanClosed = plan?.weeks?.every(w => w.days.every(d => d.completed || d.skipped));
  const isLastWeek = state.activeWeek === (plan?.weeksCount || 1) - 1;

  let html = '';

  if (dayObj?.skipped) {
    const reasonText = dayObj.skipReason === 'auto'
      ? `День (${formatShortRuDate(dayObj.scheduledDate)}) прошёл без отметки — закрыто автоматически`
      : 'Ты отметил эту тренировку как пропущенную';

    html += `
      <div class="bg-[#13161c] border border-zinc-700/80 rounded-2xl p-4 space-y-3 animate-msg">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <span class="w-7 h-7 rounded-full bg-zinc-800 text-zinc-300 font-bold text-xs flex items-center justify-center">⏭</span>
            <div>
              <div class="text-xs font-bold text-white">Тренировка пропущена</div>
              <div class="text-[11px] text-zinc-400">${reasonText}</div>
            </div>
          </div>
        </div>
        <p class="text-[11px] text-zinc-400 leading-relaxed">
          ИИ учтёт этот пропуск при адаптации следующей недели и расчёте новой программы, чтобы не перегрузить мышцы после паузы.
        </p>
        <button onclick="reopenCompletedDay()" class="w-full py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-emerald-400 font-semibold">
          ↻ Восстановить и пройти этот день
        </button>
      </div>
    `;
  } else if (!dayObj?.completed) {
    html += `
      <button onclick="openFinishModal()" class="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black tracking-wide shadow-lg shadow-emerald-950/30 transition">
        🏁 Завершить тренировку и обновить прогрессию
      </button>
      <button onclick="skipCurrentWorkout()" class="w-full py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 text-xs text-zinc-400 font-semibold transition">
        ⏭ Пропустить эту тренировку
      </button>
    `;
  } else {
    const sum = dayObj.summary || {};
    const rpeLabels = { easy: '😎 Легко', good: '🔥 В самый раз', hard: '🥵 Тяжело' };
    const miniMap = typeof renderMiniWorkoutMuscleMap === 'function' ? renderMiniWorkoutMuscleMap(dayObj.exercises) : '';
    html += `
      <div class="bg-[#13161c] border border-emerald-500/40 rounded-2xl p-4 space-y-3 animate-msg">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="w-6 h-6 rounded-full bg-emerald-500 text-zinc-950 font-black text-xs flex items-center justify-center">✓</span>
            <div>
              <div class="text-xs font-bold text-white">Тренировка завершена</div>
              <div class="text-[10px] text-zinc-400">${sum.date || 'Сегодня'} · Время: ${sum.durationStr || '00:00'}</div>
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

        ${miniMap}

        ${sum.note ? `<div class="text-[11px] text-zinc-300 bg-zinc-950/80 border border-zinc-800 rounded-xl p-2.5">💬 Твой отзыв: ${sum.note}</div>` : ''}
        ${sum.aiTip ? `<div class="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-2.5 leading-relaxed">🤖 <span class="font-bold">Тренер ИИ:</span> ${sum.aiTip}</div>` : ''}

        <button onclick="reopenCompletedDay()" class="w-full py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-400 hover:text-zinc-200 font-medium">
          ↻ Сбросить и пройти этот день заново
        </button>
      </div>
    `;
  }

  if (plan?.weeksCount > 1 && (isAllPlanClosed || (isLastWeek && (dayObj?.completed || dayObj?.skipped)))) {
    html += `
      <div class="bg-gradient-to-br from-emerald-500/15 to-teal-500/10 border border-emerald-500/40 rounded-2xl p-4 space-y-2.5 animate-msg">
        <div class="text-xs font-black text-emerald-400 uppercase tracking-wider">Время нового цикла</div>
        <div class="text-sm font-bold text-white">Сформировать программу на следующий месяц?</div>
        <p class="text-[11px] text-zinc-300 leading-relaxed">
          ИИ учтёт реально пройденные тренировки, пропущенные дни и твои рабочие веса, чтобы выстроить адекватную прогрессию.
        </p>
        <button onclick="openCycleCompleteModal()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-black">
          🚀 Подвести итоги и собрать план на новый месяц
        </button>
      </div>
    `;
  }

  box.innerHTML = html;
}

function getCurrentSessionKey() {
  const plan = getActivePlan();
  return `${plan?.id || 'plan'}_w${state.activeWeek}_d${state.activeDay}`;
}

function purgeCurrentDayFromHistory(dayObj) {
  const plan = getActivePlan();
  const sessionKey = getCurrentSessionKey();
  const expectedDayTitle = `Нед ${state.activeWeek + 1} · ${dayObj.dayName} (${dayObj.focus})`;
  const histId = dayObj.summary?.historyId;

  state.workoutHistory = state.workoutHistory.filter(h => {
    if (histId && h.id === histId) return false;
    if (h.sessionKey && h.sessionKey === sessionKey) return false;
    if (h.dayTitle === expectedDayTitle && h.planTitle === plan?.title) return false;
    return true;
  });
}

function reopenCompletedDay() {
  const dayObj = getCurrentDayObj();
  if (!dayObj) return;

  purgeCurrentDayFromHistory(dayObj);

  dayObj.completed = false;
  dayObj.skipped = false;
  dayObj.skipReason = '';
  dayObj.summary = null;
  dayObj.sessionTimer = { isRunning: false, startedAt: null, elapsedSeconds: 0 };
  dayObj.exercises.forEach(ex => {
    ex.sets.forEach(s => { s.done = false; s.rpe = 'good'; });
  });
  saveState();
  renderAll();
  haptic('light');
}

function updateSet(exIdx, sIdx, field, val) {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  getCurrentExercises()[exIdx].sets[sIdx][field] = Number(val);
  saveState();
}

function toggleSet(exIdx, sIdx) {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  const st = ensureSessionTimerObj(dayObj);
  if (!st.isRunning && !st.startedAt) {
    st.isRunning = true;
    st.startedAt = Date.now();
  }
  const set = getCurrentExercises()[exIdx].sets[sIdx];
  set.done = !set.done;
  if (set.done && !set.rpe) set.rpe = 'good';
  haptic(set.done ? 'medium' : 'light');
  if (set.done) startTimer(state.defaultRest);
  saveState();
  renderExercises();
  renderSessionTrackerBar();
}

function resetWorkout() {
  const dayObj = getCurrentDayObj();
  if (dayObj?.completed || dayObj?.skipped) return;
  dayObj.sessionTimer = { isRunning: false, startedAt: null, elapsedSeconds: 0 };
  getCurrentExercises().forEach(ex => {
    ex.sets.forEach(s => { s.done = false; s.rpe = 'good'; });
  });
  stopTimer();
  saveState();
  renderExercises();
  renderSessionTrackerBar();
  setStatus('Подходы и таймер текущего дня сброшены');
  haptic('light');
}

// ================= ЗАВЕРШЕНИЕ ТРЕНИРОВКИ И АДАПТАЦИЯ ПОД СЛЕДУЮЩИЕ СЕССИИ =================
let selectedSessionRpe = 'good';
let dislikedExercisesSet = new Set();

function calcWorkoutMetrics(dayObj) {
  const exercises = dayObj?.exercises || [];
  const elapsedSec = getLiveSessionSeconds(dayObj);
  let doneSets = 0;
  let totalTonnage = 0;

  exercises.forEach(ex => {
    const exType = detectExerciseType(ex.name, ex.type);
    ex.sets.forEach(s => {
      if (s.done) {
        doneSets++;
        if (exType === 'weighted') {
          totalTonnage += (Number(s.weight) || 0) * (Number(s.reps) || 0);
        }
      }
    });
  });

  const calories = calcLiveCalories(dayObj, elapsedSec);

  return {
    doneSets,
    tonnage: Math.round(totalTonnage),
    calories,
    elapsedSec,
    durationStr: formatDurationHms(elapsedSec)
  };
}

function openFinishModal() {
  const dayObj = getCurrentDayObj();
  const metrics = calcWorkoutMetrics(dayObj);
  dislikedExercisesSet = new Set();

  document.getElementById('finish-stats-summary').innerHTML = `
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Время</div>
      <div class="text-xs font-bold text-white">${metrics.durationStr}</div>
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
  if (currentDay.completed || currentDay.skipped) return;

  const statusEl = document.getElementById('finish-ai-status');
  const aiBtn = document.getElementById('finish-apply-ai-btn');
  const metrics = calcWorkoutMetrics(currentDay);
  const dateStr = new Date().toLocaleDateString('ru-RU');
  const userNote = document.getElementById('finish-note-input')?.value.trim() || '';
  const dislikedList = Array.from(dislikedExercisesSet);
  const histId = `hist_${Date.now()}`;

  currentDay.sessionTimer = {
    isRunning: false,
    startedAt: null,
    elapsedSeconds: metrics.elapsedSec
  };

  const detailedExercises = currentDay.exercises.map(ex => {
    const exType = detectExerciseType(ex.name, ex.type);
    const doneSetsList = ex.sets.filter(s => s.done);
    const workingSets = doneSetsList.length > 0 ? doneSetsList : ex.sets;
    return {
      name: ex.name,
      muscle: sanitizeMuscleLabel(ex.muscle),
      type: exType,
      weight: exType === 'weighted' ? (workingSets[0]?.weight ?? 0) : 0,
      reps: workingSets[0]?.reps || 10,
      setsCount: workingSets.length,
      setsDetail: workingSets.map(s => ({
        weight: exType === 'weighted' ? (s.weight ?? 0) : 0,
        reps: s.reps,
        rpe: s.rpe || 'good'
      })),
      disliked: dislikedList.includes(ex.name)
    };
  });

  currentDay.completed = true;
  currentDay.summary = {
    historyId: histId,
    date: dateStr,
    doneSets: metrics.doneSets,
    tonnage: metrics.tonnage,
    calories: metrics.calories,
    durationStr: metrics.durationStr,
    rpe: selectedSessionRpe,
    note: userNote
  };

  purgeCurrentDayFromHistory(currentDay);

  state.workoutHistory.unshift({
    id: histId,
    sessionKey: getCurrentSessionKey(),
    completedAt: Date.now(),
    date: dateStr,
    planTitle: plan.title,
    dayTitle: `Нед ${state.activeWeek + 1} · ${currentDay.dayName} (${currentDay.focus})`,
    doneSets: metrics.doneSets,
    tonnage: metrics.tonnage,
    calories: metrics.calories,
    durationStr: metrics.durationStr,
    rpe: selectedSessionRpe,
    note: userNote,
    exercises: detailedExercises
  });

  if (useAI) {
    aiBtn.disabled = true;
    statusEl.className = 'text-[11px] text-center text-emerald-400 min-h-[16px]';
    statusEl.textContent = 'ИИ анализирует подходы, восстановление и корректирует ближайшие тренировки...';

    try {
      // Ближайшая следующая тренировка по графику (в этой же неделе или первый день следующей)
      let nextSessionDay = currentWeek.days[state.activeDay + 1] || null;
      if (!nextSessionDay || nextSessionDay.completed || nextSessionDay.skipped) {
        const nextWeekFirst = plan.weeks[state.activeWeek + 1]?.days?.[0] || null;
        nextSessionDay = (nextWeekFirst && !nextWeekFirst.completed && !nextWeekFirst.skipped) ? nextWeekFirst : null;
      }

      // Такой же день на следующей неделе (для плановой прогрессии)
      let nextWeekSameDay = plan.weeks[state.activeWeek + 1]?.days?.[state.activeDay] || null;
      if (nextWeekSameDay === nextSessionDay || nextWeekSameDay?.completed || nextWeekSameDay?.skipped) {
        nextWeekSameDay = null;
      }

      const skippedInWeek = currentWeek.days.filter(d => d.skipped).map(d => `${d.dayName} (${d.focus})`);
      const recoverySnapshot = typeof getRecoverySummaryForAI === 'function' ? getRecoverySummaryForAI() : null;

      const summary = detailedExercises.map(ex => ({
        name: ex.name,
        type: ex.type,
        setsRpe: ex.setsDetail,
        replaceRequested: ex.disliked
      }));

      const nextSessionCurrentEx = nextSessionDay
        ? nextSessionDay.exercises.map(ex => ({
            name: ex.name,
            muscle: ex.muscle,
            type: detectExerciseType(ex.name, ex.type),
            weight: ex.sets[0]?.weight ?? 0,
            reps: ex.sets[0]?.reps || 10,
            setsCount: ex.sets.length
          }))
        : null;

      const parsed = await callAI([
        {
          role: 'system',
          content: `Ты тренер по силовой прогрессии и восстановлению.
Проанализируй завершённую тренировку по каждому подходу (setsRpe: easy=легко, good=норм, hard=тяжело), заметку ученика и текущую карту восстановления мышц.
1. Если передана ближайшая следующая тренировка (nextSessionPlan) — скорректируй её в "nextSessionExercises" (подними веса/повторы, если сегодня всё было легко, или бережно разгрузи уставшие мышцы, если восстановление низкое; замени упражнения из replaceRequested).
2. В "nextWeekExercises" дай обновлённый вариант сегодняшнего дня на следующую неделю с прогрессией.
Отвечай ТОЛЬКО валидным JSON:
{
  "nextSessionExercises": [{"name":"Название на русском","enName":"Exact English Exercise Name","type":"weighted","muscle":"Мышца","weight":25,"reps":10,"setsCount":3}],
  "nextWeekExercises": [{"name":"Название на русском","enName":"Exact English Exercise Name","type":"weighted","muscle":"Мышца","weight":25,"reps":10,"setsCount":3}],
  "nextDayTip": "короткий вывод и совет на следующую тренировку"
}
Поле "type": "weighted", "bodyweight" (отжимания, подтягивания, брусья — weight: 0), "cardio" (weight: 0), "plank" (weight: 0).`
        },
        {
          role: 'user',
          content: `Цели: ${getGoalNamesText()}. Общая оценка сегодня: ${selectedSessionRpe}. Пропущенные дни в неделе: ${skippedInWeek.join(', ') || 'нет'}. Заметка: "${userNote || 'нет'}". Детали сегодняшних подходов: ${JSON.stringify(summary)}. Восстановление мышц сейчас: ${JSON.stringify(recoverySnapshot)}. Ближайшая следующая тренировка (${nextSessionDay ? `${nextSessionDay.dayName} · ${nextSessionDay.focus}` : 'нет'}): ${JSON.stringify(nextSessionCurrentEx)}. Оборудование: ${state.profile.equipment.join(', ')}. Травмы: ${state.profile.injuries || 'нет'}.`
        }
      ], 0.35);

      const mapAiExercises = (list, prefixLabel, idPrefix) => list.map((adj, idx) => {
        const exType = detectExerciseType(adj.name, adj.type);
        const newW = exType === 'weighted' ? Math.max(Number(adj.weight) || 0, 0) : 0;
        const newR = Number(adj.reps) || (exType === 'cardio' ? 15 : 10);
        const newSets = exType === 'cardio' ? 1 : Math.min(Math.max(Number(adj.setsCount) || 3, 2), 6);

        const label = exType === 'cardio'
          ? `${prefixLabel}: ${newR} мин`
          : (exType === 'bodyweight' || newW === 0
            ? `${prefixLabel}: свой вес × ${newR}`
            : `${prefixLabel}: ${newW} кг × ${newR}`);

        return {
          id: `${idPrefix}_${Date.now()}_${idx}`,
          name: String(adj.name || 'Упражнение'),
          enName: String(adj.enName || ''),
          type: exType,
          muscle: sanitizeMuscleLabel(adj.muscle || 'Мышцы'),
          lastResult: label,
          sets: Array.from({ length: newSets }, () => ({ weight: newW, reps: newR, done: false, rpe: 'good' }))
        };
      });

      if (nextSessionDay && Array.isArray(parsed?.nextSessionExercises) && parsed.nextSessionExercises.length > 0) {
        nextSessionDay.exercises = mapAiExercises(parsed.nextSessionExercises, 'Адаптация ИИ', 'next');
      }

      if (nextWeekSameDay && Array.isArray(parsed?.nextWeekExercises) && parsed.nextWeekExercises.length > 0) {
        nextWeekSameDay.exercises = mapAiExercises(parsed.nextWeekExercises, 'Прогрессия ИИ', 'prog');
      }

      if (parsed?.nextDayTip) {
      currentDay.summary.aiTip = parsed.nextDayTip;
      if (state.workoutHistory[0]?.id === histId) {
        state.workoutHistory[0].aiTip = parsed.nextDayTip;
      }
    }
    setStatus('Ближайшая тренировка и следующая неделя адаптированы!');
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

// ================= ИТОГИ ЦИКЛА И НОВЫЙ МЕСЯЦ =================
function getPlanProgressStats(plan) {
  let completedCount = 0;
  let skippedCount = 0;
  let remainingCount = 0;
  let totalTonnage = 0;
  let totalKcal = 0;
  const completedSessions = [];
  const skippedSessions = [];

  plan.weeks.forEach(w => {
    w.days.forEach(d => {
      if (d.completed) {
        completedCount++;
        totalTonnage += Number(d.summary?.tonnage) || 0;
        totalKcal += Number(d.summary?.calories) || 0;
        completedSessions.push({
          week: w.weekNumber,
          day: d.dayName,
          focus: d.focus,
          rpe: d.summary?.rpe || 'good',
          exercises: d.exercises.map(ex => ({
            name: ex.name,
            type: detectExerciseType(ex.name, ex.type),
            sets: ex.sets.map(s => ({ weight: s.weight, reps: s.reps, rpe: s.rpe || 'good' }))
          }))
        });
      } else if (d.skipped) {
        skippedCount++;
        skippedSessions.push(`Нед ${w.weekNumber} · ${d.dayName} (${d.focus})`);
      } else {
        remainingCount++;
      }
    });
  });

  return {
    completedCount,
    skippedCount,
    remainingCount,
    totalTonnage,
    totalKcal,
    completedSessions,
    skippedSessions
  };
}

function openCycleCompleteModal() {
  const plan = getActivePlan();
  if (!plan) return;
  const stats = getPlanProgressStats(plan);
  const wAnalytics = calcWeightAnalytics();

  document.getElementById('cycle-stats-grid').innerHTML = `
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Пройдено</div>
      <div class="text-xs font-bold text-emerald-400">${stats.completedCount}</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Пропущено</div>
      <div class="text-xs font-bold text-rose-400">${stats.skippedCount}</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Тоннаж</div>
      <div class="text-xs font-bold text-white">${stats.totalTonnage} кг</div>
    </div>
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Сожжено</div>
      <div class="text-xs font-bold text-amber-400">~${stats.totalKcal} ккал</div>
    </div>
  `;

  const curW = wAnalytics.avg7;
  const tarW = Number(state.profile.targetWeight) || curW;
  const diff = Math.abs(curW - tarW);
  const mainGoalId = state.profile.goals?.[0] || 'build_muscle';

  const totalPassed = stats.completedCount + stats.skippedCount;
  const adherenceRatio = totalPassed > 0 ? Math.max(stats.completedCount / totalPassed, 0.4) : 1;

  let forecastHtml = '';
  if (diff >= 1) {
    const baseRate = mainGoalId === 'lose_fat' ? 0.65 : 0.35;
    const realRate = (wAnalytics.weeklyPace && Math.abs(wAnalytics.weeklyPace) >= 0.15)
      ? Math.abs(wAnalytics.weeklyPace)
      : Math.max(Number((baseRate * adherenceRatio).toFixed(2)), 0.25);
    const estWeeks = Math.ceil(diff / realRate);
    const estMonths = Math.max(1, Math.round(estWeeks / 4.3));
    forecastHtml = `
      <div class="font-bold text-emerald-400">🎯 Прогноз достижения цели (${curW} → ${tarW} кг)</div>
      <p class="text-zinc-300 leading-relaxed">
        С учётом твоей динамики веса и регулярности (${stats.completedCount} выполнено, ${stats.skippedCount} пропущено) темп составит ~${realRate} кг/нед. Ориентировочный срок выхода на целевой вес: <span class="text-white font-bold">~${estWeeks} нед. (${estMonths} мес.)</span>.
      </p>
    `;
  } else {
    forecastHtml = `
      <div class="font-bold text-emerald-400">🎯 Прогноз прогрессии</div>
      <p class="text-zinc-300 leading-relaxed">
        Новый цикл подстроит стартовые веса под твои реальные результаты (${stats.completedCount} сессий) и плавно компенсирует пропущенные дни.
      </p>
    `;
  }

  document.getElementById('cycle-forecast-box').innerHTML = forecastHtml;
  document.getElementById('cycle-ai-status').textContent = stats.remainingCount > 0
    ? `Оставшиеся ${stats.remainingCount} дн. текущего плана будут закрыты досрочно.`
    : '';
  document.getElementById('cycle-complete-modal').classList.remove('hidden');
  haptic('medium');
}

function closeCycleCompleteModal() {
  document.getElementById('cycle-complete-modal').classList.add('hidden');
}

async function generateNextMonthProgram() {
  const btn = document.getElementById('generate-next-cycle-btn');
  const statusEl = document.getElementById('cycle-ai-status');
  const prevPlan = getActivePlan();
  const stats = getPlanProgressStats(prevPlan);
  const wAnalytics = calcWeightAnalytics();

  btn.disabled = true;
  btn.textContent = 'ИИ строит следующий месяц с прогрессией...';
  statusEl.className = 'text-[11px] text-center text-emerald-400 min-h-[16px]';
  statusEl.textContent = 'Анализирую выполненные тренировки, динамику веса и оценки подходов...';

  try {
    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты элитный персональный тренер. Ученик завершил текущий цикл (возможно досрочно). На основе реально выполненных тренировок, их оценок по подходам (easy/good/hard), динамики веса тела и списка пропущенных дней составь НОВУЮ программу на следующий месяц (4 недели) с адекватной прогрессией. Отвечай ТОЛЬКО валидным JSON: {"planTitle":"Название нового цикла","days":[{"dayName":"Пн","focus":"Фокус дня","exercises":[{"name":"Упражнение на русском","enName":"Exact English Exercise Name","type":"weighted","muscle":"Мышца","weight":30,"reps":10,"setsCount":3}]}]}. Поле "type": "weighted", "bodyweight" (weight: 0), "cardio" (weight: 0), "plank" (weight: 0).'
      },
      {
        role: 'user',
        content: `Цели (по приоритету): ${getGoalNamesText()}. Актуальный средний вес: ${wAnalytics.avg7} кг (изменение за период: ${wAnalytics.totalDelta} кг, цель: ${state.profile.targetWeight} кг). График ${state.profile.frequency} дн/нед (${state.profile.days.join(', ')}), оборудование: ${state.profile.equipment.join(', ')}, травмы: ${state.profile.injuries || 'нет'}. Прошлый план: "${prevPlan.title}". Выполнено сессий: ${stats.completedCount}, пропущено: ${stats.skippedCount} (${stats.skippedSessions.join('; ') || 'нет'}). Детали выполненных тренировок: ${JSON.stringify(stats.completedSessions.slice(-8))}.`
      }
    ], 0.5);

    if (!Array.isArray(parsed?.days) || parsed.days.length === 0) {
      throw new Error('Не удалось сгенерировать новый цикл. Попробуй ещё раз.');
    }

    prevPlan.weeks.forEach(w => {
      w.days.forEach(d => {
        if (!d.completed && !d.skipped) {
          d.skipped = true;
          d.skipReason = 'early_finish';
        }
      });
    });

    const dayIndexMap = { 'Пн': 0, 'Вт': 1, 'Ср': 2, 'Чт': 3, 'Пт': 4, 'Сб': 5, 'Вс': 6 };
    const now = new Date();
    const todayDow = (now.getDay() + 6) % 7;
    const mondayBase = new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayDow);

    const weeks = [1, 2, 3, 4].map(weekNum => ({
      weekNumber: weekNum,
      days: parsed.days.map((d, dIdx) => {
        const dName = String(d.dayName || WEEK_DAYS[dIdx] || `День ${dIdx + 1}`);
        const offsetDow = dayIndexMap[dName] !== undefined ? dayIndexMap[dName] : dIdx;
        const targetDate = new Date(mondayBase.getFullYear(), mondayBase.getMonth(), mondayBase.getDate() + (weekNum - 1) * 7 + offsetDow);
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
                  : `Новый цикл · План: ${progWeight} кг × ${progReps}`);

            return {
              id: `c2_${Date.now()}_w${weekNum}_d${dIdx}_${exIdx}`,
              name: String(ex.name || 'Упражнение'),
              enName: String(ex.enName || ''),
              type: exType,
              muscle: sanitizeMuscleLabel(ex.muscle || 'Мышцы'),
              lastResult: `Нед ${weekNum} · ${planLabel}`,
              sets: Array.from({ length: progSets }, () => ({ weight: progWeight, reps: progReps, done: false, rpe: 'good' }))
            };
          })
        };
      })
    }));

    const nextPlan = {
      id: `plan_${Date.now()}`,
      title: String(parsed.planTitle || 'Новый цикл · Прогрессия'),
      type: 'plan',
      createdAt: new Date().toLocaleDateString('ru-RU'),
      weeksCount: 4,
      weeks
    };

    const todayIso = getTodayIsoDate();
    const firstValidDayIdx = Math.max(weeks[0].days.findIndex(d => d.scheduledDate >= todayIso), 0);

    state.plans.unshift(nextPlan);
    state.activePlanId = nextPlan.id;
    state.activeWeek = 0;
    state.activeDay = firstValidDayIdx;
    saveState();

    closeCycleCompleteModal();
    renderAll();
    setStatus(`Новый цикл «${nextPlan.title}» готов!`);
    haptic('success');
  } catch (err) {
    statusEl.className = 'text-[11px] text-center text-rose-400 min-h-[16px]';
    statusEl.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = '🚀 Завершить этот план и собрать новый месяц (ИИ)';
  }
}

// ================= МОДАЛКА СВОДКИ ИЗ ЖУРНАЛА =================
function openHistoryDetailModal(histIdx) {
  const item = state.workoutHistory[histIdx];
  if (!item) return;

  const rpeLabels = { easy: '😎 Легко', good: '🔥 В самый раз', hard: '🥵 Тяжело' };
  const shortRpe = { easy: 'Л', good: 'Н', hard: 'Т' };

  document.getElementById('hd-date').textContent = `${item.date} · ${rpeLabels[item.rpe] || '🔥 В самый раз'}`;
  document.getElementById('hd-title').textContent = item.dayTitle;
  document.getElementById('hd-plan').textContent = `Программа: ${item.planTitle}`;

  document.getElementById('hd-metrics').innerHTML = `
    <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
      <div class="text-[10px] text-zinc-500">Время</div>
      <div class="text-xs font-bold text-white">${item.durationStr || (item.doneSets ? `${item.doneSets} сет.` : '—')}</div>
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
    const miniMapHtml = typeof renderMiniWorkoutMuscleMap === 'function'
      ? renderMiniWorkoutMuscleMap(item.exercises)
      : '';
    exList.innerHTML = miniMapHtml + item.exercises.map(ex => {
      const exType = detectExerciseType(ex.name, ex.type);
      const setsText = Array.isArray(ex.setsDetail) && ex.setsDetail.length > 0
        ? ex.setsDetail.map(s => {
            const mark = s.rpe ? `(${shortRpe[s.rpe] || 'Н'})` : '';
            if (exType === 'cardio') return `${s.reps} мин ${mark}`;
            if (exType === 'plank') return `${s.reps} сек ${mark}`;
            if (exType === 'bodyweight' || s.weight === 0) return `${s.reps} повт ${mark}`;
            return `${s.weight}×${s.reps} ${mark}`;
          }).join(' · ')
        : (exType === 'cardio' ? `${ex.reps} мин` : `${ex.setsCount} × ${ex.reps}`);

      return `
        <div class="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${ex.name}</div>
            <div class="text-[11px] text-zinc-400 mt-0.5">${setsText}</div>
          </div>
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

function deleteHistoryItem(histIdx) {
  state.workoutHistory.splice(histIdx, 1);
  saveState();
  renderAll();
  haptic('light');
}

// ================= ТАЙМЕР ОТДЫХА МЕЖДУ ПОДХОДАМИ =================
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

// ================= УПРАВЛЕНИЕ ПЛАНАМИ, УДАЛЕНИЕ ПОСЛЕДНЕГО И СБРОС АККАУНТА =================
function switchActivePlan(planId) {
  state.activePlanId = planId;
  state.activeWeek = 0;
  state.activeDay = 0;
  syncCalendarAndAutoSkip();
  saveState();
  renderAll();
  switchTab('workout');
  haptic('medium');
}

function deletePlan(planId) {
  state.plans = state.plans.filter(p => p.id !== planId);
  delete state.coachChatsByPlan[planId];

  if (state.plans.length === 0) {
    state.activePlanId = '';
    state.activeWeek = 0;
    state.activeDay = 0;
    saveState();
    haptic('medium');
    openOnboarding(false, 'mode');
    return;
  }

  if (state.activePlanId === planId) {
    state.activePlanId = state.plans[0].id;
    state.activeWeek = 0;
    state.activeDay = 0;
  }
  saveState();
  renderAll();
  haptic('light');
}

function resetFullAccount() {
  const confirmed = confirm('Точно сбросить весь аккаунт, планы, дневник питания, историю веса и переписку с тренером? Вы начнёте с чистого листа.');
  if (!confirmed) return;

  localStorage.removeItem('setlab_onboarded');
  localStorage.removeItem('setlab_profile');
  localStorage.removeItem('setlab_plans');
  localStorage.removeItem('setlab_active_plan_id');
  localStorage.removeItem('setlab_active_week');
  localStorage.removeItem('setlab_active_day');
  localStorage.removeItem('setlab_rest');
  localStorage.removeItem('setlab_daily_gen');
  localStorage.removeItem('setlab_history');
  localStorage.removeItem('setlab_coach_chat');
  localStorage.removeItem('setlab_coach_chats_by_plan');
  localStorage.removeItem('setlab_weight_log');
  localStorage.removeItem('setlab_nutrition_log');
  localStorage.removeItem('setlab_water_log');
  localStorage.removeItem('setlab_custom_macros');

  haptic('success');
  location.reload();
}

function renderSettings() {
  renderWeightTracker();

  const activePlan = getActivePlan();
  const finishCycleBtn = document.getElementById('settings-finish-cycle-btn');
  if (finishCycleBtn) {
    finishCycleBtn.classList.toggle('hidden', !activePlan || activePlan.weeksCount <= 1);
  }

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
        <button onclick="deletePlan('${p.id}')" title="Удалить программу" class="text-xs text-zinc-500 hover:text-rose-400 px-2 py-1">✕</button>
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
          <button onclick="event.stopPropagation(); deleteHistoryItem(${idx})" title="Удалить запись" class="text-xs text-zinc-500 hover:text-rose-400 px-1.5 py-0.5">✕</button>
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

function closeAllOpenModals() {
  const modalIds = [
    'mealplan-modal',
    'food-scanner-modal',
    'food-hint-modal',
    'macro-targets-modal',
    'weight-modal',
    'add-exercise-modal',
    'exercise-modal',
    'image-zoom-modal',
    'cycle-complete-modal',
    'history-detail-modal',
    'finish-modal'
  ];
  modalIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
  if (typeof stopLiveCamera === 'function') stopLiveCamera();
  document.body.style.overflow = '';
}

function switchTab(tab) {
  closeAllOpenModals();

  document.getElementById('tab-progress').classList.toggle('hidden', tab !== 'progress');
  document.getElementById('tab-workout').classList.toggle('hidden', tab !== 'workout');
  document.getElementById('tab-coach').classList.toggle('hidden', tab !== 'coach');
  document.getElementById('tab-nutrition').classList.toggle('hidden', tab !== 'nutrition');
  document.getElementById('tab-settings').classList.toggle('hidden', tab !== 'settings');

  const navIds = ['progress', 'workout', 'nutrition', 'settings'];
  navIds.forEach(id => {
    const el = document.getElementById(`nav-${id}`);
    if (el) {
      el.className = `flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition ${tab === id ? 'text-emerald-400' : 'text-zinc-500'}`;
    }
  });

  const coachCircle = document.getElementById('nav-coach-circle');
  if (coachCircle) {
    coachCircle.className = tab === 'coach'
      ? 'w-[52px] h-[52px] rounded-full bg-emerald-400 text-zinc-950 flex flex-col items-center justify-center shadow-lg shadow-emerald-400/50 border-4 border-[#090a0d] ring-2 ring-emerald-400/60 transition active:scale-95'
      : 'w-[52px] h-[52px] rounded-full bg-emerald-500 text-zinc-950 flex flex-col items-center justify-center shadow-lg shadow-emerald-500/30 border-4 border-[#090a0d] transition active:scale-95';
  }

  if (tab === 'progress' && typeof renderProgressTab === 'function') renderProgressTab();
  if (tab === 'nutrition' && typeof renderNutritionTab === 'function') renderNutritionTab();
  if (tab === 'coach') renderCoachChat();
  haptic('light');
}

function renderAll() {
  if (!state.plans || state.plans.length === 0) {
    openOnboarding(false, 'mode');
    return;
  }
  renderMorningWeightBanner();
  syncCalendarAndAutoSkip();
  renderPlanNavigation();
  renderExercises();
  renderSettings();
  if (typeof renderNutritionTab === 'function') renderNutritionTab();
  if (typeof renderProgressTab === 'function') renderProgressTab();
}

if (!state.onboarded || !state.plans || state.plans.length === 0) {
  openOnboarding(false, 'mode');
} else {
  renderAll();
  switchTab('progress');
}