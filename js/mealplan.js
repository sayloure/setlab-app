// Модуль плана питания: режимы питания, управление карточками приёмов пищи, подбор в пустую карточку, календарь, "Съел" и авто-синхронизация покупок

let mealPlanModalMode = null; // 'survey' | 'custom' | 'view'
let mealPlanViewTab = 'menu'; // 'menu' | 'shop'
let mealPlanSelectedDayIdx = 0;
let mealSwapTarget = null; // { dayIdx, mealIdx, isEmptyFill: boolean }
let showAddMealSlotBox = false;
let isSyncingShoppingList = false;
let shopSyncDebounceTimer = null;
let shopSyncStatusText = '';

const MEAL_REGIME_TEMPLATES = [
  { id: 'classic3', label: 'Классика (3 приёма)', slots: ['Завтрак', 'Обед', 'Ужин'] },
  { id: 'sport4', label: 'Спорт (4 приёма)', slots: ['Завтрак', 'Обед', 'Полдник', 'Ужин'] },
  { id: 'split5', label: 'Дробный (5 приёмов)', slots: ['Завтрак', 'Перекус', 'Обед', 'Полдник', 'Ужин'] },
  { id: 'if16_8', label: 'Интервальное 16/8', slots: ['Первый приём (12:00)', 'Перекус (16:00)', 'Второй приём (19:30)'] }
];

const mealPlanSurveyDraft = {
  store: 'Пятёрочка',
  budget: '4000–6000 ₽',
  people: 'Только для себя',
  regimeId: 'split5',
  mealsPerDay: 'Дробный (5 приёмов): Завтрак, Перекус, Обед, Полдник, Ужин',
  cooking: 'Просто и быстро (до 20 мин)',
  notes: ''
};

function mpGetTodayIso() {
  if (typeof getTodayIsoDate === 'function') return getTodayIsoDate();
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getMealPlanDayInfo(mp, dayIdx) {
  const baseIso = mp?.startDate || mpGetTodayIso();
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + dayIdx);
  const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  const shortDate = `${String(dt.getDate()).padStart(2, '0')}.${String(dt.getMonth() + 1).padStart(2, '0')}`;
  const dayNames = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const fullDayNames = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  const dayShort = dayNames[dt.getDay()];
  const dayFull = fullDayNames[dt.getDay()];
  return { iso, shortDate, dayShort, dayFull, isToday: iso === mpGetTodayIso() };
}

function mapMealTimeToSectionId(timeStr) {
  const t = String(timeStr || '').toLowerCase();
  if (t.includes('завтрак') || t.includes('первый')) return 'breakfast';
  if (t.includes('обед')) return 'lunch';
  if (t.includes('ужин') || t.includes('второй')) return 'dinner';
  return 'snack';
}

function isPlanMealLogged(dateIso, dayIdx, mealIdx) {
  const key = `mp_${dateIso}_${dayIdx}_${mealIdx}`;
  const entries = (state.nutritionLog || {})[dateIso] || [];
  return entries.some(e => e.planMealKey === key);
}

function toggleLogPlanMeal(dayIdx, mealIdx) {
  const mp = state.mealPlan;
  const meal = mp?.days?.[dayIdx]?.meals?.[mealIdx];
  if (!meal || meal.isEmpty) return;

  const dayInfo = getMealPlanDayInfo(mp, dayIdx);
  const key = `mp_${dayInfo.iso}_${dayIdx}_${mealIdx}`;

  if (!state.nutritionLog || typeof state.nutritionLog !== 'object') state.nutritionLog = {};
  if (!Array.isArray(state.nutritionLog[dayInfo.iso])) state.nutritionLog[dayInfo.iso] = [];

  const entries = state.nutritionLog[dayInfo.iso];
  const existingIdx = entries.findIndex(e => e.planMealKey === key);

  if (existingIdx !== -1) {
    entries.splice(existingIdx, 1);
    haptic('light');
  } else {
    entries.unshift({
      id: `food_${Date.now()}`,
      planMealKey: key,
      mealType: mapMealTimeToSectionId(meal.time),
      dishName: String(meal.name || 'Блюдо из плана'),
      weightGrams: 0,
      calories: Math.round(Number(meal.kcal) || 0),
      protein: Math.round(Number(meal.p) || 0),
      fat: Math.round(Number(meal.f) || 0),
      carbs: Math.round(Number(meal.c) || 0),
      photoThumb: ''
    });
    haptic('success');
  }

  saveState();
  renderMealPlanModal();
  if (typeof renderNutritionTab === 'function') renderNutritionTab();
}

function mpApplyShoppingDiff(currentList, diff) {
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
      checked: existingIdx >= 0 ? Boolean(result[existingIdx].checked) : false
    };
    if (existingIdx >= 0) {
      result[existingIdx] = normalized;
    } else {
      result.push(normalized);
    }
  });

  return result;
}

function scheduleShoppingListSync() {
  if (!state.mealPlan) return;
  if (shopSyncDebounceTimer) clearTimeout(shopSyncDebounceTimer);
  shopSyncStatusText = '⏳ Синхронизирую покупки...';
  renderMealPlanModal();

  shopSyncDebounceTimer = setTimeout(() => {
    syncShoppingListWithMenu();
  }, 1100);
}

