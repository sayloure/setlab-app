// Модуль прогресса, детальной карты мышц (13 групп) и восстановления SETLAB

let muscleMapMode = 'week'; // 'week' | 'month' | 'recovery'
let muscleMapScope = 'all'; // 'all' | 'plan'
let selectedMuscleZoneId = null; // null = общая сводка без выделения конкретной мышцы

const MUSCLE_ZONES = [
  { id: 'chest', label: 'Грудь', group: 'upper', baseHours: 48, keywords: ['груд', 'жим лежа', 'жим лёжа', 'жим гантел', 'кроссовер', 'бабочк', 'отжиман', 'брусь'] },
  { id: 'shoulders', label: 'Плечи (дельты)', group: 'upper', baseHours: 48, keywords: ['дельт', 'плеч', 'жим стоя', 'жим сидя', 'армейск', 'мах', 'разведен', 'face pull', 'становой пресс'] },
  { id: 'biceps', label: 'Бицепс', group: 'upper', baseHours: 36, keywords: ['бицепс', 'молот', 'сгибани рук', 'подъем на бицепс', 'подъём на бицепс', 'подтягиван обратн'] },
  { id: 'triceps', label: 'Трицепс', group: 'upper', baseHours: 36, keywords: ['трицепс', 'французск', 'разгибани рук', 'брусь', 'отжиман узк'] },
  { id: 'forearms', label: 'Предплечья', group: 'upper', baseHours: 24, keywords: ['предплеч', 'запяст', 'хват', 'фермер', 'молот'] },
  { id: 'abs', label: 'Пресс и кор', group: 'core', baseHours: 36, keywords: ['пресс', 'кор', 'планк', 'скручиван', 'подъем ног', 'подъём ног', 'вакуум'] },
  { id: 'traps', label: 'Трапеции / Верх спины', group: 'upper', baseHours: 48, keywords: ['трапец', 'шраг', 'тяга к подбородк', 'верх спин', 'face pull'] },
  { id: 'lats', label: 'Широчайшие', group: 'upper', baseHours: 48, keywords: ['спин', 'широчайш', 'тяга верхнего', 'тяга штанги к поясу', 'тяга гантели', 'тяга нижнего', 'подтягиван', 'пуловер'] },
  { id: 'lower_back', label: 'Поясница', group: 'core', baseHours: 60, keywords: ['поясниц', 'гиперэкстенз', 'станов', 'румынск', 'тяга штанги к поясу', 'присед'] },
  { id: 'quads', label: 'Квадрицепс', group: 'lower', baseHours: 72, keywords: ['квадрицепс', 'присед', 'жим ногами', 'гакк', 'выпад', 'сплит', 'разгибани ног', 'болгарск'] },
  { id: 'glutes', label: 'Ягодицы', group: 'lower', baseHours: 72, keywords: ['ягодиц', 'мост', 'присед', 'выпад', 'румынск', 'станов', 'болгарск'] },
  { id: 'hams', label: 'Бицепс бедра', group: 'lower', baseHours: 72, keywords: ['бицепс бедра', 'задн', 'румынск', 'станов', 'сгибани ног'] },
  { id: 'calves', label: 'Икры', group: 'lower', baseHours: 36, keywords: ['икр', 'носк', 'подъем на носк', 'подъём на носк'] }
];

function setMuscleMapMode(mode) {
  muscleMapMode = mode;
  renderProgressTab();
  haptic('light');
}

function setMuscleMapScope(scope) {
  muscleMapScope = scope;
  renderProgressTab();
  haptic('light');
}

function selectMuscleZone(zoneId) {
  selectedMuscleZoneId = (selectedMuscleZoneId === zoneId) ? null : zoneId;
  renderProgressTab();
  haptic('light');
}

function parseHistoryTimestamp(h, fallbackIdx) {
  if (h.completedAt && !isNaN(Number(h.completedAt))) return Number(h.completedAt);
  if (h.date && h.date.includes('.')) {
    const parts = h.date.split('.').map(Number);
    if (parts.length === 3) {
      const dt = new Date(parts[2], parts[1] - 1, parts[0], 12, 0, 0);
      if (!isNaN(dt.getTime())) return dt.getTime();
    }
  }
  return Date.now() - Math.max(1, fallbackIdx * 24) * 3600000;
}

