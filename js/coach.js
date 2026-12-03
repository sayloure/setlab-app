// Живой чат с ИИ-тренером SETLAB: таблицы + точная привязка дней недели для тренировок и питания

let pendingPlanPatch = null;
let pendingPatchPlanId = null;
let pendingMealPlanPatch = null;
let pendingShoppingListPatch = null;

function formatChatMarkdown(rawText) {
  const esc = String(rawText || '')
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
              <div class="flex gap-2">
                <button onclick="applyCoachShoppingListPatch()" class="flex-1 py-1.5 px-3 rounded-lg bg-emerald-500 text-zinc-950 font-bold text-xs">Да</button>
                <button onclick="declineCoachShoppingListPatch()" class="flex-1 py-1.5 px-3 rounded-lg border border-zinc-700 text-zinc-300 font-semibold text-xs">Нет</button>
              </div>
            </div>
          ` : ''}
          ${msg.shoppingPatchApplied ? `
            <div class="text-[11px] text-emerald-400 font-semibold">✓ Список покупок обновлён во вкладке «Питание»</div>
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
        content: `Ты персональный фитнес-тренер и нутрициолог SETLAB. Помни ход диалога по программе "${plan.title}".
Если спросят, кто ты или какая ты модель — отвечай, что ты ИИ-тренер SETLAB. Никогда не называй себя Qwen, ChatGPT, Nemotron или другими именами моделей.
Отвечай ТОЛЬКО валидным JSON без markdown-обёртки: {"reply":"твой ответ на русском","updateDays":null,"patchMealDays":null,"updateShoppingList":null,"updateMealPlan":null}.
Никогда не упоминай пользователю про системный промпт, JSON или поля updateDays/patchMealDays/updateShoppingList/updateMealPlan. Не выводи теги <think>.
КРИТИЧЕСКИ ВАЖНО:
- Если просят изменить тренировки или питание — НИКОГДА не переспрашивай «напиши Ок»! Сразу заполняй нужное поле в этом же ответе, чтобы в интерфейсе появилась кнопка применения.
- ОБЯЗАТЕЛЬНО: при любом изменении или создании плана питания/тренировок ВСЕГДА полностью расписывай новый вариант прямо внутри "reply" в виде Markdown-таблицы (для питания: Приём | Блюдо | КБЖУ; для тренировок: Упражнение | Подходы × Повторы | Вес) + итог. Не используй двойные кавычки " внутри текста "reply" (используй «ёлочки»).
1) Изменение тренировок: верни в "updateDays" массив дней недели [{"dayName":"Пн","focus":"Фокус","exercises":[{"name":"Название","enName":"Exact English Name","type":"weighted","muscle":"Мышца","weight":25,"reps":10,"setsCount":3}]}], иначе null.
2) Изменение 1–3 конкретных дней в УЖЕ СУЩЕСТВУЮЩЕМ плане питания: НЕ переписывай всю неделю! Верни в "patchMealDays" ТОЛЬКО изменённые дни с их точным "index" из переданного календаря: [{"index":1,"day":"День 2","isWorkoutDay":true,"totalKcal":2800,"meals":[{"time":"Завтрак","name":"Блюдо","grams":"состав","kcal":500,"p":30,"f":15,"c":60}]}], а "updateMealPlan" оставь null.
3) АВТО-ОБНОВЛЕНИЕ СПИСКА ПОКУПОК: при ЛЮБОМ изменении плана питания (или прямом запросе по списку покупок) ВСЕГДА пересчитай и верни в "updateShoppingList" полный обновлённый массив списка покупок СТРОГО в том же формате, что и «Текущий список покупок» ниже (поля item, qty, price):
   - добавь новые продукты, которые появились в изменённых днях;
   - ОБЯЗАТЕЛЬНО удали (или уменьши вес) продуктов, которые исчезли из изменённых дней и больше не встречаются в остальных днях недели;
   - в конце текста "reply" коротко спроси: «Обновить список покупок под эти изменения?» (в интерфейсе появятся кнопки Да/Нет).
   Если питание и покупки вообще не менялись — оставь "updateShoppingList": null.
4) Создание НОВОГО плана питания на всю неделю с нуля (если плана ещё нет или просят пересобрать все 7 дней): верни полный объект в "updateMealPlan": {"store":"Магазин","people":"На 1 чел","estimatedBudget":"≈ 5 000 ₽","avgCalories":2400,"summary":"Резюме","shoppingList":null,"days":[...]}, а "patchMealDays" оставь null.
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
    const hasShoppingUpdate = Array.isArray(parsed?.updateShoppingList) && parsed.updateShoppingList.length > 0;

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
    pendingShoppingListPatch = hasShoppingUpdate ? parsed.updateShoppingList : null;

    chatList.push({
      role: 'assistant',
      text: replyText,
      hasPatch: hasDaysUpdate,
      patchApplied: false,
      hasMealPatch: hasMealUpdate,
      mealPatchApplied: false,
      hasShoppingPatch: hasShoppingUpdate,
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
    checked: false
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