async function syncShoppingListWithMenu() {
  const mp = state.mealPlan;
  if (!mp || isSyncingShoppingList) return;

  const allMeals = (mp.days || []).flatMap(d =>
    (d.meals || []).filter(m => !m.isEmpty && m.name).map(m => `${m.name}${m.grams ? ` (${m.grams})` : ''}`)
  );

  if (allMeals.length === 0) {
    mp.shoppingList = [];
    shopSyncStatusText = '';
    saveState();
    renderMealPlanModal();
    renderMealPlanCard();
    return;
  }

  isSyncingShoppingList = true;
  shopSyncStatusText = '⏳ Обновляю список покупок...';
  renderMealPlanModal();

  try {
    const currentShop = mp.shoppingList || [];
    const parsed = await callAI([
      {
        role: 'system',
        content: `Ты нутрициолог. Пользователь изменил или удалил блюда в своём недельном плане питания.
Сверь «Текущий список покупок» с актуальным списком всех блюд за неделю и верни ТОЛЬКО дельту изменений в валидном JSON без markdown:
{"remove":["Точное название продукта из текущего списка, который больше нигде не используется"],"add":[{"item":"Продукт","qty":"обновлённое или новое кол-во","price":"≈ 200 ₽"}]}
- В "remove" ОБЯЗАТЕЛЬНО добавь продукты, которые исчезли из меню и больше не встречаются ни в одном блюде.
- В "add" добавь новые продукты или существующие продукты с уменьшенным/увеличенным количеством.
- Если ничего менять не нужно — верни {"remove":[],"add":[]}.`
      },
      {
        role: 'user',
        content: `Магазин: ${mp.store || 'любой'}, порции: ${mp.people || 'на 1 чел'}.
Актуальные блюда за всю неделю: ${JSON.stringify(allMeals)}.
Текущий список покупок: ${JSON.stringify(currentShop)}.`
      }
    ], 0.2, null, { maxTokens: 1500 });

    if (parsed && (Array.isArray(parsed.remove) || Array.isArray(parsed.add))) {
      mp.shoppingList = mpApplyShoppingDiff(currentShop, parsed);
      saveState();
    }
    shopSyncStatusText = '✓ Покупки синхронизированы';
    setTimeout(() => {
      if (shopSyncStatusText === '✓ Покупки синхронизированы') {
        shopSyncStatusText = '';
        if (mealPlanModalMode === 'view') renderMealPlanModal();
      }
    }, 2500);
  } catch (err) {
    shopSyncStatusText = '';
  } finally {
    isSyncingShoppingList = false;
    if (mealPlanModalMode === 'view') renderMealPlanModal();
    renderMealPlanCard();
  }
}

function deleteMealCardFromDay(dayIdx, mealIdx) {
  const dayObj = state.mealPlan?.days?.[dayIdx];
  if (!dayObj || !Array.isArray(dayObj.meals)) return;
  const removed = dayObj.meals[mealIdx];
  const wasFilled = Boolean(removed && !removed.isEmpty && removed.name);

  dayObj.meals.splice(mealIdx, 1);
  dayObj.totalKcal = dayObj.meals.reduce((s, m) => s + (Number(m.kcal) || 0), 0);
  saveState();
  renderMealPlanModal();
  haptic('light');

  if (wasFilled) {
    scheduleShoppingListSync();
  }
}

function toggleAddMealSlotBox() {
  showAddMealSlotBox = !showAddMealSlotBox;
  renderMealPlanModal();
  haptic('light');
}

function addEmptyMealCardToDay(dayIdx, slotTitle) {
  const dayObj = state.mealPlan?.days?.[dayIdx];
  if (!dayObj) return;
  if (!Array.isArray(dayObj.meals)) dayObj.meals = [];

  const title = String(slotTitle || '').trim() || 'Перекус';
  dayObj.meals.push({
    time: title,
    name: '',
    grams: '',
    kcal: 0,
    p: 0,
    f: 0,
    c: 0,
    isEmpty: true
  });

  showAddMealSlotBox = false;
  saveState();
  renderMealPlanModal();
  haptic('medium');
}

function resetMealPlan() {
  if (!confirm('Сбросить текущий план питания и список покупок?')) return;
  state.mealPlan = null;
  saveState();
  closeMealPlanModal();
  renderMealPlanCard();
  haptic('medium');
}

