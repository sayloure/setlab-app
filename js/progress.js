// Модуль прогресса и сканера восстановления мышц SETLAB (Этап 4)

let bodyScanGender = null; // null = берётся из профиля (male/female)
let selectedMuscleZoneId = 'shoulders';

const MUSCLE_ZONES = [
  { id: 'shoulders', label: 'Плечи', group: 'upper', baseHours: 48, keywords: ['дельт', 'плеч', 'жим стоя', 'жим сидя', 'армейск', 'мах', 'разведен', 'face pull', 'шраг'] },
  { id: 'chest', label: 'Грудь', group: 'upper', baseHours: 48, keywords: ['груд', 'жим лежа', 'жим лёжа', 'кроссовер', 'бабочк', 'отжиман', 'брусь'] },
  { id: 'back', label: 'Спина', group: 'upper', baseHours: 48, keywords: ['спин', 'тяг', 'подтягиван', 'широчайш', 'пуловер', 'гиперэкстенз'] },
  { id: 'arms', label: 'Руки', group: 'upper', baseHours: 36, keywords: ['бицепс', 'трицепс', 'молот', 'французск', 'сгибани', 'разгибани рук', 'предплеч'] },
  { id: 'core', label: 'Кор и пресс', group: 'core', baseHours: 36, keywords: ['пресс', 'кор', 'планк', 'скручиван', 'подъем ног', 'подъём ног'] },
  { id: 'quads', label: 'Квадрицепс', group: 'lower', baseHours: 72, keywords: ['квадрицепс', 'присед', 'жим ногами', 'гакк', 'выпад', 'сплит', 'разгибани ног'] },
  { id: 'glutes_hams', label: 'Ягодицы и бедра', group: 'lower', baseHours: 72, keywords: ['ягодиц', 'бицепс бедра', 'румынск', 'станов', 'мост', 'сгибани ног', 'икр', 'носк'] }
];

function getActiveBodyGender() {
  return bodyScanGender || (state.profile?.gender === 'female' ? 'female' : 'male');
}

function setBodyScanGender(g) {
  bodyScanGender = g;
  if (state.profile) {
    state.profile.gender = g;
    saveState();
  }
  renderProgressTab();
  haptic('light');
}

function selectMuscleZone(zoneId) {
  selectedMuscleZoneId = zoneId;
  renderProgressTab();
  haptic('light');
}

