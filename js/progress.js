// Модуль прогресса и карты мышц SETLAB (гибрид StayActive + AFIT)

let muscleMapMode = 'recovery'; // 'recovery' | 'worked'
let selectedMuscleZoneId = 'chest';

const MUSCLE_ZONES = [
  { id: 'shoulders', label: 'Плечи', group: 'upper', baseHours: 48, keywords: ['дельт', 'плеч', 'жим стоя', 'жим сидя', 'армейск', 'мах', 'разведен', 'face pull', 'шраг'] },
  { id: 'chest', label: 'Грудь', group: 'upper', baseHours: 48, keywords: ['груд', 'жим лежа', 'жим лёжа', 'кроссовер', 'бабочк', 'отжиман', 'брусь'] },
  { id: 'back', label: 'Спина', group: 'upper', baseHours: 48, keywords: ['спин', 'тяг', 'подтягиван', 'широчайш', 'пуловер', 'гиперэкстенз'] },
  { id: 'arms', label: 'Руки', group: 'upper', baseHours: 36, keywords: ['бицепс', 'трицепс', 'молот', 'французск', 'сгибани', 'разгибани рук', 'предплеч'] },
  { id: 'core', label: 'Пресс и кор', group: 'core', baseHours: 36, keywords: ['пресс', 'кор', 'планк', 'скручиван', 'подъем ног', 'подъём ног'] },
  { id: 'quads', label: 'Квадрицепс', group: 'lower', baseHours: 72, keywords: ['квадрицепс', 'присед', 'жим ногами', 'гакк', 'выпад', 'сплит', 'разгибани ног'] },
  { id: 'glutes', label: 'Ягодицы', group: 'lower', baseHours: 72, keywords: ['ягодиц', 'мост', 'присед', 'выпад', 'румынск', 'станов'] },
  { id: 'hams', label: 'Задняя бедра', group: 'lower', baseHours: 72, keywords: ['бицепс бедра', 'румынск', 'станов', 'сгибани ног', 'икр', 'носк'] }
];

function setMuscleMapMode(mode) {
  muscleMapMode = mode;
  renderProgressTab();
  haptic('light');
}

function selectMuscleZone(zoneId) {
  selectedMuscleZoneId = zoneId;
  renderProgressTab();
  haptic('light');
}