function renderMealPlanCard() {
  const card = document.getElementById('nutr-mealplan-card');
  if (!card) return;

  const mp = state.mealPlan;

  if (!mp) {
    card.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="text-xs font-black uppercase tracking-wider text-white">🗓️ План питания на неделю</div>
          <div class="text-[11px] text-zinc-400 mt-0.5">С учётом твоих тренировок, цели и КБЖУ</div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <button onclick="openMealPlanModal('survey')"
          class="py-2.5 px-3 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold active:scale-95 transition">
          📋 Пройти опрос
        </button>
        <button onclick="openMealPlanModal('custom')"
          class="py-2.5 px-3 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-200 text-xs font-bold active:scale-95 transition">
          ✍️ Свой запрос
        </button>
      </div>
    `;
    return;
  }

  const totalShopItems = (mp.shoppingList || []).length;
  const checkedShopItems = (mp.shoppingList || []).filter(i => i.checked).length;
  const metaParts = [mp.store || 'Любой магазин', mp.people, mp.estimatedBudget].filter(Boolean).join(' · ');

  card.innerHTML = `
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <div class="text-xs font-black uppercase tracking-wider text-white">🗓️ План питания на неделю</div>
        <div class="text-[11px] text-zinc-400 mt-0.5 truncate">${metaParts}</div>
      </div>
      <span class="text-[10px] px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold shrink-0">
        ~${mp.avgCalories || ''} ккал
      </span>
    </div>

    ${mp.summary ? `<div class="text-[11px] text-zinc-300 leading-snug bg-zinc-950 border border-zinc-800/90 rounded-xl p-2.5">${mp.summary}</div>` : ''}

    <div class="flex items-center gap-1.5">
      <button onclick="openMealPlanModal('view')"
        class="flex-1 py-2.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold active:scale-95 transition">
        Открыть план ${totalShopItems ? `(покупки ${checkedShopItems}/${totalShopItems})` : ''}
      </button>
      <button onclick="openMealPlanModal('survey')" title="Редактировать план"
        class="py-2.5 px-3 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-300 text-xs font-bold">
        ✎
      </button>
      <button onclick="resetMealPlan()" title="Сбросить план"
        class="py-2.5 px-3 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-rose-400 text-xs font-bold">
        🗑
      </button>
    </div>
  `;
}

function openMealPlanModal(mode) {
  mealPlanModalMode = mode;
  mealSwapTarget = null;
  showAddMealSlotBox = false;

  if (mode === 'view' && state.mealPlan) {
    if (!state.mealPlan.startDate) {
      state.mealPlan.startDate = mpGetTodayIso();
      saveState();
    }
    const days = state.mealPlan.days || [];
    const todayIdx = days.findIndex((_, idx) => getMealPlanDayInfo(state.mealPlan, idx).isToday);
    mealPlanSelectedDayIdx = todayIdx !== -1 ? todayIdx : 0;
  }

  const modal = document.getElementById('mealplan-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  renderMealPlanModal();
  haptic('light');
}

function closeMealPlanModal() {
  const modal = document.getElementById('mealplan-modal');
  if (modal) modal.classList.add('hidden');
  document.body.style.overflow = '';
  mealPlanModalMode = null;
  mealSwapTarget = null;
  showAddMealSlotBox = false;
  renderMealPlanCard();
  haptic('light');
}

function openMealSwapModal(dayIdx, mealIdx, isEmptyFill = false) {
  mealSwapTarget = { dayIdx, mealIdx, isEmptyFill };
  renderMealPlanModal();
  haptic('light');
}

function closeMealSwapModal() {
  mealSwapTarget = null;
  renderMealPlanModal();
  haptic('light');
}

async function confirmMealSwap() {
  if (!mealSwapTarget || !state.mealPlan) return;
  const { dayIdx, mealIdx, isEmptyFill } = mealSwapTarget;
  const dayObj = state.mealPlan.days?.[dayIdx];
  const oldMeal = dayObj?.meals?.[mealIdx];
  if (!oldMeal) return;

  const wish = document.getElementById('mp-swap-wish')?.value?.trim() || '';
  const btn = document.getElementById('mp-swap-confirm-btn');
  const statusEl = document.getElementById('mp-swap-status');

  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ ИИ подбирает блюдо...';
  }
  if (statusEl) statusEl.textContent = '';

  try {
    const targets = typeof calculateDailyMacroTargets === 'function'
      ? calculateDailyMacroTargets()
      : { calories: 2500, protein: 150, fat: 80, carbs: 280 };

    const currentDayKcal = (dayObj.meals || []).reduce((s, m) => s + (Number(m.kcal) || 0), 0);
    const remainingKcal = Math.max(250, targets.calories - currentDayKcal);
    const otherMealsNames = (dayObj.meals || [])
      .filter((_, i) => i !== mealIdx && !dayObj.meals[i].isEmpty)
      .map(m => m.name)
      .join(', ');

    const userPrompt = isEmptyFill
      ? `Нужно заполнить пустой приём пищи "${oldMeal.time}" в дне, где уже есть: ${otherMealsNames || 'пока пусто'}. Ориентируйся на остаток дня (~${remainingKcal} ккал, дневная норма ${targets.calories} ккал, Б ${targets.protein}г). Пожелание пользователя: ${wish || 'нет особых пожеланий, предложи сбалансированный вариант'}.`
      : `Нужно заменить блюдо "${oldMeal.name}" (${oldMeal.time}, ~${oldMeal.kcal} ккал, Б:${oldMeal.p} Ж:${oldMeal.f} У:${oldMeal.c}). Пожелание пользователя: ${wish || 'нет особых пожеланий, просто предложи другой вкусный вариант'}.`;

    const parsed = await callAI([
      {
        role: 'system',
        content: `Ты спортивный нутрициолог. Подбери одно блюдо для приёма пищи "${oldMeal.time}" из обычных продуктов магазина "${state.mealPlan.store || 'любого супермаркета'}".
Отвечай ТОЛЬКО валидным JSON без markdown:
{"time":"${oldMeal.time || 'Приём пищи'}","name":"Название блюда","grams":"состав и вес в граммах","kcal":${isEmptyFill ? remainingKcal : (oldMeal.kcal || 450)},"p":30,"f":12,"c":45}`
      },
      { role: 'user', content: userPrompt }
    ], 0.55, null, { maxTokens: 500 });

    if (!parsed?.name) throw new Error('Не удалось подобрать блюдо');

    dayObj.meals[mealIdx] = {
      time: String(parsed.time || oldMeal.time || 'Приём пищи'),
      name: String(parsed.name),
      grams: String(parsed.grams || ''),
      kcal: Math.round(Number(parsed.kcal) || 400),
      p: Math.round(Number(parsed.p) || 25),
      f: Math.round(Number(parsed.f) || 12),
      c: Math.round(Number(parsed.c) || 40),
      isEmpty: false
    };

    dayObj.totalKcal = dayObj.meals.reduce((s, m) => s + (Number(m.kcal) || 0), 0);
    saveState();
    mealSwapTarget = null;
    renderMealPlanModal();
    haptic('success');

    scheduleShoppingListSync();
  } catch (err) {
    if (statusEl) statusEl.textContent = `Ошибка: ${err.message}`;
    if (btn) {
      btn.disabled = false;
      btn.textContent = '✨ Попробовать снова';
    }
  }
}

function setMealSurveyField(field, value) {
  mealPlanSurveyDraft[field] = value;
  renderMealPlanModal();
  haptic('light');
}

function selectMealRegimeTemplate(regimeId) {
  const found = MEAL_REGIME_TEMPLATES.find(r => r.id === regimeId);
  if (!found) return;
  mealPlanSurveyDraft.regimeId = found.id;
  mealPlanSurveyDraft.mealsPerDay = `${found.label}: ${found.slots.join(', ')}`;
  renderMealPlanModal();
  haptic('light');
}

function fillMealCustomPrompt(text) {
  const ta = document.getElementById('mp-custom-prompt');
  if (ta) {
    ta.value = text;
    ta.focus();
  }
  haptic('light');
}

function setMealPlanViewTab(tab) {
  mealPlanViewTab = tab;
  renderMealPlanModal();
  haptic('light');
}

function selectMealPlanDay(idx) {
  mealPlanSelectedDayIdx = idx;
  showAddMealSlotBox = false;
  renderMealPlanModal();
  haptic('light');
}

function toggleMealShopItem(idx) {
  if (!state.mealPlan?.shoppingList?.[idx]) return;
  state.mealPlan.shoppingList[idx].checked = !state.mealPlan.shoppingList[idx].checked;
  saveState();
  renderMealPlanModal();
  haptic('light');
}

function renderSurveyChips(field, options) {
  return `
    <div class="flex flex-wrap gap-1.5">
      ${options.map(opt => {
        const active = mealPlanSurveyDraft[field] === opt;
        return `
          <button type="button" onclick="setMealSurveyField('${field}', '${opt}')"
            class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              active
                ? 'bg-emerald-500 text-zinc-950 border-emerald-500'
                : 'bg-zinc-950 text-zinc-300 border-zinc-800'
            }">
            ${opt}
          </button>
        `;
      }).join('')}
    </div>
  `;
}

function renderMealPlanModal() {
  const modal = document.getElementById('mealplan-modal');
  if (!modal) return;

  const headerTitle = mealPlanModalMode === 'survey'
    ? 'Опрос: план питания'
    : mealPlanModalMode === 'custom'
      ? 'Свой запрос на питание'
      : 'План питания на неделю';

  let bodyHtml = '';

  // 1. РЕЖИМ ОПРОСА
  if (mealPlanModalMode === 'survey') {
    const activeRegime = MEAL_REGIME_TEMPLATES.find(r => r.id === mealPlanSurveyDraft.regimeId);

    bodyHtml = `
      <div class="space-y-4 pb-8">
        <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div class="text-xs font-bold text-white">1. Где обычно покупаешь продукты?</div>
          ${renderSurveyChips('store', ['Пятёрочка', 'Магнит', 'ВкусВилл', 'Лента', 'Перекрёсток', 'Любой'])}
          <input id="mp-custom-store" type="text" placeholder="Или напиши свой магазин..."
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500" />
        </div>

        <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div class="text-xs font-bold text-white">2. На сколько человек готовим и покупаем?</div>
          ${renderSurveyChips('people', ['Только для себя', 'На двоих', 'Семья (3–4 чел)'])}
          <input id="mp-custom-people" type="text" placeholder="Или укажи свой вариант (например: на двоих с девушкой)..."
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500" />
        </div>

        <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div class="text-xs font-bold text-white">3. Бюджет на неделю (на всех)</div>
          ${renderSurveyChips('budget', ['до 3500 ₽', '4000–6000 ₽', '6000–9000 ₽', 'Без ограничений'])}
          <input id="mp-custom-budget" type="text" placeholder="Или укажи точную сумму, например 7000 ₽..."
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500" />
        </div>

        <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div class="text-xs font-bold text-white">4. Режим и шаблоны приёмов пищи</div>
          <div class="grid grid-cols-2 gap-1.5">
            ${MEAL_REGIME_TEMPLATES.map(r => {
              const active = mealPlanSurveyDraft.regimeId === r.id;
              return `
                <button type="button" onclick="selectMealRegimeTemplate('${r.id}')"
                  class="p-2.5 rounded-xl text-left border transition ${
                    active
                      ? 'bg-emerald-500 text-zinc-950 border-emerald-500 font-bold'
                      : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                  }">
                  <div class="text-xs font-bold">${r.label}</div>
                  <div class="text-[10px] opacity-80 mt-0.5 truncate">${r.slots.join(' · ')}</div>
                </button>
              `;
            }).join('')}
          </div>
          ${activeRegime ? `
            <div class="text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">
              Карточки в дне: <strong>${activeRegime.slots.join(' → ')}</strong>
            </div>
          ` : ''}
          <input id="mp-custom-meals" type="text" placeholder="Или свой шаблон (например: Интервальное 18/6: 14:00 и 19:30)..."
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500" />
        </div>

        <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div class="text-xs font-bold text-white">5. Формат готовки</div>
          ${renderSurveyChips('cooking', ['Просто и быстро (до 20 мин)', 'Готовлю на 2-3 дня вперёд', 'Разнообразно каждый день'])}
          <input id="mp-custom-cooking" type="text" placeholder="Или свой вариант (например: без духовки, только сковорода)..."
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500" />
        </div>

        <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-4 space-y-2">
          <div class="text-xs font-bold text-white">6. Пожелания, аллергии, любимые продукты</div>
          <textarea id="mp-survey-notes" rows="3" placeholder="Например: без рыбы, люблю творог и курицу, завтрак без готовки..."
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white outline-none focus:border-emerald-500">${mealPlanSurveyDraft.notes || ''}</textarea>
        </div>

        <button id="mp-generate-btn" onclick="generateWeeklyMealPlan('survey')"
          class="w-full py-3.5 rounded-2xl bg-emerald-500 text-zinc-950 font-black text-sm active:scale-95 transition">
          ✨ Сформировать план питания
        </button>
        <div id="mp-status" class="text-xs text-center text-rose-400"></div>
      </div>
    `;
  }

  // 2. РЕЖИМ СВОЕГО ЗАПРОСА
  if (mealPlanModalMode === 'custom') {
    const targets = typeof calculateDailyMacroTargets === 'function'
      ? calculateDailyMacroTargets()
      : { calories: 2400, protein: 150, fat: 75, carbs: 260 };
    const goalText = typeof getGoalNamesText === 'function' ? getGoalNamesText() : 'Похудение';
    const activePlan = typeof getActivePlan === 'function' ? getActivePlan() : null;

    const templates = [
      'Пятёрочка, бюджет 6000 ₽ на двоих, 5 приёмов пищи (Завтрак, Перекус, Обед, Полдник, Ужин). Готовим на 2-3 дня вперёд.',
      'Интервальное голодание 16/8: 2 плотных приёма пищи (в 12:00 и 19:00) + 1 перекус, до 5000 ₽/нед.',
      'Максимально простой рацион для одного, 4 приёма пищи, без рыбы и грибов.'
    ];

    bodyHtml = `
      <div class="space-y-4 pb-8">
        <div class="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-3.5 space-y-1">
          <div class="text-[11px] font-bold text-emerald-400">✓ ИИ уже знает твою базу:</div>
          <div class="text-[11px] text-zinc-300 leading-relaxed">
            Цель: <strong>${goalText}</strong> · Норма: <strong>${targets.calories} ккал</strong> (Б ${targets.protein} / Ж ${targets.fat} / У ${targets.carbs}) · План: <strong>${activePlan?.title || 'Базовый'}</strong>
          </div>
        </div>

        <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div class="text-xs font-bold text-white">Опиши свои пожелания</div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" onclick="fillMealCustomPrompt('${templates[0]}')" class="text-[10px] px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:border-emerald-500">
              👫 На двоих (5 приёмов)
            </button>
            <button type="button" onclick="fillMealCustomPrompt('${templates[1]}')" class="text-[10px] px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:border-emerald-500">
              ⏱️ Интервальное 16/8
            </button>
            <button type="button" onclick="fillMealCustomPrompt('${templates[2]}')" class="text-[10px] px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:border-emerald-500">
              ⚡ Просто и бюджетно
            </button>
          </div>
          <textarea id="mp-custom-prompt" rows="5"
            placeholder="Укажи магазин, бюджет, на сколько человек готовишь и режим питания..."
            class="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white outline-none focus:border-emerald-500"></textarea>
        </div>

        <button id="mp-generate-btn" onclick="generateWeeklyMealPlan('custom')"
          class="w-full py-3.5 rounded-2xl bg-emerald-500 text-zinc-950 font-black text-sm active:scale-95 transition">
          ✨ Сформировать план по запросу
        </button>
        <div id="mp-status" class="text-xs text-center text-rose-400"></div>
      </div>
    `;
  }

  // 3. ПРОСМОТР ГОТОВОГО ПЛАНА С КОНСТРУКТОРОМ КАРТОЧЕК
  if (mealPlanModalMode === 'view' && state.mealPlan) {
    const mp = state.mealPlan;
    const days = mp.days || [];
    const activeDay = days[mealPlanSelectedDayIdx] || days[0];
    const activeDayInfo = getMealPlanDayInfo(mp, mealPlanSelectedDayIdx);

    bodyHtml = `
      <div class="space-y-3.5 pb-10">
        <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-3.5 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="text-zinc-400">Магазин: <strong class="text-white">${mp.store || 'Любой'}</strong></span>
            ${mp.people ? `<span class="text-zinc-400">Порции: <strong class="text-white">${mp.people}</strong></span>` : ''}
            <span class="text-emerald-400 font-bold">${mp.estimatedBudget || ''}</span>
          </div>
          ${mp.summary ? `<div class="text-[11px] text-zinc-300 leading-relaxed">${mp.summary}</div>` : ''}
          <div class="text-[10px] text-zinc-500">ℹ️ Цены ориентировочные, зависят от региона и акций в магазине</div>
        </div>

        <div class="grid grid-cols-2 rounded-xl bg-[#13161c] border border-zinc-800 p-1 text-xs font-bold">
          <button onclick="setMealPlanViewTab('menu')" class="py-2 rounded-lg transition ${mealPlanViewTab === 'menu' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'}">
            🍽️ Меню (${days.length} дн.)
          </button>
          <button onclick="setMealPlanViewTab('shop')" class="py-2 rounded-lg transition ${mealPlanViewTab === 'shop' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'}">
            🛒 Покупки (${(mp.shoppingList || []).length})
          </button>
        </div>

        ${shopSyncStatusText ? `
          <div class="text-[11px] text-center font-semibold ${shopSyncStatusText.startsWith('✓') ? 'text-emerald-400' : 'text-sky-400'}">
            ${shopSyncStatusText}
          </div>
        ` : ''}

        ${mealPlanViewTab === 'menu' ? `
          <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            ${days.map((d, idx) => {
              const info = getMealPlanDayInfo(mp, idx);
              const active = idx === mealPlanSelectedDayIdx;
              return `
                <button onclick="selectMealPlanDay(${idx})"
                  class="flex-1 min-w-[48px] py-2 px-1 rounded-xl text-center border transition ${
                    active
                      ? 'bg-emerald-500 text-zinc-950 border-emerald-500 font-black'
                      : info.isToday
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/50 font-bold'
                        : 'bg-[#13161c] text-zinc-300 border-zinc-800 font-semibold'
                  }">
                  <div class="text-[11px]">${info.dayShort}</div>
                  <div class="text-[9px] opacity-85 mt-0.5">${info.shortDate}</div>
                  <div class="text-[9px] mt-0.5">${d.isWorkoutDay ? '🏋️' : '•'}</div>
                </button>
              `;
            }).join('')}
          </div>

          ${activeDay ? `
            <div class="space-y-2.5">
              <div class="flex items-center justify-between px-1 text-xs">
                <span class="font-bold text-white">
                  ${activeDayInfo.dayShort}, ${activeDayInfo.shortDate} ${activeDayInfo.isToday ? '(Сегодня)' : ''} ${activeDay.isWorkoutDay ? '· 🏋️' : ''}
                </span>
                <span class="text-emerald-400 font-bold">~${activeDay.totalKcal || mp.avgCalories} ккал</span>
              </div>

              ${(activeDay.meals || []).map((m, mIdx) => {
                const isEmpty = Boolean(m.isEmpty || !m.name);
                if (isEmpty) {
                  return `
                    <div class="bg-[#13161c] border border-dashed border-zinc-700 rounded-2xl p-3.5 space-y-2.5">
                      <div class="flex items-center justify-between">
                        <span class="text-[10px] uppercase tracking-wider font-bold text-emerald-400">${m.time || 'Приём пищи'}</span>
                        <button onclick="deleteMealCardFromDay(${mealPlanSelectedDayIdx}, ${mIdx})" title="Удалить карточку"
                          class="text-zinc-500 hover:text-rose-400 text-xs px-1.5">✕</button>
                      </div>
                      <div class="text-xs text-zinc-400">Пустой слот приёма пищи</div>
                      <button onclick="openMealSwapModal(${mealPlanSelectedDayIdx}, ${mIdx}, true)"
                        class="w-full py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-bold">
                        ✨ Подобрать, что съесть (ИИ)
                      </button>
                    </div>
                  `;
                }

                const logged = isPlanMealLogged(activeDayInfo.iso, mealPlanSelectedDayIdx, mIdx);
                return `
                  <div class="bg-[#13161c] border ${logged ? 'border-emerald-500/40' : 'border-zinc-800'} rounded-2xl p-3 space-y-2 transition">
                    <div class="space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-[10px] uppercase tracking-wider font-bold text-emerald-400">${m.time || 'Приём пищи'}</span>
                        <div class="flex items-center gap-2">
                          <span class="text-[11px] font-bold text-white">${m.kcal || 0} ккал</span>
                          <button onclick="deleteMealCardFromDay(${mealPlanSelectedDayIdx}, ${mIdx})" title="Удалить приём пищи"
                            class="text-zinc-500 hover:text-rose-400 text-xs px-1">✕</button>
                        </div>
                      </div>
                      <div class="text-xs font-bold text-white">${m.name}</div>
                      ${m.grams ? `<div class="text-[11px] text-zinc-400">${m.grams}</div>` : ''}
                      <div class="text-[10px] text-zinc-500 pt-0.5">
                        Б: ${m.p || 0}г · Ж: ${m.f || 0}г · У: ${m.c || 0}г
                      </div>
                    </div>

                    <div class="flex items-center gap-2 pt-2 border-t border-zinc-800/80">
                      <button onclick="toggleLogPlanMeal(${mealPlanSelectedDayIdx}, ${mIdx})"
                        class="flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-bold transition ${
                          logged
                            ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-400'
                            : 'bg-emerald-500 text-zinc-950'
                        }">
                        ${logged ? '✓ Съедено (в дневнике)' : '+ Съел'}
                      </button>
                      <button onclick="openMealSwapModal(${mealPlanSelectedDayIdx}, ${mIdx}, false)"
                        class="py-1.5 px-3 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-300 text-[11px] font-semibold">
                        ↻ Заменить
                      </button>
                    </div>
                  </div>
                `;
              }).join('')}

              <!-- Добавление новой карточки приёма пищи -->
              ${showAddMealSlotBox ? `
                <div class="bg-[#13161c] border border-emerald-500/40 rounded-2xl p-3.5 space-y-2.5">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-white">Добавить приём пищи в этот день</span>
                    <button onclick="toggleAddMealSlotBox()" class="text-xs text-zinc-400">✕</button>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    ${['Перекус', 'Второй завтрак', 'Полдник', 'Поздний ужин'].map(slot => `
                      <button type="button" onclick="addEmptyMealCardToDay(${mealPlanSelectedDayIdx}, '${slot}')"
                        class="px-2.5 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-emerald-500 text-xs text-zinc-200 font-semibold">
                        + ${slot}
                      </button>
                    `).join('')}
                  </div>
                  <div class="flex gap-2">
                    <input id="mp-new-slot-name" type="text" placeholder="Или своё название (например: Перекус 2)..."
                      class="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500" />
                    <button type="button" onclick="addEmptyMealCardToDay(${mealPlanSelectedDayIdx}, document.getElementById('mp-new-slot-name').value)"
                      class="px-3.5 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold">
                      Добавить
                    </button>
                  </div>
                </div>
              ` : `
                <button onclick="toggleAddMealSlotBox()"
                  class="w-full py-2.5 rounded-2xl bg-[#13161c] border border-dashed border-zinc-700 text-zinc-300 hover:border-emerald-500 text-xs font-bold transition">
                  + Добавить приём пищи (перекус / слот)
                </button>
              `}
            </div>
          ` : ''}
        ` : `
          <div class="bg-[#13161c] border border-zinc-800 rounded-2xl overflow-hidden">
            <table class="w-full text-xs text-left border-collapse">
              <thead class="bg-zinc-950 text-zinc-400 text-[10px] uppercase">
                <tr>
                  <th class="px-3 py-2.5">Продукт</th>
                  <th class="px-2 py-2.5 text-right">Кол-во</th>
                  <th class="px-3 py-2.5 text-right">Цена</th>
                </tr>
              </thead>
              <tbody>
                ${(mp.shoppingList || []).map((item, idx) => `
                  <tr onclick="toggleMealShopItem(${idx})" class="border-t border-zinc-800/80 cursor-pointer ${item.checked ? 'opacity-45 line-through' : ''}">
                    <td class="px-3 py-2.5 font-medium text-zinc-200">
                      <span class="mr-1.5">${item.checked ? '✅' : '⬜'}</span>${item.item}
                    </td>
                    <td class="px-2 py-2.5 text-right text-zinc-400 whitespace-nowrap">${item.qty || ''}</td>
                    <td class="px-3 py-2.5 text-right text-emerald-400 font-bold whitespace-nowrap">${item.price || ''}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <button onclick="syncShoppingListWithMenu()" ${isSyncingShoppingList ? 'disabled' : ''}
            class="w-full py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-emerald-400 text-xs font-bold disabled:opacity-50">
            ${isSyncingShoppingList ? '⏳ Синхронизация...' : '↻ Синхронизировать покупки с меню'}
          </button>
          <div class="text-[10px] text-zinc-500 text-center px-2">
            Цены рассчитаны ориентировочно — фактический чек зависит от региона, бренда и скидок
          </div>
        `}

        <div class="grid grid-cols-3 gap-2 pt-2">
          <button onclick="openMealPlanModal('survey')" class="py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs font-bold">
            ✎ Опрос
          </button>
          <button onclick="openMealPlanModal('custom')" class="py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs font-bold">
            ✍️ Запрос
          </button>
          <button onclick="resetMealPlan()" class="py-2.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-400 text-xs font-bold">
            🗑 Сброс
          </button>
        </div>
      </div>
    `;
  }

  // Окно замены или подбора блюда в пустую карточку
  let swapOverlayHtml = '';
  if (mealSwapTarget && state.mealPlan) {
    const oldMeal = state.mealPlan.days?.[mealSwapTarget.dayIdx]?.meals?.[mealSwapTarget.mealIdx];
    if (oldMeal) {
      const titleText = mealSwapTarget.isEmptyFill ? `Подобрать: ${oldMeal.time}` : 'Замена блюда';
      const subText = mealSwapTarget.isEmptyFill ? 'ИИ подберёт блюдо под остаток твоих КБЖУ за день' : oldMeal.name;
      swapOverlayHtml = `
        <div class="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end justify-center p-4">
          <div class="w-full max-w-md bg-[#13161c] border border-zinc-800 rounded-3xl p-4 space-y-3 animate-sheet">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="text-[10px] uppercase font-bold text-emerald-400">${titleText}</div>
                <div class="text-sm font-bold text-white truncate">${subText}</div>
              </div>
              <button onclick="closeMealSwapModal()" class="w-8 h-8 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 text-xs shrink-0">✕</button>
            </div>
            <textarea id="mp-swap-wish" rows="3"
              placeholder="Напиши пожелание, чего хочется (необязательно). Если оставить пустым — ИИ подберёт сам."
              class="w-full bg-zinc-950 border border-zinc-800 rounded-2xl p-3 text-xs text-white placeholder-zinc-500 outline-none focus:border-emerald-500 resize-none"></textarea>
            <div id="mp-swap-status" class="text-[11px] text-center text-rose-400"></div>
            <button id="mp-swap-confirm-btn" onclick="confirmMealSwap()"
              class="w-full py-3 rounded-2xl bg-emerald-500 text-zinc-950 text-xs font-black">
              ✨ ${mealSwapTarget.isEmptyFill ? 'Подобрать блюдо' : 'Заменить блюдо'}
            </button>
          </div>
        </div>
      `;
    }
  }

  modal.innerHTML = `
    <div class="max-w-md mx-auto min-h-screen flex flex-col">
      <div class="sticky top-0 z-10 bg-[#090a0d]/95 backdrop-blur border-b border-zinc-800/80 px-4 py-3 flex items-center justify-between gap-2">
        <button onclick="closeMealPlanModal()" class="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-bold text-white">
          ← Назад
        </button>
        <div class="text-xs font-black uppercase tracking-wider text-white truncate">${headerTitle}</div>
        <div class="w-14"></div>
      </div>
      <div class="p-4 flex-1">
        ${bodyHtml}
      </div>
    </div>
    ${swapOverlayHtml}
  `;
}