// Расчёт процента восстановления по истории тренировок и сну
function calculateRecoveryScanData() {
  const sleepHoursMap = { '<5ч': 4.5, '5-6ч': 5.5, '6-7ч': 6.5, '7-8ч': 7.5, '8+ч': 8.5 };
  const sleepH = sleepHoursMap[state.profile?.sleep] || 7.5;
  const sleepFactor = sleepH < 6 ? 1.25 : sleepH < 7 ? 1.1 : 0.95;

  const nowMs = Date.now();
  const zoneFatigue = {};
  MUSCLE_ZONES.forEach(z => {
    zoneFatigue[z.id] = { fatigueScore: 0, lastWorkoutHoursAgo: null };
  });

  // Анализируем записи из журнала тренировок
  (state.workoutHistory || []).forEach((h, idx) => {
    const rpeMult = h.rpe === 'hard' ? 1.25 : h.rpe === 'easy' ? 0.75 : 1.0;
    // Примерная оценка давности записи (0 — сегодня/недавняя, далее шаг по дням)
    const estHoursAgo = Math.max(2, idx * 28);

    const exList = Array.isArray(h.exercises) ? h.exercises : [];
    exList.forEach(ex => {
      const text = `${ex.name || ''} ${ex.muscle || ''}`.toLowerCase();
      const setsCount = Number(ex.setsCount) || ex.setsDetail?.length || 3;

      MUSCLE_ZONES.forEach(z => {
        if (z.keywords.some(kw => text.includes(kw))) {
          const effHours = z.baseHours * sleepFactor * rpeMult;
          const remainingRatio = Math.max(0, 1 - estHoursAgo / effHours);
          const addLoad = Math.min(85, setsCount * 14 * rpeMult) * remainingRatio;
          zoneFatigue[z.id].fatigueScore = Math.min(92, zoneFatigue[z.id].fatigueScore + addLoad);
          if (zoneFatigue[z.id].lastWorkoutHoursAgo === null || estHoursAgo < zoneFatigue[z.id].lastWorkoutHoursAgo) {
            zoneFatigue[z.id].lastWorkoutHoursAgo = estHoursAgo;
          }
        }
      });
    });
  });

  // Также учитываем уже отмеченные выполненные подходы в активном дне
  const activePlan = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const activeDay = activePlan?.weeks?.[state.activeWeek]?.days?.[state.activeDay];
  if (activeDay && !activeDay.completed) {
    (activeDay.exercises || []).forEach(ex => {
      const doneCount = (ex.sets || []).filter(s => s.done).length;
      if (doneCount <= 0) return;
      const text = `${ex.name || ''} ${ex.muscle || ''}`.toLowerCase();
      MUSCLE_ZONES.forEach(z => {
        if (z.keywords.some(kw => text.includes(kw))) {
          zoneFatigue[z.id].fatigueScore = Math.min(90, zoneFatigue[z.id].fatigueScore + doneCount * 12);
        }
      });
    });
  }

  const zones = MUSCLE_ZONES.map(z => {
    const f = zoneFatigue[z.id];
    const readiness = Math.max(15, Math.min(100, Math.round(100 - f.fatigueScore)));
    const effHours = Math.round(z.baseHours * sleepFactor);
    const hoursLeft = readiness >= 95 ? 0 : Math.max(1, Math.round(((100 - readiness) / 100) * effHours));
    return {
      ...z,
      readiness,
      hoursLeft
    };
  });

  const avgGroupReadiness = grp => {
    const list = zones.filter(z => z.group === grp);
    if (!list.length) return 100;
    return Math.round(list.reduce((s, item) => s + item.readiness, 0) / list.length);
  };

  const upperPct = avgGroupReadiness('upper');
  const corePct = avgGroupReadiness('core');
  const lowerPct = avgGroupReadiness('lower');
  const overallPct = Math.round((upperPct + corePct + lowerPct) / 3);

  const recoveringZones = zones.filter(z => z.readiness < 85);

  return {
    zones,
    upperPct,
    corePct,
    lowerPct,
    overallPct,
    recoveringCount: recoveringZones.length,
    recoveringNames: recoveringZones.slice(0, 3).map(z => z.label)
  };
}

function getZoneColor(readiness) {
  if (readiness < 50) return '#ef4444'; // красный — сильная нагрузка / восстановление
  if (readiness < 80) return '#f59e0b'; // янтарный — среднее восстановление
  return '#10b981'; // изумрудный — готово к нагрузке
}