// Расчёт восстановления и недельной нагрузки по каждой группе мышц
function calculateMuscleAnalytics() {
  const sleepHoursMap = { '<5ч': 4.5, '5-6ч': 5.5, '6-7ч': 6.5, '7-8ч': 7.5, '8+ч': 8.5 };
  const sleepH = sleepHoursMap[state.profile?.sleep] || 7.5;
  const sleepFactor = sleepH < 6 ? 1.25 : sleepH < 7 ? 1.1 : 0.95;

  const zoneData = {};
  MUSCLE_ZONES.forEach(z => {
    zoneData[z.id] = { fatigueScore: 0, workedSets: 0, exercises: new Set() };
  });

  (state.workoutHistory || []).slice(0, 10).forEach((h, idx) => {
    const rpeMult = h.rpe === 'hard' ? 1.25 : h.rpe === 'easy' ? 0.75 : 1.0;
    const estHoursAgo = Math.max(2, idx * 28);

    (h.exercises || []).forEach(ex => {
      const text = `${ex.name || ''} ${ex.muscle || ''}`.toLowerCase();
      const setsCount = Number(ex.setsCount) || ex.setsDetail?.length || 3;

      MUSCLE_ZONES.forEach(z => {
        if (z.keywords.some(kw => text.includes(kw))) {
          const effHours = z.baseHours * sleepFactor * rpeMult;
          const remainingRatio = Math.max(0, 1 - estHoursAgo / effHours);
          const addLoad = Math.min(85, setsCount * 13 * rpeMult) * remainingRatio;
          zoneData[z.id].fatigueScore = Math.min(92, zoneData[z.id].fatigueScore + addLoad);
          if (idx < 7) {
            zoneData[z.id].workedSets += setsCount;
            if (ex.name) zoneData[z.id].exercises.add(ex.name);
          }
        }
      });
    });
  });

  // Учитываем уже отмеченные подходы в текущей активной тренировке
  const activePlan = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const activeDay = activePlan?.weeks?.[state.activeWeek]?.days?.[state.activeDay];
  if (activeDay && !activeDay.completed) {
    (activeDay.exercises || []).forEach(ex => {
      const doneCount = (ex.sets || []).filter(s => s.done).length;
      if (doneCount <= 0) return;
      const text = `${ex.name || ''} ${ex.muscle || ''}`.toLowerCase();
      MUSCLE_ZONES.forEach(z => {
        if (z.keywords.some(kw => text.includes(kw))) {
          zoneData[z.id].fatigueScore = Math.min(90, zoneData[z.id].fatigueScore + doneCount * 12);
          zoneData[z.id].workedSets += doneCount;
          if (ex.name) zoneData[z.id].exercises.add(ex.name);
        }
      });
    });
  }

  const maxWorked = Math.max(1, ...MUSCLE_ZONES.map(z => zoneData[z.id].workedSets));

  const zones = MUSCLE_ZONES.map(z => {
    const d = zoneData[z.id];
    const readiness = Math.max(15, Math.min(100, Math.round(100 - d.fatigueScore)));
    const effHours = Math.round(z.baseHours * sleepFactor);
    const hoursLeft = readiness >= 95 ? 0 : Math.max(1, Math.round(((100 - readiness) / 100) * effHours));
    const intensity = d.workedSets === 0 ? 0 : Math.min(1, d.workedSets / Math.max(maxWorked, 6));
    return {
      ...z,
      readiness,
      hoursLeft,
      workedSets: d.workedSets,
      intensity,
      exercises: Array.from(d.exercises)
    };
  });

  const avgGroup = grp => {
    const list = zones.filter(z => z.group === grp);
    return list.length ? Math.round(list.reduce((s, i) => s + i.readiness, 0) / list.length) : 100;
  };

  const upperPct = avgGroup('upper');
  const corePct = avgGroup('core');
  const lowerPct = avgGroup('lower');
  const overallPct = Math.round((upperPct + corePct + lowerPct) / 3);
  const recovering = zones.filter(z => z.readiness < 85);
  const mostWorked = [...zones].filter(z => z.workedSets > 0).sort((a, b) => b.workedSets - a.workedSets).slice(0, 3);

  return { zones, upperPct, corePct, lowerPct, overallPct, recovering, mostWorked };
}

function getZoneFill(zone) {
  if (muscleMapMode === 'worked') {
    if (zone.workedSets === 0) return { fill: '#1e2430', opacity: 0.9, stroke: '#2e3748' };
    if (zone.intensity < 0.4) return { fill: '#2563eb', opacity: 0.55, stroke: '#3b82f6' };
    if (zone.intensity < 0.75) return { fill: '#3b82f6', opacity: 0.8, stroke: '#60a5fa' };
    return { fill: '#60a5fa', opacity: 0.95, stroke: '#93c5fd' };
  }
  // Режим восстановления (AFIT)
  if (zone.readiness < 50) return { fill: '#ef4444', opacity: 0.78, stroke: '#f87171' };
  if (zone.readiness < 80) return { fill: '#f59e0b', opacity: 0.72, stroke: '#fbbf24' };
  return { fill: '#10b981', opacity: 0.42, stroke: '#34d399' };
}