async function generateWeeklyMealPlan(mode) {
  const btn = document.getElementById('mp-generate-btn');
  const statusEl = document.getElementById('mp-status');

  let userRequirements = '';
  let chosenStore = mealPlanSurveyDraft.store;
  let chosenBudget = mealPlanSurveyDraft.budget;
  let chosenPeople = mealPlanSurveyDraft.people;

  if (mode === 'survey') {
    const customStore = document.getElementById('mp-custom-store')?.value?.trim();
    const customPeople = document.getElementById('mp-custom-people')?.value?.trim();
    const customBudget = document.getElementById('mp-custom-budget')?.value?.trim();
    const customMeals = document.getElementById('mp-custom-meals')?.value?.trim();
    const customCooking = document.getElementById('mp-custom-cooking')?.value?.trim();
    const notes = document.getElementById('mp-survey-notes')?.value?.trim() || '';

    if (customStore) chosenStore = customStore;
    if (customPeople) chosenPeople = customPeople;
    if (customBudget) chosenBudget = customBudget;
    const chosenMeals = customMeals || mealPlanSurveyDraft.mealsPerDay;
    const chosenCooking = customCooking || mealPlanSurveyDraft.cooking;
    mealPlanSurveyDraft.notes = notes;

    userRequirements = `Магазин: ${chosenStore}. Готовим и покупаем на: ${chosenPeople}. Бюджет на неделю: ${chosenBudget}. Режим и приёмы пищи: ${chosenMeals}. Формат готовки: ${chosenCooking}. Доп. пожелания: ${notes || 'нет'}.`;
  } else {
    const customPrompt = document.getElementById('mp-custom-prompt')?.value?.trim();
    if (!customPrompt) {
      if (statusEl) statusEl.textContent = 'Напиши пожелания или выбери один из шаблонов выше';
      return;
    }
    chosenStore = 'По запросу';
    chosenBudget = '';
    chosenPeople = '';
    userRequirements = customPrompt;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ ИИ составляет рацион и считает корзину...';
  }
  if (statusEl) statusEl.textContent = '';

  try {
    const targets = typeof calculateDailyMacroTargets === 'function'
      ? calculateDailyMacroTargets()
      : { calories: 2400, protein: 150, fat: 75, carbs: 260, waterMl: 2500 };

    const activePlan = typeof getActivePlan === 'function' ? getActivePlan() : null;
    const workoutDays = (activePlan?.weeks?.[0]?.days || []).map(d => d.dayName).join(', ') || 'Пн, Ср, Пт';
    const goalText = typeof getGoalNamesText === 'function' ? getGoalNamesText() : 'Похудение';

    const parsed = await callAI([
      {
        role: 'system',
        content: `Ты опытный спортивный нутрициолог. Составь практичный план питания на 7 дней (если пользователь явно не попросил меньше дней) и список покупок с примерными ценами в рублях (актуальные цены РФ).
Строго соблюдай указанный пользователем режим и список приёмов пищи в каждом дне!
Если указано несколько человек — список покупок и бюджет рассчитывай НА ВСЕХ, а в меню указывай порцию и КБЖУ для самого пользователя.
Отвечай ТОЛЬКО валидным JSON без markdown:
{
  "store": "Название магазина",
  "people": "На 1 чел / На двоих",
  "estimatedBudget": "≈ 4 500 ₽",
  "avgCalories": 2400,
  "summary": "Короткое резюме плана (1-2 предложения)",
  "shoppingList": [
    {"item": "Куриное филе", "qty": "1.5 кг", "price": "600 ₽"}
  ],
  "days": [
    {
      "day": "День 1",
      "isWorkoutDay": true,
      "totalKcal": 2450,
      "meals": [
        {"time": "Завтрак", "name": "Овсянка на молоке с бананом и 2 яйцами", "grams": "овсянка 60г, молоко 200мл, банан 1шт", "kcal": 580, "p": 26, "f": 18, "c": 78}
      ]
    }
  ]
}`
      },
      {
        role: 'user',
        content: `Профиль: цель "${goalText}", вес ${state.profile?.weight || 80} кг (цель ${state.profile?.targetWeight || 75} кг), сон ${state.profile?.sleep || '7-8ч'}. Программа тренировок: "${activePlan?.title || 'Базовая'}", дни тренировок: ${workoutDays}. Целевые КБЖУ в день: ${targets.calories} ккал (Б ${targets.protein}г, Ж ${targets.fat}г, У ${targets.carbs}г). Пожелания пользователя: ${userRequirements}`
      }
    ], 0.4, null, { maxTokens: 4000 });

    state.mealPlan = {
      createdAt: new Date().toLocaleDateString('ru-RU'),
      startDate: mpGetTodayIso(),
      store: String(parsed.store || chosenStore),
      people: String(parsed.people || chosenPeople),
      estimatedBudget: String(parsed.estimatedBudget || chosenBudget),
      avgCalories: Number(parsed.avgCalories) || targets.calories,
      summary: String(parsed.summary || ''),
      shoppingList: (Array.isArray(parsed.shoppingList) ? parsed.shoppingList : []).map(i => ({
        item: String(i.item || ''),
        qty: String(i.qty || ''),
        price: String(i.price || ''),
        checked: false
      })),
      days: Array.isArray(parsed.days) ? parsed.days : []
    };

    saveState();
    mealPlanSelectedDayIdx = 0;
    mealPlanViewTab = 'menu';
    mealPlanModalMode = 'view';
    renderMealPlanModal();
    renderMealPlanCard();
    haptic('success');
  } catch (err) {
    if (statusEl) statusEl.textContent = `Ошибка: ${err.message}`;
    if (btn) {
      btn.disabled = false;
      btn.textContent = '✨ Попробовать снова';
    }
  }
}

if (typeof renderNutritionTab === 'function') {
  const _origRenderNutritionTabMP = renderNutritionTab;
  renderNutritionTab = function () {
    _origRenderNutritionTabMP();
    renderMealPlanCard();
  };
}