// SVG-силуэт человека с подсветкой зон восстановления
function renderBodyRecoverySvg(scanData, gender) {
  const byId = id => scanData.zones.find(z => z.id === id)?.readiness ?? 100;
  const cShoulders = getZoneColor(byId('shoulders'));
  const cChest = getZoneColor(byId('chest'));
  const cBack = getZoneColor(byId('back'));
  const cArms = getZoneColor(byId('arms'));
  const cCore = getZoneColor(byId('core'));
  const cQuads = getZoneColor(byId('quads'));
  const cGlutesHams = getZoneColor(byId('glutes_hams'));

  const shoulderWidth = gender === 'female' ? 30 : 38;
  const hipWidth = gender === 'female' ? 28 : 24;

  return `
    <svg viewBox="0 0 180 250" class="w-40 h-56 mx-auto select-none">
      <defs>
        <radialGradient id="floorGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#10b981" stop-opacity="0.35" />
          <stop offset="100%" stop-color="#10b981" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="236" rx="58" ry="10" fill="url(#floorGlow)" />
      <ellipse cx="90" cy="236" rx="46" ry="7" fill="none" stroke="#10b981" stroke-width="1" stroke-dasharray="3 3" opacity="0.5" />

      <!-- Голова -->
      <circle cx="90" cy="28" r="14" fill="#1e293b" stroke="#334155" stroke-width="1.5" />
      <!-- Шея -->
      <rect x="84" y="41" width="12" height="10" rx="3" fill="#334155" />

      <!-- Грудь / Спина (клик по зоне) -->
      <path onclick="selectMuscleZone('chest')" class="cursor-pointer transition-opacity hover:opacity-90"
        d="M ${90 - shoulderWidth} 54 Q 90 48 ${90 + shoulderWidth} 54 L ${90 + hipWidth} 96 L ${90 - hipWidth} 96 Z"
        fill="${cChest}" fill-opacity="0.55" stroke="${cChest}" stroke-width="1.5" />

      <!-- Плечи (дельты) -->
      <ellipse onclick="selectMuscleZone('shoulders')" class="cursor-pointer"
        cx="${90 - shoulderWidth}" cy="58" rx="9" ry="11"
        fill="${cShoulders}" fill-opacity="0.85" stroke="#090a0d" stroke-width="1.2" />
      <ellipse onclick="selectMuscleZone('shoulders')" class="cursor-pointer"
        cx="${90 + shoulderWidth}" cy="58" rx="9" ry="11"
        fill="${cShoulders}" fill-opacity="0.85" stroke="#090a0d" stroke-width="1.2" />

      <!-- Кор и пресс -->
      <rect onclick="selectMuscleZone('core')" class="cursor-pointer"
        x="${90 - hipWidth + 2}" y="97" width="${(hipWidth - 2) * 2}" height="34" rx="6"
        fill="${cCore}" fill-opacity="0.65" stroke="${cCore}" stroke-width="1.5" />

      <!-- Таз / Ягодицы -->
      <path onclick="selectMuscleZone('glutes_hams')" class="cursor-pointer"
        d="M ${90 - hipWidth} 131 L ${90 + hipWidth} 131 L ${90 + hipWidth + 2} 148 L 90 154 L ${90 - hipWidth - 2} 148 Z"
        fill="${cGlutesHams}" fill-opacity="0.6" stroke="${cGlutesHams}" stroke-width="1.4" />

      <!-- Руки (левая и правая) -->
      <path onclick="selectMuscleZone('arms')" class="cursor-pointer"
        d="M ${90 - shoulderWidth - 4} 68 L ${90 - shoulderWidth - 14} 134 L ${90 - shoulderWidth - 5} 136 L ${90 - shoulderWidth + 3} 70 Z"
        fill="${cArms}" fill-opacity="0.65" stroke="${cArms}" stroke-width="1.2" />
      <path onclick="selectMuscleZone('arms')" class="cursor-pointer"
        d="M ${90 + shoulderWidth + 4} 68 L ${90 + shoulderWidth + 14} 134 L ${90 + shoulderWidth + 5} 136 L ${90 + shoulderWidth - 3} 70 Z"
        fill="${cArms}" fill-opacity="0.65" stroke="${cArms}" stroke-width="1.2" />

      <!-- Ноги (квадрицепсы и бёдра) -->
      <path onclick="selectMuscleZone('quads')" class="cursor-pointer"
        d="M ${90 - hipWidth + 1} 150 L 86 150 L 83 224 L 66 224 L ${90 - hipWidth + 1} 150 Z"
        fill="${cQuads}" fill-opacity="0.65" stroke="${cQuads}" stroke-width="1.4" />
      <path onclick="selectMuscleZone('quads')" class="cursor-pointer"
        d="M 94 150 L ${90 + hipWidth - 1} 150 L ${90 + hipWidth - 1} 224 L 114 224 L 94 150 Z"
        fill="${cQuads}" fill-opacity="0.65" stroke="${cQuads}" stroke-width="1.4" />

      <!-- Скрытый индикатор спины для быстрого выбора -->
      <circle onclick="selectMuscleZone('back')" class="cursor-pointer" cx="90" cy="74" r="6"
        fill="${cBack}" fill-opacity="0.8" stroke="#090a0d" stroke-width="1" />
    </svg>
  `;
}