// Аккуратный анатомический двойной силуэт (Спереди + Сзади) в стиле StayActive
function renderDualAnatomicalSvg(analytics) {
  const zMap = {};
  analytics.zones.forEach(z => { zMap[z.id] = z; });

  const styleFor = id => {
    const z = zMap[id];
    const c = getZoneFill(z);
    const isSel = id === selectedMuscleZoneId;
    return `fill="${c.fill}" fill-opacity="${c.opacity}" stroke="${isSel ? '#ffffff' : c.stroke}" stroke-width="${isSel ? '2' : '1'}"`;
  };

  return `
    <div class="grid grid-cols-2 gap-2 items-center">
      <!-- СПЕРЕДИ -->
      <div class="text-center">
        <div class="text-[9px] uppercase tracking-widest text-zinc-500 font-bold mb-1">Спереди</div>
        <svg viewBox="0 0 140 250" class="w-full max-w-[132px] mx-auto select-none">
          <!-- Голова и шея -->
          <path d="M70 12 C61 12 58 21 59 30 C60 37 64 41 70 41 C76 41 80 37 81 30 C82 21 79 12 70 12 Z" fill="#1e2430" stroke="#334155" stroke-width="1"/>
          <path d="M64 40 L76 40 L78 50 L62 50 Z" fill="#1e2430"/>

          <!-- Плечи (дельты) -->
          <path onclick="selectMuscleZone('shoulders')" class="cursor-pointer transition-all"
            d="M46 52 C38 54 34 62 35 72 L45 70 L49 56 Z" ${styleFor('shoulders')}/>
          <path onclick="selectMuscleZone('shoulders')" class="cursor-pointer transition-all"
            d="M94 52 C102 54 106 62 105 72 L95 70 L91 56 Z" ${styleFor('shoulders')}/>

          <!-- Грудь (левая и правая грудные) -->
          <path onclick="selectMuscleZone('chest')" class="cursor-pointer transition-all"
            d="M49 54 C56 51 64 52 69 55 L69 78 C60 80 51 77 47 70 Z" ${styleFor('chest')}/>
          <path onclick="selectMuscleZone('chest')" class="cursor-pointer transition-all"
            d="M91 54 C84 51 76 52 71 55 L71 78 C80 80 89 77 93 70 Z" ${styleFor('chest')}/>

          <!-- Руки (бицепс + предплечья) -->
          <path onclick="selectMuscleZone('arms')" class="cursor-pointer transition-all"
            d="M35 73 L45 71 L43 102 L35 128 L29 126 L33 98 Z" ${styleFor('arms')}/>
          <path onclick="selectMuscleZone('arms')" class="cursor-pointer transition-all"
            d="M105 73 L95 71 L97 102 L105 128 L111 126 L107 98 Z" ${styleFor('arms')}/>

          <!-- Пресс и кор -->
          <path onclick="selectMuscleZone('core')" class="cursor-pointer transition-all"
            d="M52 80 L88 80 L85 124 C78 130 62 130 55 124 Z" ${styleFor('core')}/>
          <line x1="70" y1="82" x2="70" y2="124" stroke="#090a0d" stroke-width="1" opacity="0.5"/>
          <line x1="56" y1="94" x2="84" y2="94" stroke="#090a0d" stroke-width="1" opacity="0.4"/>
          <line x1="57" y1="108" x2="83" y2="108" stroke="#090a0d" stroke-width="1" opacity="0.4"/>

          <!-- Квадрицепсы (передняя поверхность бедра) -->
          <path onclick="selectMuscleZone('quads')" class="cursor-pointer transition-all"
            d="M52 128 L68 132 L66 184 L55 184 C50 166 49 145 52 128 Z" ${styleFor('quads')}/>
          <path onclick="selectMuscleZone('quads')" class="cursor-pointer transition-all"
            d="M88 128 L72 132 L74 184 L85 184 C90 166 91 145 88 128 Z" ${styleFor('quads')}/>

          <!-- Голени -->
          <path onclick="selectMuscleZone('hams')" class="cursor-pointer transition-all"
            d="M55 188 L66 188 L63 236 L55 236 C53 218 53 202 55 188 Z" ${styleFor('hams')}/>
          <path onclick="selectMuscleZone('hams')" class="cursor-pointer transition-all"
            d="M85 188 L74 188 L77 236 L85 236 C87 218 87 202 85 188 Z" ${styleFor('hams')}/>
        </svg>
      </div>

      <!-- СЗАДИ -->
      <div class="text-center">
        <div class="text-[9px] uppercase tracking-widest text-zinc-500 font-bold mb-1">Сзади</div>
        <svg viewBox="0 0 140 250" class="w-full max-w-[132px] mx-auto select-none">
          <!-- Голова и шея -->
          <path d="M70 12 C61 12 58 21 59 30 C60 37 64 41 70 41 C76 41 80 37 81 30 C82 21 79 12 70 12 Z" fill="#1e2430" stroke="#334155" stroke-width="1"/>
          <path d="M64 40 L76 40 L78 50 L62 50 Z" fill="#1e2430"/>

          <!-- Задние дельты -->
          <path onclick="selectMuscleZone('shoulders')" class="cursor-pointer transition-all"
            d="M46 52 C38 54 34 62 35 72 L45 70 L49 56 Z" ${styleFor('shoulders')}/>
          <path onclick="selectMuscleZone('shoulders')" class="cursor-pointer transition-all"
            d="M94 52 C102 54 106 62 105 72 L95 70 L91 56 Z" ${styleFor('shoulders')}/>

          <!-- Спина (трапеция + широчайшие + поясница) -->
          <path onclick="selectMuscleZone('back')" class="cursor-pointer transition-all"
            d="M50 52 L70 47 L90 52 L93 74 L84 114 L70 118 L56 114 L47 74 Z" ${styleFor('back')}/>
          <line x1="70" y1="50" x2="70" y2="116" stroke="#090a0d" stroke-width="1.2" opacity="0.5"/>

          <!-- Трицепсы и предплечья -->
          <path onclick="selectMuscleZone('arms')" class="cursor-pointer transition-all"
            d="M35 73 L45 71 L43 102 L35 128 L29 126 L33 98 Z" ${styleFor('arms')}/>
          <path onclick="selectMuscleZone('arms')" class="cursor-pointer transition-all"
            d="M105 73 L95 71 L97 102 L105 128 L111 126 L107 98 Z" ${styleFor('arms')}/>

          <!-- Ягодицы -->
          <path onclick="selectMuscleZone('glutes')" class="cursor-pointer transition-all"
            d="M52 117 L69 120 L68 144 C59 147 51 143 50 132 Z" ${styleFor('glutes')}/>
          <path onclick="selectMuscleZone('glutes')" class="cursor-pointer transition-all"
            d="M88 117 L71 120 L72 144 C81 147 89 143 90 132 Z" ${styleFor('glutes')}/>

          <!-- Задняя поверхность бедра -->
          <path onclick="selectMuscleZone('hams')" class="cursor-pointer transition-all"
            d="M51 145 L68 146 L66 184 L55 184 Z" ${styleFor('hams')}/>
          <path onclick="selectMuscleZone('hams')" class="cursor-pointer transition-all"
            d="M89 145 L72 146 L74 184 L85 184 Z" ${styleFor('hams')}/>

          <!-- Икры -->
          <path onclick="selectMuscleZone('hams')" class="cursor-pointer transition-all"
            d="M55 188 L66 188 L63 236 L55 236 C52 216 53 200 55 188 Z" ${styleFor('hams')}/>
          <path onclick="selectMuscleZone('hams')" class="cursor-pointer transition-all"
            d="M85 188 L74 188 L77 236 L85 236 C88 216 87 200 85 188 Z" ${styleFor('hams')}/>
        </svg>
      </div>
    </div>
  `;
}

