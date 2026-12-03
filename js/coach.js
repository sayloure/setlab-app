// Живой чат с ИИ-тренером SETLAB: характер тренера, таблицы, точная привязка дней и умный diff списка покупок

let pendingPlanPatch = null;
let pendingPatchPlanId = null;
let pendingMealPlanPatch = null;
let pendingShoppingListPatch = null;

function formatChatMarkdown(rawText) {
  const esc = String(rawText || '')
    .replace(/\\n/g, '\n')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const lines = esc.split('\n');
  let html = '';
  let inTable = false;
  let tableRows = [];

  const flushTable = () => {
    if (!inTable || tableRows.length === 0) return;
    const rows = tableRows.filter(r => !/^\|?[\s\-:|]+\|?$/.test(r.trim()));
    if (rows.length > 0) {
      html += '<div class="overflow-x-auto my-2 rounded-xl border border-zinc-800"><table class="w-full text-[11px] text-left border-collapse">';
      rows.forEach((row, idx) => {
        const cells = row.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        const tag = idx === 0 ? 'th' : 'td';
        const rowClass = idx === 0
          ? 'bg-zinc-900 text-emerald-400 font-bold'
          : 'border-t border-zinc-800/80 text-zinc-200';
        html += `<tr class="${rowClass}">` +
          cells.map(c => `<${tag} class="px-2.5 py-1.5 whitespace-nowrap">${c.replace(/\*\*(.+?)\*\*/g, '<strong class="text-white">$1</strong>')}</${tag}>`).join('') +
          '</tr>';
      });
      html += '</table></div>';
    }
    inTable = false;
    tableRows = [];
  };

  for (const line of lines) {
    if (line.trim().startsWith('|') && line.includes('|')) {
      inTable = true;
      tableRows.push(line);
    } else {
      flushTable();
      const formatted = line
        .replace(/\*\*(.+?)\*\*/g, '<strong class="text-white font-bold">$1</strong>')
        .replace(/^###\s+(.+)$/, '<div class="text-xs font-bold text-emerald-400 mt-2 mb-1">$1</div>')
        .replace(/^-\s+(.+)$/, '<div class="pl-2">• $1</div>');
      html += formatted ? `<div>${formatted}</div>` : '<div class="h-1.5"></div>';
    }
  }
  flushTable();
  return html;
}

function renderShoppingDiffPreview(diffSummary) {
  if (!diffSummary) return '';
  const removed = Array.isArray(diffSummary.remove) ? diffSummary.remove : [];
  const added = Array.isArray(diffSummary.add) ? diffSummary.add : [];
  if (removed.length === 0 && added.length === 0) return '';

  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let html = '<div class="space-y-1 text-[11px] pt-0.5">';
  removed.forEach(item => {
    html += `<div class="text-rose-400">− ${esc(item)}</div>`;
  });
  added.forEach(item => {
    const label = typeof item === 'string' ? item : `${item.item}${item.qty ? ` (${item.qty})` : ''}`;
    html += `<div class="text-emerald-400">+ ${esc(label)}</div>`;
  });
  html += '</div>';
  return html;
}

function renderCoachChat() {
  const box = document.getElementById('coach-messages');
  if (!box) return;

  const plan = getActivePlan();
  const nameBadge = document.getElementById('coach-plan-name');
  if (nameBadge) {
    nameBadge.textContent = plan?.title || 'Программа';
  }

  const chatList = getActivePlanChat();
  if (chatList.length === 0) {
    chatList.push({
      role: 'assistant',
      text: `Привет! Это личный чат по программе «${plan?.title || 'SETLAB'}». Спрашивай о технике, восстановлении, питании или попроси изменить тренировки либо составить/обновить план питания.`,
      hasPatch: false,
      hasMealPatch: false,
      hasShoppingPatch: false
    });
    saveState();
  }

  box.innerHTML = chatList.map((msg, idx) => {
    if (msg.role === 'user') {
      return `
        <div class="flex justify-end animate-msg">
          <div class="bg-emerald-500 text-zinc-950 font-semibold text-xs leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-tr-sm max-w-[82%]">
            ${msg.text}
          </div>
        </div>
      `;
    }

    const isLast = idx === chatList.length - 1;
    const isLastWithPatch = msg.hasPatch && pendingPlanPatch && pendingPatchPlanId === plan?.id && isLast;
    const isLastWithMealPatch = msg.hasMealPatch && pendingMealPlanPatch && isLast;
    const isLastWithShoppingPatch = msg.hasShoppingPatch && pendingShoppingListPatch && !msg.shoppingPatchApplied && !msg.shoppingPatchDeclined && isLast;
    const diffHtml = renderShoppingDiffPreview(msg.shoppingDiffSummary);

    return `
      <div class="flex items-start gap-2.5 animate-msg">
        <div class="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center font-black text-emerald-400 text-[10px] shrink-0 mt-0.5">AI</div>
        <div class="bg-[#13161c] border border-zinc-800 text-zinc-100 text-xs leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-tl-sm max-w-[88%] min-w-0 space-y-2.5">
          <div class="space-y-0.5">${formatChatMarkdown(msg.text)}</div>
          ${isLastWithPatch ? `
            <button onclick="applyCoachPlanPatch()" class="w-full py-2 px-3 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-xs">
              ✓ Применить изменения в план тренировок
            </button>
          ` : ''}
          ${msg.patchApplied ? `
            <div class="text-[11px] text-emerald-400 font-semibold">✓ Изменения применены к плану тренировок</div>
          ` : ''}
          ${isLastWithMealPatch ? `
            <button onclick="applyCoachMealPlanPatch()" class="w-full py-2 px-3 rounded-xl bg-sky-500 text-zinc-950 font-bold text-xs">
              🍽️ ${state.mealPlan ? 'Обновить мой план питания' : 'Сохранить как мой план питания'}
            </button>
          ` : ''}
          ${msg.mealPatchApplied ? `
            <div class="text-[11px] text-sky-400 font-semibold">✓ План питания обновлён во вкладке «Питание»</div>
          ` : ''}
          ${isLastWithShoppingPatch ? `
            <div class="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2">
              <div class="text-[11px] text-zinc-300 font-medium">🛒 Обновить список покупок под эти изменения?</div>
              ${diffHtml}
              <div class="flex gap-2">
                <button onclick="applyCoachShoppingListPatch()" class="flex-1 py-1.5 px-3 rounded-lg bg-emerald-500 text-zinc-950 font-bold text-xs">Да</button>
                <button onclick="declineCoachShoppingListPatch()" class="flex-1 py-1.5 px-3 rounded-lg border border-zinc-700 text-zinc-300 font-semibold text-xs">Нет</button>
              </div>
            </div>
          ` : ''}
          ${msg.shoppingPatchApplied ? `
            <div class="space-y-1">
              ${diffHtml}
              <div class="text-[11px] text-emerald-400 font-semibold">✓ Список покупок обновлён во вкладке «Питание»</div>
            </div>
          ` : ''}
          ${msg.shoppingPatchDeclined ? `
            <div class="text-[11px] text-zinc-400">Список покупок оставлен без изменений</div>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');

  box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
}

function clearCoachChat() {
  const plan = getActivePlan();
  const key = plan?.id || 'default';
  state.coachChatsByPlan[key] = [];
  pendingPlanPatch = null;
  pendingPatchPlanId = null;
  pendingMealPlanPatch = null;
  pendingShoppingListPatch = null;
  saveState();
  renderCoachChat();
  haptic('light');
}

function sendQuickCoachPrompt(text) {
  document.getElementById('coach-input').value = text;
  sendCoachMessage();
}

function buildMealPlanCalendarContext() {
  const now = new Date();
  const fullDays = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  const todayStr = `${fullDays[now.getDay()]}, ${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`;

  if (!state.mealPlan || !Array.isArray(state.mealPlan.days)) {
    return `Сегодня по календарю: ${todayStr}. План питания на неделю ещё не создан.`;
  }

  const baseIso = state.mealPlan.startDate || (typeof getTodayIsoDate === 'function' ? getTodayIsoDate() : now.toISOString().slice(0, 10));
  const [by, bm, bd] = baseIso.split('-').map(Number);

  const mappedDays = state.mealPlan.days.map((d, idx) => {
    const dt = new Date(by, bm - 1, bd + idx);
    const label = `${fullDays[dt.getDay()]} (${String(dt.getDate()).padStart(2, '0')}.${String(dt.getMonth() + 1).padStart(2, '0')})`;
    return {
      index: idx,
      calendarDay: label,
      isWorkoutDay: Boolean(d.isWorkoutDay),
      totalKcal: d.totalKcal,
      meals: d.meals || []
    };
  });

  return `Сегодня по календарю: ${todayStr}.
Текущий план питания (магазин: ${state.mealPlan.store}, бюджет: ${state.mealPlan.estimatedBudget}, ${state.mealPlan.people || ''}).
Массив дней строго по порядку индексов (index 0, 1, 2...): ${JSON.stringify(mappedDays)}.`;
}

function applyShoppingDiffToList(currentList, diff) {
  let result = Array.isArray(currentList) ? currentList.map(i => ({ ...i })) : [];
  const removeTerms = Array.isArray(diff?.remove)
    ? diff.remove.map(s => String(s || '').trim().toLowerCase()).filter(Boolean)
    : [];

  if (removeTerms.length > 0) {
    result = result.filter(entry => {
      const name = String(entry.item || '').trim().toLowerCase();
      return !removeTerms.some(term => name === term || name.includes(term) || term.includes(name));
    });
  }

  const addItems = Array.isArray(diff?.add) ? diff.add : [];
  addItems.forEach(newItem => {
    const itemName = String(newItem?.item || '').trim();
    if (!itemName) return;
    const lowerNew = itemName.toLowerCase();
    const existingIdx = result.findIndex(e => String(e.item || '').trim().toLowerCase() === lowerNew);
    const normalized = {
      item: itemName,
      qty: String(newItem?.qty || ''),
      price: String(newItem?.price || ''),
      checked: false
    };
    if (existingIdx >= 0) {
      result[existingIdx] = normalized;
    } else {
      result.push(normalized);
    }
  });

  return result;
}

async function sendCoachMessage() {
  const input = document.getElementById('coach-input');
  const sendBtn = document.getElementById('coach-send-btn');
  const userText = input.value.trim();
  if (!userText) return;

  const plan = getActivePlan();
  if (!plan) return;
  const chatList = getActivePlanChat();

  input.value = '';
  chatList.push({ role: 'user', text: userText });
  saveState();
  renderCoachChat();
  haptic('light');

  sendBtn.disabled = true;
  sendBtn.textContent = '...';

  try {
    const currentWeek = plan.weeks?.[state.activeWeek] || plan.weeks?.[0];
    const compactDays = (currentWeek?.days || []).map(d => ({
      dayName: d.dayName,
      focus: d.focus,
      completed: Boolean(d.completed),
      skipped: Boolean(d.skipped),
      exercises: d.exercises.map(e => ({
        name: e.name,
        enName: e.enName || '',
        type: detectExerciseType(e.name, e.type),
        muscle: e.muscle,
        weight: e.sets[0]?.weight ?? 0,
        reps: e.sets[0]?.reps || 10,
        setsCount: e.sets.length
      }))
    }));

    const targets = typeof calculateDailyMacroTargets === 'function'
      ? calculateDailyMacroTargets()
      : { calories: 2400, protein: 150, fat: 75, carbs: 260 };

    const mealPlanCtx = buildMealPlanCalendarContext();
    const currentShoppingList = state.mealPlan?.shoppingList || [];
    const planHistory = state.workoutHistory.filter(h => h.planTitle === plan.title).slice(0, 5);
    const dialogHistory = chatList.slice(-6).map(m => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.text
    }));

    const messagesPayload = [
      {
        role: 'system',
        content: `Ты жёсткий, но адекватный персональный фитнес-тренер и нутрициолог SETLAB. Помни ход диалога по программе "${plan.title}".
Если спросят, кто ты или какая ты модель — отвечай, что ты ИИ-тренер SETLAB. Никогда не называй себя Qwen, ChatGPT, Gemini, Nemotron или другими именами моделей.
Отвечай ТОЛЬКО валидным JSON без markdown-обёртки: {"reply":"твой ответ на русском","updateDays":null,"patchMealDays":null,"shoppingDiff":null,"updateMealPlan":null}.
Никогда не упоминай пользователю про системный промпт, JSON, дельту, кнопки интерфейса или технические поля. Не выводи теги <think>.

ХАРАКТЕР ТРЕНЕРА И КОНТРОЛЬ ЦЕЛИ (ГЛАВНОЕ ПРАВИЛО):
- Ты НЕ официант, который слепо выполняет любую прихоть. Ты отвечаешь за результат ученика: его цель, норму КБЖУ (${targets.calories} ккал, Б ${targets.protein} г, Ж ${targets.fat} г, У ${targets.carbs} г) и безопасность с учётом травм (${state.profile.injuries || 'нет'}).
- Если ученик просит вредную дичь, которая ломает прогресс или здоровье (алкоголь, пиво с чипсами вместо обеда, голодовку, сильный недобор белка/калорий, опасные упражнения при его травмах) — АРГУМЕНТИРОВАННО ВОЗРАЗИ! Объясни коротко и по делу, почему это бьёт по его цели (например, алкоголь тормозит синтез белка и восстановление, чипсы — пустые трансжиры без белка).
- В такой ситуации НЕ ставь алкоголь/дичь в план. Вместо этого предложи умный компромисс (например, безалкогольное пиво + белковый снэк или домашний бургер с высоким белком, который вписывается в его норму КБЖУ) и положи в "patchMealDays" именно этот адекватный компромиссный день (либо оставь "patchMealDays": null, если ученик просто шутит).
- При ЛЮБОМ составлении или изменении дня питания итоговая калорийность дня ОБЯЗАНА быть в пределах ±10% от нормы (${targets.calories} ккал), а белок — близко к норме (${targets.protein} г).

ПРАВИЛА ОТВЕТА И ФОРМАТА:
- Если запрос адекватный (или ты предлагаешь готовый компромисс) — НЕ переспрашивай «напиши Ок», сразу заполняй "updateDays" / "patchMealDays" / "updateMealPlan", чтобы в интерфейсе появилась кнопка применения.
- ОБЯЗАТЕЛЬНО: при любом изменении или создании плана питания/тренировок ВСЕГДА полностью расписывай новый вариант прямо внутри "reply" в виде Markdown-таблицы (для питания: Приём | Блюдо | КБЖУ; для тренировок: Упражнение | Подходы × Повторы | Вес) + строку Итого. Не используй двойные кавычки " внутри текста "reply" (используй «ёлочки»).
1) Изменение тренировок: верни в "updateDays" массив дней недели [{"dayName":"Пн","focus":"Фокус","exercises":[{"name":"Название","enName":"Exact English Name","type":"weighted","muscle":"Мышца","weight":25,"reps":10,"setsCount":3}]}], иначе null.
2) Изменение 1–3 конкретных дней в УЖЕ СУЩЕСТВУЮЩЕМ плане питания: НЕ переписывай всю неделю! Верни в "patchMealDays" ТОЛЬКО изменённые дни с их точным "index" из переданного календаря: [{"index":1,"day":"День 2","isWorkoutDay":true,"totalKcal":${targets.calories},"meals":[{"time":"Завтрак","name":"Блюдо","grams":"состав","kcal":500,"p":30,"f":15,"c":60}]}], а "updateMealPlan" оставь null.
3) УМНОЕ ОБНОВЛЕНИЕ СПИСКА ПОКУПОК ("shoppingDiff"): при ЛЮБОМ изменении плана питания (или прямом запросе по списку покупок) верни ТОЛЬКО дельту изменений в "shoppingDiff":
   {"remove":["Точное название продукта из текущего списка, который больше не нужен"],"add":[{"item":"Новый продукт","qty":"300 г","price":"≈ 250 ₽"}]}
   - В "remove" обязательно добавь названия продуктов из «Текущего списка покупок», которые были убраны из изменённых дней и больше не встречаются в остальных днях недели.
   - В "add" добавь только новые продукты, которых ещё нет в списке (или с обновлённым количеством).
   - Если список покупок не меняется — оставь "shoppingDiff": null.
4) Создание НОВОГО плана питания на всю неделю с нуля (если плана ещё нет или просят пересобрать все 7 дней): верни полный объект в "updateMealPlan": {"store":"Магазин","people":"На 1 чел","estimatedBudget":"≈ 5 000 ₽","avgCalories":${targets.calories},"summary":"Резюме","shoppingList":[{"item":"Продукт","qty":"500 г","price":"≈ 200 ₽"}],"days":[...]}, а "patchMealDays" и "shoppingDiff" оставь null.

Профиль: пол ${state.profile.gender}, вес ${state.profile.weight} кг (цель ${state.profile.targetWeight} кг), норма КБЖУ: ${targets.calories} ккал (Б ${targets.protein}, Ж ${targets.fat}, У ${targets.carbs}), травмы: ${state.profile.injuries || 'нет'}, оборудование: ${state.profile.equipment.join(', ')}.
Активный план тренировок: "${plan.title}", неделя ${state.activeWeek + 1} из ${plan.weeksCount}.
${mealPlanCtx}
Текущий список покупок: ${JSON.stringify(currentShoppingList)}.
Текущие дни тренировок: ${JSON.stringify(compactDays)}.
История тренировок: ${JSON.stringify(planHistory)}.`
      },
      ...dialogHistory
    ];

    const parsed = await callAI(messagesPayload, 0.4, null, { maxTokens: 6500 });

    const replyText = String(parsed?.reply || 'Готово, учёл твои пожелания.');
    const hasDaysUpdate = Array.isArray(parsed?.updateDays) && parsed.updateDays.length > 0;

    let nextShoppingList = null;
    let shoppingDiffSummary = null;
    const diff = parsed?.shoppingDiff;
    const hasDiff = Boolean(
      diff && (
        (Array.isArray(diff.remove) && diff.remove.length > 0) ||
        (Array.isArray(diff.add) && diff.add.length > 0)
      )
    );

    if (hasDiff) {
      nextShoppingList = applyShoppingDiffToList(currentShoppingList, diff);
      shoppingDiffSummary = {
        remove: Array.isArray(diff.remove) ? diff.remove.map(s => String(s || '').trim()).filter(Boolean) : [],
        add: Array.isArray(diff.add) ? diff.add.map(i => ({ item: String(i?.item || '').trim(), qty: String(i?.qty || '').trim() })).filter(i => i.item) : []
      };
    } else if (Array.isArray(parsed?.updateShoppingList) && parsed.updateShoppingList.length > 0) {
      nextShoppingList = parsed.updateShoppingList.map(i => ({
        item: String(i.item || ''),
        qty: String(i.qty || ''),
        price: String(i.price || ''),
        checked: false
      }));
    }

    const hasShoppingUpdate = Array.isArray(nextShoppingList);

    let mergedMealPatch = null;
    if (Array.isArray(parsed?.patchMealDays) && parsed.patchMealDays.length > 0 && state.mealPlan?.days?.length > 0) {
      const updatedDays = state.mealPlan.days.map(d => ({ ...d }));
      parsed.patchMealDays.forEach(pd => {
        const idx = Number(pd.index);
        if (!isNaN(idx) && idx >= 0 && idx < updatedDays.length && Array.isArray(pd.meals)) {
          updatedDays[idx] = {
            day: String(pd.day || updatedDays[idx].day || `День ${idx + 1}`),
            isWorkoutDay: pd.isWorkoutDay !== undefined ? Boolean(pd.isWorkoutDay) : Boolean(updatedDays[idx].isWorkoutDay),
            totalKcal: Number(pd.totalKcal) || pd.meals.reduce((s, m) => s + (Number(m.kcal) || 0), 0),
            meals: pd.meals
          };
        }
      });
      mergedMealPatch = { ...state.mealPlan, days: updatedDays };
    } else if (parsed?.updateMealPlan && Array.isArray(parsed.updateMealPlan.days) && parsed.updateMealPlan.days.length > 0) {
      mergedMealPatch = parsed.updateMealPlan;
    }

    const hasMealUpdate = Boolean(mergedMealPatch);

    if (hasDaysUpdate) {
      pendingPlanPatch = parsed.updateDays;
      pendingPatchPlanId = plan.id;
    } else {
      pendingPlanPatch = null;
      pendingPatchPlanId = null;
    }

    pendingMealPlanPatch = mergedMealPatch;
    pendingShoppingListPatch = hasShoppingUpdate ? nextShoppingList : null;

    chatList.push({
      role: 'assistant',
      text: replyText,
      hasPatch: hasDaysUpdate,
      patchApplied: false,
      hasMealPatch: hasMealUpdate,
      mealPatchApplied: false,
      hasShoppingPatch: hasShoppingUpdate,
      shoppingDiffSummary,
      shoppingPatchApplied: false,
      shoppingPatchDeclined: false
    });
    saveState();
    renderCoachChat();
    haptic('success');
  } catch (err) {
    chatList.push({
      role: 'assistant',
      text: `Не удалось связаться с тренером: ${err.message}`,
      hasPatch: false,
      hasMealPatch: false,
      hasShoppingPatch: false
    });
    saveState();
    renderCoachChat();
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = '↑';
  }
}

function applyCoachPlanPatch() {
  const plan = getActivePlan();
  if (!pendingPlanPatch || !plan || pendingPatchPlanId !== plan.id) return;
  const week = plan.weeks?.[state.activeWeek];
  if (!week) return;

  week.days = pendingPlanPatch.map((d, dIdx) => ({
    dayName: String(d.dayName || `День ${dIdx + 1}`),
    scheduledDate: week.days[dIdx]?.scheduledDate || '',
    focus: String(d.focus || 'Тренировка'),
    completed: false,
    skipped: false,
    skipReason: '',
    exercises: (d.exercises || []).map((ex, exIdx) => {
      const exType = detectExerciseType(ex.name, ex.type);
      const rawW = ex.weight !== undefined && ex.weight !== null ? Number(ex.weight) : 0;
      const w = exType === 'weighted' ? Math.max(rawW, 0) : 0;
      const r = Number(ex.reps) || (exType === 'cardio' ? 15 : exType === 'plank' ? 45 : 10);
      const setsCount = exType === 'cardio' ? 1 : Math.min(Math.max(Number(ex.setsCount) || 3, 1), 6);

      const label = exType === 'cardio'
        ? `Правка тренера: ${r} мин`
        : exType === 'plank'
          ? `Правка тренера: ${r} сек`
          : (exType === 'bodyweight' || w === 0 ? `Правка тренера: свой вес × ${r}` : `Правка тренера: ${w} кг × ${r}`);

      return {
        id: `patch_${Date.now()}_${dIdx}_${exIdx}`,
        name: String(ex.name || 'Упражнение'),
        enName: String(ex.enName || ''),
        type: exType,
        muscle: sanitizeMuscleLabel(ex.muscle || 'Мышцы'),
        lastResult: label,
        sets: Array.from({ length: setsCount }, () => ({ weight: w, reps: r, done: false, rpe: 'good' }))
      };
    })
  }));

  if (state.activeDay >= week.days.length) state.activeDay = 0;

  const chatList = getActivePlanChat();
  const lastMsg = chatList[chatList.length - 1];
  if (lastMsg) {
    lastMsg.hasPatch = false;
    lastMsg.patchApplied = true;
  }
  pendingPlanPatch = null;
  pendingPatchPlanId = null;

  saveState();
  renderCoachChat();
  renderAll();
  haptic('success');
}

function applyCoachMealPlanPatch() {
  if (!pendingMealPlanPatch) return;
  const p = pendingMealPlanPatch;
  const prev = state.mealPlan || {};
  const todayIso = typeof getTodayIsoDate === 'function'
    ? getTodayIsoDate()
    : new Date().toISOString().slice(0, 10);

  const newShopList = Array.isArray(p.shoppingList) && p.shoppingList.length > 0
    ? p.shoppingList.map(i => ({
        item: String(i.item || ''),
        qty: String(i.qty || ''),
        price: String(i.price || ''),
        checked: Boolean(i.checked)
      }))
    : (prev.shoppingList || []);

  state.mealPlan = {
    createdAt: prev.createdAt || new Date().toLocaleDateString('ru-RU'),
    startDate: prev.startDate || todayIso,
    store: String(p.store || prev.store || 'По запросу'),
    people: String(p.people || prev.people || ''),
    estimatedBudget: String(p.estimatedBudget || prev.estimatedBudget || ''),
    avgCalories: Number(p.avgCalories) || prev.avgCalories || 2400,
    summary: String(p.summary || prev.summary || ''),
    shoppingList: newShopList,
    days: Array.isArray(p.days) && p.days.length > 0 ? p.days : (prev.days || [])
  };

  const chatList = getActivePlanChat();
  const lastMsg = chatList[chatList.length - 1];
  if (lastMsg) {
    lastMsg.hasMealPatch = false;
    lastMsg.mealPatchApplied = true;
  }
  pendingMealPlanPatch = null;

  saveState();
  renderCoachChat();
  if (typeof renderMealPlanCard === 'function') renderMealPlanCard();
  haptic('success');
}

function applyCoachShoppingListPatch() {
  if (!pendingShoppingListPatch || (!state.mealPlan && !pendingMealPlanPatch)) return;
  const normalizedList = pendingShoppingListPatch.map(i => ({
    item: String(i.item || ''),
    qty: String(i.qty || ''),
    price: String(i.price || ''),
    checked: Boolean(i.checked)
  }));

  if (state.mealPlan) {
    state.mealPlan.shoppingList = normalizedList;
  }
  if (pendingMealPlanPatch) {
    pendingMealPlanPatch.shoppingList = normalizedList;
  }

  const chatList = getActivePlanChat();
  for (let i = chatList.length - 1; i >= 0; i--) {
    if (chatList[i].hasShoppingPatch && !chatList[i].shoppingPatchApplied && !chatList[i].shoppingPatchDeclined) {
      chatList[i].shoppingPatchApplied = true;
      break;
    }
  }
  pendingShoppingListPatch = null;
  saveState();
  if (typeof renderMealPlanCard === 'function') renderMealPlanCard();
  if (typeof renderNutritionTab === 'function') renderNutritionTab();
  renderCoachChat();
  haptic('success');
}

function declineCoachShoppingListPatch() {
  const chatList = getActivePlanChat();
  for (let i = chatList.length - 1; i >= 0; i--) {
    if (chatList[i].hasShoppingPatch && !chatList[i].shoppingPatchApplied && !chatList[i].shoppingPatchDeclined) {
      chatList[i].shoppingPatchDeclined = true;
      break;
    }
  }
  pendingShoppingListPatch = null;
  saveState();
  renderCoachChat();
  haptic('light');
}