// Расчёт недельного объёма, серии дней и рекордов
function calculateWeeklyAndStreakStats() {
  const history = state.workoutHistory || [];
  const totalSessions = history.length;
  const totalTonnage = history.reduce((s, h) => s + (Number(h.tonnage) || 0), 0);
  const totalSets = history.reduce((s, h) => s + (Number(h.doneSets) || 0), 0);

  // Очки активности (аналог Score на скрине)
  const score = totalSessions * 250 + Math.round(totalTonnage / 25) + totalSets * 10;

  // Серия дней (упрощённый расчёт по завершённым сессиям)
  const streakDays = totalSessions > 0 ? Math.min(totalSessions, 14) : 0;

  // Лучший рабочий вес по упражнениям
  const bestByExercise = {};
  history.forEach(h => {
    (h.exercises || []).forEach(ex => {
      if (ex.type === 'cardio' || ex.type === 'plank') return;
      const maxW = Math.max(
        Number(ex.weight) || 0,
        ...((ex.setsDetail || []).map(sd => Number(sd.weight) || 0))
      );
      if (maxW > 0) {
        if (!bestByExercise[ex.name] || maxW > bestByExercise[ex.name].weight) {
          bestByExercise[ex.name] = { name: ex.name, weight: maxW, date: h.date };
        }
      }
    });
  });

  const topRecords = Object.values(bestByExercise)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5);

  return {
    totalSessions,
    totalTonnage,
    totalSets,
    score,
    streakDays,
    topRecords
  };
}