// 3 концентрических кольца активности (как в StayActive: Упражнения, Тренировки, Повторы)
function renderActivityRingsSvg(exPct, workPct, repsPct) {
  const ring = (r, pct, color, bg) => {
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, pct));
    const offset = c - (clamped / 100) * c;
    return `
      <circle cx="54" cy="54" r="${r}" fill="none" stroke="${bg}" stroke-width="9"/>
      <circle cx="54" cy="54" r="${r}" fill="none" stroke="${color}" stroke-width="9"
        stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
        transform="rotate(-90 54 54)"/>
    `;
  };
  return `
    <svg viewBox="0 0 108 108" class="w-24 h-24 shrink-0">
      ${ring(44, exPct, '#f43f5e', '#3f1d24')}
      ${ring(32, workPct, '#10b981', '#14332a')}
      ${ring(20, repsPct, '#38bdf8', '#152a38')}
    </svg>
  `;
}

// Статистика текущей недели в стиле StayActive
function calculateStayActiveWeekStats() {
  const plan = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const currentWeek = plan?.weeks?.[state.activeWeek] || plan?.weeks?.[0];
  const weekDays = currentWeek?.days || [];
  const targetWorkouts = weekDays.length || state.profile?.frequency || 3;

  let doneWorkouts = 0;
  let totalExercises = 0;
  let totalReps = 0;

  weekDays.forEach(d => {
    if (d.completed) {
      doneWorkouts++;
      (d.exercises || []).forEach(ex => {
        totalExercises++;
        (ex.sets || []).forEach(s => {
          if (s.done) totalReps += Number(s.reps) || 0;
        });
      });
    }
  });

  // Если в текущем плане ещё 0 завершённых, но в журнале уже есть сессии, подтянем последнюю
  if (doneWorkouts === 0 && (state.workoutHistory || []).length > 0) {
    const latest = state.workoutHistory[0];
    doneWorkouts = 1;
    totalExercises = (latest.exercises || []).length || 4;
    (latest.exercises || []).forEach(ex => {
      (ex.setsDetail || []).forEach(s => { totalReps += Number(s.reps) || 0; });
    });
  }

  return {
    weekDays,
    targetWorkouts,
    doneWorkouts,
    totalExercises,
    totalReps
  };
}