// Средний коэффициент тяжести упражнения по оценкам подходов (easy / good / hard)
function getExerciseRpeMultiplier(ex, sessionRpe) {
  const sessionMult = sessionRpe === 'hard' ? 1.2 : sessionRpe === 'easy' ? 0.8 : 1.0;
  const sets = ex.setsDetail || (ex.sets ? ex.sets.filter(s => s.done) : null);
  if (!Array.isArray(sets) || sets.length === 0) return sessionMult;

  let sum = 0;
  sets.forEach(s => {
    sum += s.rpe === 'hard' ? 1.3 : s.rpe === 'easy' ? 0.7 : 1.0;
  });
  const exMult = sum / sets.length;
  return Number(((exMult * 0.7) + (sessionMult * 0.3)).toFixed(2));
}

// Расчёт нагрузки за 1 неделю, за 4 недели и реального восстановления (по всем тренировкам за 5 дней)
function calculateMuscleAnalytics() {
  const sleepHoursMap = { '<5ч': 4.5, '5-6ч': 5.5, '6-7ч': 6.5, '7-8ч': 7.5, '8+ч': 8.5 };
  const sleepH = sleepHoursMap[state.profile?.sleep] || 7.5;
  const sleepFactor = sleepH < 6 ? 1.25 : sleepH < 7 ? 1.1 : 0.95;

  const nowMs = Date.now();
  const weekCutoffMs = nowMs - 7 * 86400000;
  const monthCutoffMs = nowMs - 28 * 86400000;
  const recoveryCutoffMs = nowMs - 5 * 86400000;

  const zoneData = {};
  MUSCLE_ZONES.forEach(z => {
    zoneData[z.id] = {
      fatigueScore: 0,
      weekSets: 0,
      weekExercises: {},
      monthSets: 0,
      monthExercises: {}
    };
  });

  const activePlanForScope = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const scopedHistory = (state.workoutHistory || []).filter(h => {
    if (muscleMapScope !== 'plan' || !activePlanForScope) return true;
    if (h.sessionKey && h.sessionKey.startsWith(activePlanForScope.id + '_')) return true;
    return h.planTitle === activePlanForScope.title;
  });

  scopedHistory.forEach((h, idx) => {
    const ts = parseHistoryTimestamp(h, idx);
    const hoursAgo = Math.max(0.5, (nowMs - ts) / 3600000);

    (h.exercises || []).forEach(ex => {
      const text = `${ex.name || ''} ${ex.muscle || ''}`.toLowerCase();
      const setsCount = Number(ex.setsCount) || ex.setsDetail?.length || 3;
      const exName = ex.name || 'Упражнение';
      const rpeMult = getExerciseRpeMultiplier(ex, h.rpe);

      MUSCLE_ZONES.forEach(z => {
        if (z.keywords.some(kw => text.includes(kw))) {
          if (ts >= recoveryCutoffMs) {
            const effHours = z.baseHours * sleepFactor * rpeMult;
            const remainingRatio = Math.max(0, 1 - hoursAgo / effHours);
            const addLoad = Math.min(85, setsCount * 14 * rpeMult) * remainingRatio;
            zoneData[z.id].fatigueScore = Math.min(94, zoneData[z.id].fatigueScore + addLoad);
          }
          if (ts >= weekCutoffMs) {
            zoneData[z.id].weekSets += setsCount;
            zoneData[z.id].weekExercises[exName] = (zoneData[z.id].weekExercises[exName] || 0) + setsCount;
          }
          if (ts >= monthCutoffMs) {
            zoneData[z.id].monthSets += setsCount;
            zoneData[z.id].monthExercises[exName] = (zoneData[z.id].monthExercises[exName] || 0) + setsCount;
          }
        }
      });
    });
  });

  // Учитываем уже выполненные подходы в активной незавершённой тренировке
  const activeDay = activePlanForScope?.weeks?.[state.activeWeek]?.days?.[state.activeDay];
  if (activeDay && !activeDay.completed) {
    (activeDay.exercises || []).forEach(ex => {
      const doneSets = (ex.sets || []).filter(s => s.done);
      if (doneSets.length <= 0) return;
      const text = `${ex.name || ''} ${ex.muscle || ''}`.toLowerCase();
      const exName = ex.name || 'Упражнение';
      const rpeMult = getExerciseRpeMultiplier(ex, 'good');

      MUSCLE_ZONES.forEach(z => {
        if (z.keywords.some(kw => text.includes(kw))) {
          zoneData[z.id].fatigueScore = Math.min(92, zoneData[z.id].fatigueScore + doneSets.length * 12 * rpeMult);
          zoneData[z.id].weekSets += doneSets.length;
          zoneData[z.id].weekExercises[exName] = (zoneData[z.id].weekExercises[exName] || 0) + doneSets.length;
          zoneData[z.id].monthSets += doneSets.length;
          zoneData[z.id].monthExercises[exName] = (zoneData[z.id].monthExercises[exName] || 0) + doneSets.length;
        }
      });
    });
  }

  const maxWeek = Math.max(1, ...MUSCLE_ZONES.map(z => zoneData[z.id].weekSets));
  const maxMonth = Math.max(1, ...MUSCLE_ZONES.map(z => zoneData[z.id].monthSets));

  const zones = MUSCLE_ZONES.map(z => {
    const d = zoneData[z.id];
    const readiness = Math.max(10, Math.min(100, Math.round(100 - d.fatigueScore)));
    const effHours = Math.round(z.baseHours * sleepFactor);
    const hoursToFull = readiness >= 98 ? 0 : Math.max(1, Math.round(((100 - readiness) / 100) * effHours));
    const hoursToTrainable = readiness >= 80 ? 0 : Math.max(1, Math.round(((80 - readiness) / 100) * effHours));

    const toSortedList = mapObj => Object.entries(mapObj)
      .map(([name, sets]) => ({ name, sets }))
      .sort((a, b) => b.sets - a.sets);

    return {
      ...z,
      readiness,
      hoursToFull,
      hoursToTrainable,
      weekSets: d.weekSets,
      weekIntensity: d.weekSets === 0 ? 0 : Math.min(1, d.weekSets / Math.max(maxWeek, 6)),
      weekExercises: toSortedList(d.weekExercises),
      monthSets: d.monthSets,
      monthIntensity: d.monthSets === 0 ? 0 : Math.min(1, d.monthSets / Math.max(maxMonth, 16)),
      monthExercises: toSortedList(d.monthExercises)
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
  const recovering = zones.filter(z => z.readiness < 85).sort((a, b) => a.readiness - b.readiness);

  const maxHoursToTrainable = Math.max(0, ...zones.map(z => z.hoursToTrainable));
  const maxHoursToFull = Math.max(0, ...zones.map(z => z.hoursToFull));

  return {
    zones,
    upperPct,
    corePct,
    lowerPct,
    overallPct,
    recovering,
    maxHoursToTrainable,
    maxHoursToFull
  };
}

// Компактная сводка восстановления для передачи в ИИ-тренер при адаптации плана
function getRecoverySummaryForAI() {
  const analytics = calculateMuscleAnalytics();
  return {
    overallReadinessPct: analytics.overallPct,
    hoursUntilNextOptimalSession: analytics.maxHoursToTrainable,
    fatiguedMuscles: analytics.zones
      .filter(z => z.readiness < 90)
      .map(z => ({
        muscle: z.label,
        readinessPct: z.readiness,
        hoursToTrainable: z.hoursToTrainable
      }))
  };
}

// Расчёт карты нагрузки для ОДНОЙ конкретной тренировки (для журнала и сводки дня)
function calculateSingleWorkoutMuscleMap(exercises) {
  const counts = {};
  MUSCLE_ZONES.forEach(z => { counts[z.id] = 0; });

  (exercises || []).forEach(ex => {
    const text = `${ex.name || ''} ${ex.muscle || ''}`.toLowerCase();
    const setsCount = Number(ex.setsCount) || ex.setsDetail?.length || (ex.sets ? ex.sets.filter(s => s.done).length || ex.sets.length : 3);
    MUSCLE_ZONES.forEach(z => {
      if (z.keywords.some(kw => text.includes(kw))) {
        counts[z.id] += setsCount;
      }
    });
  });

  const maxSets = Math.max(1, ...Object.values(counts));
  const zones = MUSCLE_ZONES.map(z => ({
    ...z,
    weekSets: counts[z.id],
    weekIntensity: counts[z.id] === 0 ? 0 : Math.min(1, counts[z.id] / Math.max(maxSets, 4))
  }));
  return { zones };
}

function getZoneStyle(zone, mode, isSelected) {
  let fill = '#1a202c';
  let opacity = 0.92;
  let stroke = '#2a3344';

  if (mode === 'week' || mode === 'month') {
    const sets = mode === 'month' ? zone.monthSets : zone.weekSets;
    const intensity = mode === 'month' ? zone.monthIntensity : zone.weekIntensity;
    if (sets > 0) {
      if (intensity < 0.38) { fill = '#1d4ed8'; opacity = 0.65; stroke = '#3b82f6'; }
      else if (intensity < 0.72) { fill = '#3b82f6'; opacity = 0.85; stroke = '#60a5fa'; }
      else { fill = '#60a5fa'; opacity = 0.98; stroke = '#93c5fd'; }
    }
  } else {
    if (zone.readiness < 50) { fill = '#ef4444'; opacity = 0.82; stroke = '#f87171'; }
    else if (zone.readiness < 80) { fill = '#f59e0b'; opacity = 0.75; stroke = '#fbbf24'; }
    else { fill = '#10b981'; opacity = 0.42; stroke = '#34d399'; }
  }

  return `fill="${fill}" fill-opacity="${opacity}" stroke="${isSelected ? '#ffffff' : stroke}" stroke-width="${isSelected ? '1.8' : '0.9'}"`;
}

// Детализированный анатомический силуэт (Спереди + Сзади, 13 групп мышц)
function renderDualAnatomicalSvg(zonesList, mode = 'week', interactive = true, maxWidthClass = 'max-w-[144px]') {
  const zMap = {};
  zonesList.forEach(z => { zMap[z.id] = z; });

  const attr = id => {
    const z = zMap[id] || { readiness: 100, weekSets: 0, weekIntensity: 0, monthSets: 0, monthIntensity: 0 };
    const isSel = interactive && id === selectedMuscleZoneId;
    const clickAttr = interactive ? `onclick="selectMuscleZone('${id}')" class="cursor-pointer transition-all"` : '';
    return `${clickAttr} ${getZoneStyle(z, mode, isSel)}`;
  };

  return `
    <div class="grid grid-cols-2 gap-2 items-center">
      <!-- СПЕРЕДИ -->
      <div class="text-center">
        <div class="text-[9px] uppercase tracking-widest text-zinc-500 font-bold mb-1">Спереди</div>
        <svg viewBox="0 0 160 280" class="w-full ${maxWidthClass} mx-auto select-none">
          <path d="M80 12 C70 12 67 22 68 32 C69 39 74 43 80 43 C86 43 91 39 92 32 C93 22 90 12 80 12 Z" fill="#1e2430" stroke="#334155" stroke-width="1"/>
          <path d="M73 42 L87 42 L89 52 L71 52 Z" fill="#181e29"/>

          <path d="M71 48 L56 54 L63 59 L74 53 Z" ${attr('traps')}/>
          <path d="M89 48 L104 54 L97 59 L86 53 Z" ${attr('traps')}/>

          <path d="M55 54 C44 56 39 65 40 77 L51 74 L56 60 Z" ${attr('shoulders')}/>
          <path d="M105 54 C116 56 121 65 120 77 L109 74 L104 60 Z" ${attr('shoulders')}/>

          <path d="M57 57 L79 56 L79 81 C68 83 58 79 54 72 Z" ${attr('chest')}/>
          <path d="M103 57 L81 56 L81 81 C92 83 102 79 106 72 Z" ${attr('chest')}/>

          <path d="M40 78 L51 76 L49 108 L38 106 Z" ${attr('biceps')}/>
          <path d="M120 78 L109 76 L111 108 L122 106 Z" ${attr('biceps')}/>

          <path d="M38 108 L48 109 L38 144 L31 142 Z" ${attr('forearms')}/>
          <path d="M122 108 L112 109 L122 144 L129 142 Z" ${attr('forearms')}/>

          <path d="M56 80 L67 83 L66 126 L58 122 Z" ${attr('abs')}/>
          <path d="M104 80 L93 83 L94 126 L102 122 Z" ${attr('abs')}/>

          <path d="M69 83 L79 83 L79 132 L68 128 Z" ${attr('abs')}/>
          <path d="M81 83 L91 83 L92 128 L81 132 Z" ${attr('abs')}/>

          <path d="M57 129 L70 135 L68 192 L58 190 C53 170 53 148 57 129 Z" ${attr('quads')}/>
          <path d="M71 136 L78 138 L76 192 L69 192 Z" ${attr('quads')}/>
          <path d="M103 129 L90 135 L92 192 L102 190 C107 170 107 148 103 129 Z" ${attr('quads')}/>
          <path d="M89 136 L82 138 L84 192 L91 192 Z" ${attr('quads')}/>

          <path d="M59 196 L74 196 L71 258 L61 258 C57 236 57 215 59 196 Z" ${attr('calves')}/>
          <path d="M101 196 L86 196 L89 258 L99 258 C103 236 103 215 101 196 Z" ${attr('calves')}/>
        </svg>
      </div>

      <!-- СЗАДИ -->
      <div class="text-center">
        <div class="text-[9px] uppercase tracking-widest text-zinc-500 font-bold mb-1">Сзади</div>
        <svg viewBox="0 0 160 280" class="w-full ${maxWidthClass} mx-auto select-none">
          <path d="M80 12 C70 12 67 22 68 32 C69 39 74 43 80 43 C86 43 91 39 92 32 C93 22 90 12 80 12 Z" fill="#1e2430" stroke="#334155" stroke-width="1"/>
          <path d="M73 42 L87 42 L89 52 L71 52 Z" fill="#181e29"/>

          <path d="M55 54 C44 56 39 65 40 77 L51 74 L56 60 Z" ${attr('shoulders')}/>
          <path d="M105 54 C116 56 121 65 120 77 L109 74 L104 60 Z" ${attr('shoulders')}/>

          <path d="M80 46 L57 56 L66 84 L80 92 L94 84 L103 56 Z" ${attr('traps')}/>

          <path d="M56 72 L67 85 L77 95 L74 114 L60 112 L53 88 Z" ${attr('lats')}/>
          <path d="M104 72 L93 85 L83 95 L86 114 L100 112 L107 88 Z" ${attr('lats')}/>

          <path d="M74 96 L86 96 L92 124 L68 124 Z" ${attr('lower_back')}/>

          <path d="M40 78 L51 76 L49 108 L38 106 Z" ${attr('triceps')}/>
          <path d="M120 78 L109 76 L111 108 L122 106 Z" ${attr('triceps')}/>

          <path d="M38 108 L48 109 L38 144 L31 142 Z" ${attr('forearms')}/>
          <path d="M122 108 L112 109 L122 144 L129 142 Z" ${attr('forearms')}/>

          <path d="M58 124 L79 126 L78 156 C66 159 56 153 55 140 Z" ${attr('glutes')}/>
          <path d="M102 124 L81 126 L82 156 C94 159 104 153 105 140 Z" ${attr('glutes')}/>

          <path d="M57 156 L77 158 L75 194 L60 194 Z" ${attr('hams')}/>
          <path d="M103 156 L83 158 L85 194 L100 194 Z" ${attr('hams')}/>

          <path d="M60 198 L75 198 L71 258 L61 258 C56 234 57 214 60 198 Z" ${attr('calves')}/>
          <path d="M100 198 L85 198 L89 258 L99 258 C104 234 103 214 100 198 Z" ${attr('calves')}/>
        </svg>
      </div>
    </div>
  `;
}

// Компактная карта нагрузки для сводки тренировки и журнала
function renderMiniWorkoutMuscleMap(exercises) {
  if (!Array.isArray(exercises) || exercises.length === 0) return '';
  const mapData = calculateSingleWorkoutMuscleMap(exercises);
  const worked = mapData.zones.filter(z => z.weekSets > 0).sort((a, b) => b.weekSets - a.weekSets);
  if (worked.length === 0) return '';

  return `
    <div class="bg-zinc-950/90 border border-zinc-800/90 rounded-2xl p-3 space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Карта нагрузки</span>
        <span class="text-[10px] text-blue-400 font-semibold truncate max-w-[65%]">${worked.slice(0, 3).map(z => z.label).join(', ')}</span>
      </div>
      ${renderDualAnatomicalSvg(mapData.zones, 'week', false, 'max-w-[104px]')}
    </div>
  `;
}

// 3 концентрических кольца активности (Упражнения, Тренировки, Повторы)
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

function openWeekDayHistory(dayIdx) {
  const plan = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const dayObj = plan?.weeks?.[state.activeWeek]?.days?.[dayIdx];
  if (!dayObj || !dayObj.completed) return;

  const histId = dayObj.summary?.historyId;
  const expectedTitle = `Нед ${state.activeWeek + 1} · ${dayObj.dayName} (${dayObj.focus})`;
  let histIdx = -1;

  if (histId) {
    histIdx = (state.workoutHistory || []).findIndex(h => h.id === histId);
  }
  if (histIdx === -1) {
    histIdx = (state.workoutHistory || []).findIndex(h => h.dayTitle === expectedTitle && h.planTitle === plan?.title);
  }
  if (histIdx === -1 && (state.workoutHistory || []).length > 0) {
    histIdx = 0;
  }

  if (histIdx !== -1 && typeof openHistoryDetailModal === 'function') {
    openHistoryDetailModal(histIdx);
  }
}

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

  return { weekDays, targetWorkouts, doneWorkouts, totalExercises, totalReps };
}

function renderProgressTab() {
  const weekStats = calculateStayActiveWeekStats();
  const analytics = calculateMuscleAnalytics();
  const activeZone = selectedMuscleZoneId
    ? analytics.zones.find(z => z.id === selectedMuscleZoneId) || null
    : null;

  const exPct = Math.min(100, Math.round((weekStats.totalExercises / Math.max(weekStats.targetWorkouts * 4, 1)) * 100));
  const workPct = Math.min(100, Math.round((weekStats.doneWorkouts / Math.max(weekStats.targetWorkouts, 1)) * 100));
  const repsPct = Math.min(100, Math.round((weekStats.totalReps / Math.max(weekStats.targetWorkouts * 120, 1)) * 100));

  // 1. Карточка «Эта неделя»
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

      <div class="flex items-center justify-center gap-4 pt-1">
        ${weekStats.weekDays.map((d, dIdx) => `
          <button type="button" ${d.completed ? `onclick="openWeekDayHistory(${dIdx})"` : ''}
            class="flex flex-col items-center gap-1 ${d.completed ? 'cursor-pointer active:scale-95 transition' : 'cursor-default'}">
            <div class="w-9 h-9 rounded-full flex items-center justify-center text-xs font-black transition ${
              d.completed
                ? 'bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-950/40'
                : d.skipped
                  ? 'bg-zinc-900 border border-zinc-700 text-zinc-500'
                  : 'border border-dashed border-zinc-600 text-zinc-500'
            }">
              ${d.completed ? '✓' : d.skipped ? '–' : ''}
            </div>
            <span class="text-[10px] uppercase font-semibold ${d.completed ? 'text-emerald-400' : 'text-zinc-400'}">${d.dayName}</span>
          </button>
        `).join('')}
      </div>
    `;
  }

  // 2. Карточка «Карта мышц»: фильтр планов + 3 режима (Неделя | 4 недели | Восстановление)
  const recoveryCard = document.getElementById('prog-recovery-card');
  if (recoveryCard) {
    const isRec = muscleMapMode === 'recovery';
    const isMonth = muscleMapMode === 'month';

    let detailsBlockHtml = '';

    if (activeZone) {
      const activeSets = isMonth ? activeZone.monthSets : activeZone.weekSets;
      const activeExList = isMonth ? activeZone.monthExercises : activeZone.weekExercises;

      detailsBlockHtml = isRec
        ? `
          <div class="bg-zinc-950 border border-emerald-500/40 rounded-2xl p-3 space-y-2 animate-msg">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-[10px] text-zinc-500 uppercase tracking-wider">Выбрана группа</div>
                <div class="text-sm font-bold text-white mt-0.5">${activeZone.label}</div>
              </div>
              <div class="flex items-center gap-2.5">
                <div class="text-right">
                  <div class="text-lg font-black ${activeZone.readiness < 50 ? 'text-rose-400' : activeZone.readiness < 80 ? 'text-amber-400' : 'text-emerald-400'}">${activeZone.readiness}%</div>
                  <div class="text-[10px] text-zinc-500">готовность</div>
                </div>
                <button onclick="selectMuscleZone(null)" title="Снять выделение" class="w-7 h-7 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white text-xs flex items-center justify-center">✕</button>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2 pt-1 border-t border-zinc-800/80 text-[11px]">
              <div class="bg-[#13161c] rounded-xl p-2">
                <div class="text-[10px] text-zinc-500">Можно тренировать</div>
                <div class="font-bold ${activeZone.hoursToTrainable === 0 ? 'text-emerald-400' : 'text-amber-400'}">
                  ${activeZone.hoursToTrainable === 0 ? 'Уже сейчас' : `через ~${activeZone.hoursToTrainable} ч`}
                </div>
              </div>
              <div class="bg-[#13161c] rounded-xl p-2">
                <div class="text-[10px] text-zinc-500">Полное восст. (100%)</div>
                <div class="font-bold text-white">
                  ${activeZone.hoursToFull === 0 ? 'Восстановлено' : `через ~${activeZone.hoursToFull} ч`}
                </div>
              </div>
            </div>
          </div>
        `
        : `
          <div class="bg-zinc-950 border border-blue-500/40 rounded-2xl p-3 space-y-2 animate-msg">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-[10px] text-zinc-500 uppercase tracking-wider">${isMonth ? 'За 4 недели' : 'За эту неделю'}</div>
                <div class="text-sm font-bold text-white mt-0.5">${activeZone.label}</div>
              </div>
              <div class="flex items-center gap-2.5">
                <div class="text-right">
                  <div class="text-lg font-black text-blue-400">${activeSets}</div>
                  <div class="text-[10px] text-zinc-500">всего подходов</div>
                </div>
                <button onclick="selectMuscleZone(null)" title="Снять выделение" class="w-7 h-7 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white text-xs flex items-center justify-center">✕</button>
              </div>
            </div>
            ${activeExList.length === 0
              ? `<div class="text-[11px] text-zinc-500 pt-1 border-t border-zinc-800/80">За этот период на эту группу упражнений не было</div>`
              : `<div class="space-y-1 pt-1.5 border-t border-zinc-800/80">
                  ${activeExList.map(item => `
                    <div class="flex items-center justify-between text-xs">
                      <span class="text-zinc-300 truncate pr-2">${item.name}</span>
                      <span class="text-blue-400 font-bold shrink-0">${item.sets} подх.</span>
                    </div>
                  `).join('')}
                </div>`}
          </div>
        `;
    } else {
      if (isRec) {
        detailsBlockHtml = `
          <div class="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-white">Общий статус мышц</span>
              <span class="text-[10px] text-zinc-500">Нажми на мышцу для деталей</span>
            </div>
            ${analytics.recovering.length === 0
              ? `<div class="text-[11px] text-emerald-400">Все 13 групп мышц полностью готовы к нагрузке.</div>`
              : `<div class="space-y-1.5 pt-1 border-t border-zinc-800/80">
                  ${analytics.recovering.slice(0, 5).map(z => `
                    <div onclick="selectMuscleZone('${z.id}')" class="flex items-center justify-between text-xs cursor-pointer">
                      <span class="text-zinc-300">${z.label}</span>
                      <span class="font-bold ${z.readiness < 50 ? 'text-rose-400' : 'text-amber-400'}">${z.readiness}% · ~${z.hoursToFull}ч</span>
                    </div>
                  `).join('')}
                </div>`}
          </div>
        `;
      } else {
        const workedSorted = [...analytics.zones]
          .map(z => ({ id: z.id, label: z.label, sets: isMonth ? z.monthSets : z.weekSets }))
          .filter(z => z.sets > 0)
          .sort((a, b) => b.sets - a.sets);
        const totalPeriodSets = workedSorted.reduce((s, z) => s + z.sets, 0);

        detailsBlockHtml = `
          <div class="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-white">${isMonth ? 'Общая нагрузка за 4 нед.' : 'Общая нагрузка за неделю'}</span>
              <span class="text-xs font-black text-blue-400">${totalPeriodSets} подх.</span>
            </div>
            ${workedSorted.length === 0
              ? `<div class="text-[11px] text-zinc-500">За этот период пока нет данных. Нажми на любую мышцу на силуэте для деталей.</div>`
              : `<div class="space-y-1.5 pt-1 border-t border-zinc-800/80">
                  ${workedSorted.slice(0, 5).map(z => `
                    <div onclick="selectMuscleZone('${z.id}')" class="flex items-center justify-between text-xs cursor-pointer">
                      <span class="text-zinc-300">${z.label}</span>
                      <span class="text-blue-400 font-bold">${z.sets} подх.</span>
                    </div>
                  `).join('')}
                </div>`}
          </div>
        `;
      }
    }

    recoveryCard.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-black uppercase tracking-wider text-white">Карта мышц</span>
        <div class="flex rounded-xl bg-zinc-950 border border-zinc-800 p-0.5 text-[10px] font-bold">
          <button onclick="setMuscleMapScope('all')" class="px-2 py-1 rounded-lg transition ${muscleMapScope === 'all' ? 'bg-zinc-800 text-white' : 'text-zinc-500'}">Общий прогресс</button>
          <button onclick="setMuscleMapScope('plan')" class="px-2 py-1 rounded-lg transition ${muscleMapScope === 'plan' ? 'bg-zinc-800 text-white' : 'text-zinc-500'}">Текущий план</button>
        </div>
      </div>

      <div class="grid grid-cols-3 rounded-xl bg-zinc-950 border border-zinc-800 p-0.5 text-[11px] font-bold text-center">
        <button onclick="setMuscleMapMode('week')" class="py-1.5 rounded-lg transition ${muscleMapMode === 'week' ? 'bg-blue-500 text-white' : 'text-zinc-400'}">Неделя</button>
        <button onclick="setMuscleMapMode('month')" class="py-1.5 rounded-lg transition ${muscleMapMode === 'month' ? 'bg-blue-500 text-white' : 'text-zinc-400'}">4 недели</button>
        <button onclick="setMuscleMapMode('recovery')" class="py-1.5 rounded-lg transition ${isRec ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'}">Восстановление</button>
      </div>

      <div class="bg-zinc-950/90 border border-zinc-800/90 rounded-2xl p-3 space-y-2.5">
        ${renderDualAnatomicalSvg(analytics.zones, muscleMapMode, true)}

        <div class="flex items-center justify-center gap-2 text-[10px] text-zinc-500 pt-1">
          ${!isRec ? `
            <span>Мин</span>
            <div class="w-24 h-1.5 rounded-full bg-gradient-to-r from-[#1a202c] via-[#3b82f6] to-[#93c5fd]"></div>
            <span>Макс</span>
          ` : `
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-500"></span>Усталость</span>
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-amber-400"></span>Средне</span>
            <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>Готово</span>
          `}
        </div>
      </div>

      ${detailsBlockHtml}

      <!-- Общая сводка готовности + общий таймер восстановления -->
      <div class="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-xs font-bold text-white">${analytics.overallPct}% общей готовности</div>
            <div class="text-[11px] text-zinc-400">
              ${analytics.maxHoursToTrainable === 0
                ? 'Тело готово к следующей тренировке'
                : `Идти в зал лучше через ~${analytics.maxHoursToTrainable} ч`}
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-[10px] text-zinc-500">До 100%</div>
            <div class="text-xs font-bold text-emerald-400">
              ${analytics.maxHoursToFull === 0 ? 'Готово' : `~${analytics.maxHoursToFull} ч`}
            </div>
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

// 3. Лучшие рабочие веса (учитывают фильтр: Общий прогресс / Текущий план)
  const recordsCard = document.getElementById('prog-records-card');
  if (recordsCard) {
    const activePlanForRecords = typeof getActivePlan === 'function' ? getActivePlan() : null;
    const recordsHistory = (state.workoutHistory || []).filter(h => {
      if (muscleMapScope !== 'plan' || !activePlanForRecords) return true;
      if (h.sessionKey && h.sessionKey.startsWith(activePlanForRecords.id + '_')) return true;
      return h.planTitle === activePlanForRecords.title;
    });

    const bestByEx = {};
    recordsHistory.forEach(h => {
      (h.exercises || []).forEach(ex => {
        if (ex.type === 'cardio' || ex.type === 'plank') return;
        const maxW = Math.max(Number(ex.weight) || 0, ...((ex.setsDetail || []).map(sd => Number(sd.weight) || 0)));
        if (maxW > 0 && (!bestByEx[ex.name] || maxW > bestByEx[ex.name].weight)) {
          bestByEx[ex.name] = { name: ex.name, weight: maxW };
        }
      });
    });
    const topRecords = Object.values(bestByEx).sort((a, b) => b.weight - a.weight).slice(0, 5);
    const scopeHint = muscleMapScope === 'plan' ? 'текущий план' : 'за всё время';

    recordsCard.innerHTML = topRecords.length === 0
      ? `<div class="text-xs font-bold text-white mb-1">🏆 Лучшие рабочие веса <span class="text-[10px] font-normal text-zinc-500">(${scopeHint})</span></div><div class="text-[11px] text-zinc-500">Заверши тренировку с весами — здесь появятся лучшие показатели.</div>`
      : `<div class="text-xs font-bold text-white mb-2">🏆 Лучшие рабочие веса <span class="text-[10px] font-normal text-zinc-500">(${scopeHint})</span></div>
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