function renderProgressTab() {
  const scan = calculateRecoveryScanData();
  const stats = calculateWeeklyAndStreakStats();
  const gender = getActiveBodyGender();
  const activeZone = scan.zones.find(z => z.id === selectedMuscleZoneId) || scan.zones[0];

  const plan = typeof getActivePlan === 'function' ? getActivePlan() : null;
  const targetSessionsPerWeek = plan?.weeks?.[0]?.days?.length || state.profile?.frequency || 3;
  const doneInPlan = plan
    ? plan.weeks.reduce((acc, w) => acc + w.days.filter(d => d.completed).length, 0)
    : stats.totalSessions;
  const weeklyDone = Math.min(doneInPlan, targetSessionsPerWeek);
  const weekPct = Math.min(Math.round((weeklyDone / Math.max(targetSessionsPerWeek, 1)) * 100), 100);

  // 1. Блок недельного прогресса и метрик (в стиле первых двух скринов)
  const weekCard = document.getElementById('prog-week-card');
  if (weekCard) {
    weekCard.innerHTML = `
      <div class="flex items-center justify-between">
        <div>
          <div class="text-xs font-bold text-white">Прогресс и активность</div>
          <div class="text-[11px] text-zinc-400">Серия: ${stats.streakDays} дн. · Очки: ${stats.score}</div>
        </div>
        <span class="text-xs font-black text-emerald-400">${weekPct}% плана</span>
      </div>

      <div class="grid grid-cols-3 gap-2 text-center">
        <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
          <div class="text-[10px] text-zinc-500">Тренировок</div>
          <div class="text-sm font-black text-emerald-400">${weeklyDone}/${targetSessionsPerWeek}</div>
        </div>
        <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
          <div class="text-[10px] text-zinc-500">Подходов</div>
          <div class="text-sm font-black text-white">${stats.totalSets}</div>
        </div>
        <div class="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
          <div class="text-[10px] text-zinc-500">Тоннаж</div>
          <div class="text-sm font-black text-sky-400">${stats.totalTonnage} кг</div>
        </div>
      </div>

      <div class="w-full h-2 rounded-full bg-zinc-950 overflow-hidden">
        <div class="h-full bg-emerald-500 transition-all duration-300" style="width: ${weekPct}%"></div>
      </div>
    `;
  }

  // 2. Скан восстановления мышц с фигурой человека (в стиле 4-го скрина)
  const recoveryCard = document.getElementById('prog-recovery-card');
  if (recoveryCard) {
    const statusText = scan.recoveringCount > 0
      ? `${scan.recoveringNames.join(', ')} ещё восстанавливаются`
      : 'Все основные группы мышц готовы к нагрузке';

    recoveryCard.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="flex items-center gap-1.5">
            <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span class="text-xs font-bold text-white uppercase tracking-wide">Скан восстановления</span>
          </div>
          <div class="text-[10px] text-zinc-400 mt-0.5">${scan.zones.length} групп мышц · оценка по нагрузке и сну</div>
        </div>

        <div class="flex rounded-xl bg-zinc-950 border border-zinc-800 p-0.5 text-[10px] font-bold">
          <button onclick="setBodyScanGender('male')" class="px-2.5 py-1 rounded-lg transition ${gender === 'male' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'}">М</button>
          <button onclick="setBodyScanGender('female')" class="px-2.5 py-1 rounded-lg transition ${gender === 'female' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'}">Ж</button>
        </div>
      </div>

      <!-- Фигура + карточка выбранной группы мышц -->
      <div class="grid grid-cols-12 gap-2 items-center bg-zinc-950/90 border border-zinc-800/90 rounded-2xl p-3">
        <div class="col-span-5">
          ${renderBodyRecoverySvg(scan, gender)}
        </div>
        <div class="col-span-7 space-y-2">
          <div class="bg-[#13161c] border border-zinc-800 rounded-xl p-2.5">
            <div class="text-[10px] uppercase tracking-wider text-zinc-400">Выбрано</div>
            <div class="text-xs font-bold text-white mt-0.5">${activeZone.label}</div>
            <div class="text-lg font-black mt-1" style="color: ${getZoneColor(activeZone.readiness)}">${activeZone.readiness}%</div>
            <div class="text-[10px] text-zinc-400">
              ${activeZone.hoursLeft === 0 ? 'Готово к работе' : `Восстановится через ~${activeZone.hoursLeft} ч`}
            </div>
          </div>

          <!-- Быстрый выбор группы мышц -->
          <div class="flex flex-wrap gap-1">
            ${scan.zones.map(z => {
              const sel = z.id === activeZone.id;
              return `
                <button onclick="selectMuscleZone('${z.id}')"
                  class="text-[10px] px-2 py-1 rounded-lg border font-semibold transition ${sel ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300' : 'bg-[#13161c] border-zinc-800 text-zinc-400'}">
                  ${z.label} · ${z.readiness}%
                </button>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <!-- Общая готовность: Верх / Кор / Низ -->
      <div class="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-xs font-bold text-white">${scan.overallPct}% готовности</div>
            <div class="text-[11px] text-zinc-400">${statusText}</div>
          </div>
          <button onclick="renderProgressTab(); haptic('light')" class="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-white">
            ↻ Обновить
          </button>
        </div>

        <div class="grid grid-cols-3 gap-2 text-[10px]">
          <div class="space-y-1">
            <div class="flex justify-between"><span class="text-zinc-400">Верх</span><span class="font-bold text-white">${scan.upperPct}%</span></div>
            <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${scan.upperPct}%"></div></div>
          </div>
          <div class="space-y-1">
            <div class="flex justify-between"><span class="text-zinc-400">Кор</span><span class="font-bold text-white">${scan.corePct}%</span></div>
            <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden"><div class="h-full bg-amber-400" style="width:${scan.corePct}%"></div></div>
          </div>
          <div class="space-y-1">
            <div class="flex justify-between"><span class="text-zinc-400">Низ</span><span class="font-bold text-white">${scan.lowerPct}%</span></div>
            <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden"><div class="h-full bg-sky-400" style="width:${scan.lowerPct}%"></div></div>
          </div>
        </div>
      </div>
    `;
  }

  // 3. Карточка лучших рабочих весов (рекордов)
  const recordsCard = document.getElementById('prog-records-card');
  if (recordsCard) {
    if (stats.topRecords.length === 0) {
      recordsCard.innerHTML = `
        <div class="text-xs font-bold text-white mb-1">🏆 Рабочие рекорды</div>
        <div class="text-[11px] text-zinc-500">Заверши тренировку с рабочими весами — здесь появятся твои лучшие показатели.</div>
      `;
    } else {
      recordsCard.innerHTML = `
        <div class="text-xs font-bold text-white mb-2">🏆 Лучшие рабочие веса</div>
        <div class="space-y-1.5">
          ${stats.topRecords.map(r => `
            <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800/80 text-xs">
              <span class="text-zinc-200 font-semibold truncate pr-2">${r.name}</span>
              <span class="text-emerald-400 font-black shrink-0">${r.weight} кг</span>
            </div>
          `).join('')}
        </div>
      `;
    }
  }
}