function renderProgressTab() {
  const weekStats = calculateStayActiveWeekStats();
  const analytics = calculateMuscleAnalytics();
  const activeZone = analytics.zones.find(z => z.id === selectedMuscleZoneId) || analytics.zones[0];

  const exPct = Math.min(100, Math.round((weekStats.totalExercises / Math.max(weekStats.targetWorkouts * 4, 1)) * 100));
  const workPct = Math.min(100, Math.round((weekStats.doneWorkouts / Math.max(weekStats.targetWorkouts, 1)) * 100));
  const repsPct = Math.min(100, Math.round((weekStats.totalReps / Math.max(weekStats.targetWorkouts * 120, 1)) * 100));

  // 1. Карточка «Эта неделя» с 3 кольцами + кружочками дней (StayActive)
  const weekCard = document.getElementById('prog-week-card');
  if (weekCard) {
    weekCard.innerHTML = `
      <div class="flex items-center justify-between">
        <span class="text-xs font-black uppercase tracking-wider text-white">Эта неделя</span>
        <span class="text-[11px] text-zinc-400">Неделя ${state.activeWeek + 1}</span>
      </div>

      <div class="flex items-center gap-4">
        ${renderActivityRingsSvg(exPct, workPct, repsPct)}
        <div class="flex-1 space-y-2 text-xs">
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-2 text-zinc-300"><span class="w-2 h-2 rounded-full bg-rose-500"></span>Упражнения</span>
            <span class="font-bold text-white">${weekStats.totalExercises}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-2 text-zinc-300"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>Тренировки</span>
            <span class="font-bold text-white">${weekStats.doneWorkouts}/${weekStats.targetWorkouts}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-2 text-zinc-300"><span class="w-2 h-2 rounded-full bg-sky-400"></span>Повторы</span>
            <span class="font-bold text-white">${weekStats.totalReps}</span>
          </div>
        </div>
      </div>

      <!-- Кружочки тренировочных дней недели -->
      <div class="flex items-center justify-center gap-4 pt-1">
        ${weekStats.weekDays.map(d => `
          <div class="flex flex-col items-center gap-1">
            <div class="w-9 h-9 rounded-full flex items-center justify-center text-xs font-black transition ${
              d.completed
                ? 'bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-950/40'
                : d.skipped
                  ? 'bg-zinc-900 border border-zinc-700 text-zinc-500'
                  : 'border border-dashed border-zinc-600 text-zinc-500'
            }">
              ${d.completed ? '✓' : d.skipped ? '–' : ''}
            </div>
            <span class="text-[10px] uppercase font-semibold text-zinc-400">${d.dayName}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  // 2. Карточка «Мышцы и восстановление» (Спереди + Сзади, переключение Нагрузка / Восстановление)
  const recoveryCard = document.getElementById('prog-recovery-card');
  if (recoveryCard) {
    const isRec = muscleMapMode === 'recovery';
    const topWorkedText = analytics.mostWorked.length
      ? analytics.mostWorked.map(z => z.label).join(', ')
      : 'пока нет данных';

    const recSummaryText = analytics.recovering.length
      ? `${analytics.recovering.slice(0, 3).map(z => z.label).join(', ')} ещё восстанавливаются`
      : 'Все основные группы готовы к работе';

    recoveryCard.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-black uppercase tracking-wider text-white">Карта мышц</span>
        <div class="flex rounded-xl bg-zinc-950 border border-zinc-800 p-0.5 text-[10px] font-bold">
          <button onclick="setMuscleMapMode('worked')" class="px-2.5 py-1 rounded-lg transition ${!isRec ? 'bg-blue-500 text-white' : 'text-zinc-400'}">Нагрузка</button>
          <button onclick="setMuscleMapMode('recovery')" class="px-2.5 py-1 rounded-lg transition ${isRec ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'}">Восстановление</button>
        </div>
      </div>

      <!-- Двойной анатомический силуэт -->
      <div class="bg-zinc-950/90 border border-zinc-800/90 rounded-2xl p-3 space-y-2.5">
        ${renderDualAnatomicalSvg(analytics)}

        <!-- Легенда -->
        <div class="flex items-center justify-center gap-2 text-[10px] text-zinc-500 pt-1">
          ${!isRec ? `
            <span>Мин</span>
            <div class="w-24 h-1.5 rounded-full bg-gradient-to-r from-[#1e2430] via-[#3b82f6] to-[#93c5fd]"></div>
            <span>Макс</span>
          ` : `
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-500"></span>Усталость</span>
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-amber-400"></span>Средне</span>
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>Готово</span>
          `}
        </div>
      </div>

      <!-- Инфо по выбранной мышце -->
      <div class="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="text-[10px] text-zinc-500 uppercase tracking-wider">Выбрано (нажми на силуэт)</div>
          <div class="text-sm font-bold text-white mt-0.5">${activeZone.label}</div>
          <div class="text-[11px] text-zinc-400 mt-0.5 truncate">
            ${isRec
              ? (activeZone.hoursLeft === 0 ? 'Мышца полностью восстановилась' : `Полное восстановление через ~${activeZone.hoursLeft} ч`)
              : (activeZone.exercises.length ? activeZone.exercises.slice(0, 2).join(', ') : 'На этой неделе не нагружалась')}
          </div>
        </div>
        <div class="text-right shrink-0">
          ${isRec
            ? `<div class="text-lg font-black ${activeZone.readiness < 50 ? 'text-rose-400' : activeZone.readiness < 80 ? 'text-amber-400' : 'text-emerald-400'}">${activeZone.readiness}%</div><div class="text-[10px] text-zinc-500">готовность</div>`
            : `<div class="text-lg font-black text-blue-400">${activeZone.workedSets}</div><div class="text-[10px] text-zinc-500">подходов</div>`}
        </div>
      </div>

      <!-- Сводка готовности Верх / Кор / Низ (как в AFIT) -->
      <div class="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-xs font-bold text-white">${isRec ? `${analytics.overallPct}% общей готовности` : `Топ нагрузки: ${topWorkedText}`}</div>
            <div class="text-[11px] text-zinc-400">${isRec ? recSummaryText : 'Нажимай на любые мышцы выше для деталей'}</div>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2 text-[10px]">
          <div class="space-y-1">
            <div class="flex justify-between"><span class="text-zinc-400">Верх</span><span class="font-bold text-white">${analytics.upperPct}%</span></div>
            <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${analytics.upperPct}%"></div></div>
          </div>
          <div class="space-y-1">
            <div class="flex justify-between"><span class="text-zinc-400">Кор</span><span class="font-bold text-white">${analytics.corePct}%</span></div>
            <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden"><div class="h-full bg-amber-400" style="width:${analytics.corePct}%"></div></div>
          </div>
          <div class="space-y-1">
            <div class="flex justify-between"><span class="text-zinc-400">Низ</span><span class="font-bold text-white">${analytics.lowerPct}%</span></div>
            <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden"><div class="h-full bg-sky-400" style="width:${analytics.lowerPct}%"></div></div>
          </div>
        </div>
      </div>
    `;
  }

  // 3. Лучшие рабочие веса (рекорды)
  const recordsCard = document.getElementById('prog-records-card');
  if (recordsCard) {
    const bestByEx = {};
    (state.workoutHistory || []).forEach(h => {
      (h.exercises || []).forEach(ex => {
        if (ex.type === 'cardio' || ex.type === 'plank') return;
        const maxW = Math.max(Number(ex.weight) || 0, ...((ex.setsDetail || []).map(sd => Number(sd.weight) || 0)));
        if (maxW > 0 && (!bestByEx[ex.name] || maxW > bestByEx[ex.name].weight)) {
          bestByEx[ex.name] = { name: ex.name, weight: maxW };
        }
      });
    });
    const topRecords = Object.values(bestByEx).sort((a, b) => b.weight - a.weight).slice(0, 5);

    recordsCard.innerHTML = topRecords.length === 0
      ? `<div class="text-xs font-bold text-white mb-1">🏆 Рабочие рекорды</div><div class="text-[11px] text-zinc-500">Заверши тренировку с весами — здесь появятся лучшие показатели.</div>`
      : `<div class="text-xs font-bold text-white mb-2">🏆 Лучшие рабочие веса</div>
         <div class="space-y-1.5">
           ${topRecords.map(r => `
             <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800/80 text-xs">
               <span class="text-zinc-200 font-semibold truncate pr-2">${r.name}</span>
               <span class="text-emerald-400 font-black shrink-0">${r.weight} кг</span>
             </div>
           `).join('')}
         </div>`;
  }
}