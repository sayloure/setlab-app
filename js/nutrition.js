// Модуль питания SETLAB: расчёт нормы КБЖУ, сканер блюд по фото/тексту и дневник приёмов пищи

let selectedNutritionDate = getTodayIsoDate();
let pendingFoodDraft = null;
let selectedMealType = 'lunch';

const MEAL_TYPE_LABELS = {
  breakfast: '🌅 Завтрак',
  lunch: '🍲 Обед',
  dinner: '🥗 Ужин',
  snack: '🍏 Перекус'
};

// Расчёт суточной нормы КБЖУ по формуле Миффлина — Сан-Жеора + актуальный вес + цель
function calculateDailyMacroTargets() {
  if (state.customMacros && state.customMacros.calories > 0) {
    return {
      calories: Number(state.customMacros.calories),
      protein: Number(state.customMacros.protein),
      fat: Number(state.customMacros.fat),
      carbs: Number(state.customMacros.carbs),
      waterMl: Math.round((Number(state.profile.weight) || 80) * 32),
      isCustom: true
    };
  }

  const p = state.profile;
  const weight = Number(p.weight) || 80;
  const height = Number(p.height) || 180;
  const age = Number(p.age) || 26;
  const isMale = p.gender !== 'female';

  // Базовый обмен (BMR)
  const bmr = isMale
    ? (10 * weight + 6.25 * height - 5 * age + 5)
    : (10 * weight + 6.25 * height - 5 * age - 161);

  // Коэффициент бытовой активности + тренировок
  const activityMultMap = {
    '3k': 1.32,
    '6k': 1.45,
    '10k': 1.58,
    '15k': 1.72
  };
  const mult = activityMultMap[p.activity] || 1.45;
  const tdee = bmr * mult;

  const mainGoal = p.goals?.[0] || 'build_muscle';
  let targetCalories = tdee;
  let proteinPerKg = 1.8;
  let fatPerKg = 0.95;

  if (mainGoal === 'lose_fat') {
    targetCalories = Math.max(tdee * 0.82, bmr * 1.1); // Мягкий дефицит ~18%
    proteinPerKg = 1.95; // Повышенный белок для защиты мышц на сушке
    fatPerKg = 0.85;
  } else if (mainGoal === 'build_muscle' || mainGoal === 'get_stronger') {
    targetCalories = tdee * 1.12; // Умеренный профицит +12%
    proteinPerKg = 1.8;
    fatPerKg = 1.0;
  }

  const calories = Math.round(targetCalories);
  const protein = Math.round(weight * proteinPerKg);
  const fat = Math.round(weight * fatPerKg);
  const carbs = Math.max(Math.round((calories - protein * 4 - fat * 9) / 4), 50);
  const waterMl = Math.round(weight * 32);

  return {
    calories,
    protein,
    fat,
    carbs,
    waterMl,
    isCustom: false
  };
}

// Сжатие фото с камеры/галереи до 800px JPEG перед отправкой в Vision API
function compressImageFileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 800;
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w > h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('Не удалось прочитать изображение'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Ошибка загрузки файла'));
    reader.readAsDataURL(file);
  });
}

function getDayNutritionEntries(dateIso) {
  if (!Array.isArray(state.nutritionLog[dateIso])) {
    state.nutritionLog[dateIso] = [];
  }
  return state.nutritionLog[dateIso];
}

function getTodayWorkoutBurnedKcal(dateIso) {
  const ruDate = formatShortRuDate(dateIso);
  let burned = 0;
  (state.workoutHistory || []).forEach(h => {
    if (h.date && h.date.startsWith(ruDate)) {
      burned += Number(h.calories) || 0;
    }
  });
  return burned;
}

function shiftNutritionDate(deltaDays) {
  const parts = selectedNutritionDate.split('-').map(Number);
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays);
  selectedNutritionDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  renderNutritionTab();
  haptic('light');
}

function addWaterMl(ml) {
  const cur = Number(state.waterLog[selectedNutritionDate]) || 0;
  state.waterLog[selectedNutritionDate] = Math.max(cur + ml, 0);
  saveState();
  renderNutritionTab();
  haptic('light');
}

function renderNutritionTab() {
  const targets = calculateDailyMacroTargets();
  const entries = getDayNutritionEntries(selectedNutritionDate);
  const todayIso = getTodayIsoDate();

  const dateLabel = selectedNutritionDate === todayIso
    ? `Сегодня (${formatShortRuDate(selectedNutritionDate)})`
    : formatShortRuDate(selectedNutritionDate);
  document.getElementById('nutr-date-label').textContent = dateLabel;

  const totals = entries.reduce(
    (acc, item) => ({
      calories: acc.calories + (Number(item.calories) || 0),
      protein: acc.protein + (Number(item.protein) || 0),
      fat: acc.fat + (Number(item.fat) || 0),
      carbs: acc.carbs + (Number(item.carbs) || 0)
    }),
    { calories: 0, protein: 0, fat: 0, carbs: 0 }
  );

  const burnedKcal = getTodayWorkoutBurnedKcal(selectedNutritionDate);
  const effectiveGoalKcal = targets.calories + burnedKcal;
  const remainingKcal = effectiveGoalKcal - Math.round(totals.calories);

  const calPct = Math.min(Math.round((totals.calories / Math.max(effectiveGoalKcal, 1)) * 100), 100);
  const protPct = Math.min(Math.round((totals.protein / Math.max(targets.protein, 1)) * 100), 100);
  const fatPct = Math.min(Math.round((totals.fat / Math.max(targets.fat, 1)) * 100), 100);
  const carbPct = Math.min(Math.round((totals.carbs / Math.max(targets.carbs, 1)) * 100), 100);

  document.getElementById('nutr-summary-card').innerHTML = `
    <div class="flex items-start justify-between gap-2">
      <div>
        <div class="text-[11px] text-zinc-400">Съедено / Цель на день</div>
        <div class="flex items-baseline gap-1.5 mt-0.5">
          <span class="text-2xl font-black text-white">${Math.round(totals.calories)}</span>
          <span class="text-xs text-zinc-400">/ ${effectiveGoalKcal} ккал</span>
        </div>
        ${burnedKcal > 0 ? `<div class="text-[10px] text-amber-400 mt-0.5">🔥 +${burnedKcal} ккал за тренировку учтено</div>` : ''}
      </div>
      <div class="text-right">
        <div class="text-[10px] text-zinc-500">${remainingKcal >= 0 ? 'Осталось' : 'Перебор'}</div>
        <div class="text-sm font-black ${remainingKcal >= 0 ? 'text-emerald-400' : 'text-rose-400'}">
          ${Math.abs(remainingKcal)} ккал
        </div>
        <button onclick="openMacroTargetsModal()" class="text-[10px] text-zinc-400 underline mt-0.5">
          Настроить норму
        </button>
      </div>
    </div>

    <!-- Общая шкала калорий -->
    <div class="w-full h-2 rounded-full bg-zinc-950 overflow-hidden">
      <div class="h-full bg-emerald-500 transition-all duration-300" style="width: ${calPct}%"></div>
    </div>

    <!-- БЖУ -->
    <div class="grid grid-cols-3 gap-2 pt-1">
      <div class="bg-zinc-950 border border-zinc-800/90 rounded-xl p-2.5 space-y-1">
        <div class="flex justify-between text-[10px]">
          <span class="text-zinc-400">Белки</span>
          <span class="font-bold text-sky-400">${Math.round(totals.protein)}/${targets.protein}г</span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
          <div class="h-full bg-sky-400" style="width: ${protPct}%"></div>
        </div>
      </div>

      <div class="bg-zinc-950 border border-zinc-800/90 rounded-xl p-2.5 space-y-1">
        <div class="flex justify-between text-[10px]">
          <span class="text-zinc-400">Жиры</span>
          <span class="font-bold text-amber-400">${Math.round(totals.fat)}/${targets.fat}г</span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
          <div class="h-full bg-amber-400" style="width: ${fatPct}%"></div>
        </div>
      </div>

      <div class="bg-zinc-950 border border-zinc-800/90 rounded-xl p-2.5 space-y-1">
        <div class="flex justify-between text-[10px]">
          <span class="text-zinc-400">Углеводы</span>
          <span class="font-bold text-emerald-400">${Math.round(totals.carbs)}/${targets.carbs}г</span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
          <div class="h-full bg-emerald-400" style="width: ${carbPct}%"></div>
        </div>
      </div>
    </div>

    <!-- Водный баланс -->
    <div class="pt-1 border-t border-zinc-800/80 flex items-center justify-between gap-2">
      <div class="text-xs text-zinc-300">
        💧 Вода: <span class="font-bold text-sky-400">${((Number(state.waterLog[selectedNutritionDate]) || 0) / 1000).toFixed(2)}</span> / ${(targets.waterMl / 1000).toFixed(1)} л
      </div>
      <div class="flex items-center gap-1.5">
        <button onclick="addWaterMl(250)" class="text-[11px] px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 font-semibold">+250 мл</button>
        <button onclick="addWaterMl(500)" class="text-[11px] px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 font-semibold">+500 мл</button>
      </div>
    </div>
  `;

  // Список съеденного за выбранный день
  const listBox = document.getElementById('nutr-meals-list');
  if (entries.length === 0) {
    listBox.innerHTML = `
      <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-5 text-center space-y-1.5">
        <div class="text-xs font-bold text-zinc-300">Записей за этот день пока нет</div>
        <div class="text-[11px] text-zinc-500">Сфоткай тарелку или напиши, что съел — ИИ сам посчитает калории и БЖУ.</div>
      </div>
    `;
    return;
  }

  listBox.innerHTML = entries.map((item, idx) => `
    <div class="bg-[#13161c] border border-zinc-800/90 rounded-2xl p-3 flex items-center justify-between gap-2.5 animate-msg">
      <div class="flex items-center gap-2.5 min-w-0">
        ${item.photoThumb
          ? `<img src="${item.photoThumb}" alt="" class="w-12 h-12 rounded-xl object-cover bg-zinc-900 shrink-0 border border-zinc-700/60" />`
          : `<div class="w-12 h-12 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center text-lg shrink-0">🍽</div>`}
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] text-emerald-400 font-semibold">${MEAL_TYPE_LABELS[item.mealType] || 'Приём пищи'}</span>
            ${item.weightGrams ? `<span class="text-[10px] text-zinc-500">· ${item.weightGrams} г</span>` : ''}
          </div>
          <div class="text-xs font-bold text-white truncate">${item.dishName}</div>
          <div class="text-[10px] text-zinc-400 mt-0.5">
            ${item.calories} ккал · Б ${item.protein}г · Ж ${item.fat}г · У ${item.carbs}г
          </div>
        </div>
      </div>
      <button onclick="deleteFoodEntry(${idx})" class="shrink-0 w-7 h-7 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-500 hover:text-rose-400 text-xs flex items-center justify-center">
        ✕
      </button>
    </div>
  `).join('');
}

function deleteFoodEntry(idx) {
  const entries = getDayNutritionEntries(selectedNutritionDate);
  entries.splice(idx, 1);
  saveState();
  renderNutritionTab();
  haptic('light');
}

// ================= МОДАЛКА ДОБАВЛЕНИЯ ЕДЫ (ПО ФОТО ИЛИ ТЕКСТУ) =================
function openFoodScannerModal(autoPickFile = false) {
  pendingFoodDraft = null;
  selectedMealType = guessCurrentMealType();

  document.getElementById('food-photo-input').value = '';
  document.getElementById('food-text-input').value = '';
  document.getElementById('food-preview-img-wrap').classList.add('hidden');
  document.getElementById('food-result-editor').classList.add('hidden');
  document.getElementById('food-scan-status').textContent = '';

  renderMealTypeChips();
  document.getElementById('food-scanner-modal').classList.remove('hidden');
  haptic('light');

  if (autoPickFile) {
    setTimeout(() => document.getElementById('food-photo-input').click(), 120);
  }
}

function closeFoodScannerModal() {
  document.getElementById('food-scanner-modal').classList.add('hidden');
}

function guessCurrentMealType() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'breakfast';
  if (h >= 12 && h < 17) return 'lunch';
  if (h >= 17 && h < 23) return 'dinner';
  return 'snack';
}

function renderMealTypeChips() {
  const box = document.getElementById('food-meal-type-chips');
  if (!box) return;
  box.innerHTML = Object.entries(MEAL_TYPE_LABELS).map(([key, label]) => {
    const active = key === selectedMealType;
    return `
      <button type="button" onclick="selectedMealType='${key}'; renderMealTypeChips()"
        class="py-2 px-2 rounded-xl border text-[11px] font-bold transition ${active ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
        ${label}
      </button>
    `;
  }).join('');
}

async function handleFoodPhotoSelected(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const statusEl = document.getElementById('food-scan-status');
  statusEl.className = 'text-[11px] text-center text-emerald-400 min-h-[16px]';
  statusEl.textContent = 'Сжимаю фото и отправляю на анализ ИИ...';

  try {
    const base64Url = await compressImageFileToBase64(file);
    const previewWrap = document.getElementById('food-preview-img-wrap');
    const previewImg = document.getElementById('food-preview-img');
    previewImg.src = base64Url;
    previewWrap.classList.remove('hidden');

    const hint = document.getElementById('food-text-input').value.trim();
    const res = await analyzeFoodImageAI(base64Url, hint);

    populateFoodResultEditor({
      dishName: String(res.dishName || 'Блюдо с фото'),
      weightGrams: Number(res.weightGrams) || 250,
      calories: Math.round(Number(res.calories) || 350),
      protein: Math.round(Number(res.protein) || 20),
      fat: Math.round(Number(res.fat) || 12),
      carbs: Math.round(Number(res.carbs) || 35),
      tip: String(res.tip || ''),
      photoThumb: base64Url
    });

    statusEl.textContent = 'Готово! Проверь вес и КБЖУ перед сохранением.';
    haptic('success');
  } catch (err) {
    statusEl.className = 'text-[11px] text-center text-rose-400 min-h-[16px]';
    statusEl.textContent = `Ошибка распознавания фото: ${err.message}. Можно описать блюдо текстом ниже.`;
  }
}

async function analyzeFoodByText() {
  const textVal = document.getElementById('food-text-input').value.trim();
  if (!textVal) return;

  const btn = document.getElementById('food-text-analyze-btn');
  const statusEl = document.getElementById('food-scan-status');
  btn.disabled = true;
  statusEl.className = 'text-[11px] text-center text-emerald-400 min-h-[16px]';
  statusEl.textContent = 'ИИ рассчитывает калории и БЖУ...';

  try {
    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты спортивный нутрициолог. Рассчитай калорийность и БЖУ описанного приёма пищи. Отвечай ТОЛЬКО валидным JSON без markdown: {"dishName":"Название блюда на русском","weightGrams":300,"calories":450,"protein":30,"fat":15,"carbs":45,"tip":"короткий совет"}'
      },
      { role: 'user', content: `Посчитай КБЖУ для: "${textVal}"` }
    ], 0.3);

    populateFoodResultEditor({
      dishName: String(parsed.dishName || textVal),
      weightGrams: Number(parsed.weightGrams) || 250,
      calories: Math.round(Number(parsed.calories) || 300),
      protein: Math.round(Number(parsed.protein) || 20),
      fat: Math.round(Number(parsed.fat) || 10),
      carbs: Math.round(Number(parsed.carbs) || 30),
      tip: String(parsed.tip || ''),
      photoThumb: pendingFoodDraft?.photoThumb || ''
    });

    statusEl.textContent = 'Расчёт готов!';
    haptic('success');
  } catch (err) {
    statusEl.className = 'text-[11px] text-center text-rose-400 min-h-[16px]';
    statusEl.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
}

function populateFoodResultEditor(data) {
  pendingFoodDraft = data;
  document.getElementById('food-res-name').value = data.dishName;
  document.getElementById('food-res-weight').value = data.weightGrams;
  document.getElementById('food-res-cal').value = data.calories;
  document.getElementById('food-res-prot').value = data.protein;
  document.getElementById('food-res-fat').value = data.fat;
  document.getElementById('food-res-carb').value = data.carbs;

  const tipEl = document.getElementById('food-res-tip');
  if (data.tip) {
    tipEl.textContent = `💡 ${data.tip}`;
    tipEl.classList.remove('hidden');
  } else {
    tipEl.classList.add('hidden');
  }

  document.getElementById('food-result-editor').classList.remove('hidden');
}

// Пропорциональный пересчёт КБЖУ при изменении граммовки порции
function recalculateFoodByWeightChange() {
  if (!pendingFoodDraft || !pendingFoodDraft.weightGrams) return;
  const newGrams = Number(document.getElementById('food-res-weight').value);
  if (!newGrams || newGrams <= 0) return;

  const ratio = newGrams / pendingFoodDraft.weightGrams;
  document.getElementById('food-res-cal').value = Math.round(pendingFoodDraft.calories * ratio);
  document.getElementById('food-res-prot').value = Math.round(pendingFoodDraft.protein * ratio);
  document.getElementById('food-res-fat').value = Math.round(pendingFoodDraft.fat * ratio);
  document.getElementById('food-res-carb').value = Math.round(pendingFoodDraft.carbs * ratio);
}

function saveFoodEntryToDiary() {
  const dishName = document.getElementById('food-res-name').value.trim() || 'Приём пищи';
  const weightGrams = Number(document.getElementById('food-res-weight').value) || 0;
  const calories = Math.round(Number(document.getElementById('food-res-cal').value) || 0);
  const protein = Math.round(Number(document.getElementById('food-res-prot').value) || 0);
  const fat = Math.round(Number(document.getElementById('food-res-fat').value) || 0);
  const carbs = Math.round(Number(document.getElementById('food-res-carb').value) || 0);

  const entries = getDayNutritionEntries(selectedNutritionDate);
  entries.unshift({
    id: `food_${Date.now()}`,
    mealType: selectedMealType,
    dishName,
    weightGrams,
    calories,
    protein,
    fat,
    carbs,
    photoThumb: pendingFoodDraft?.photoThumb || ''
  });

  saveState();
  closeFoodScannerModal();
  renderNutritionTab();
  haptic('success');
}

// ================= МОДАЛКА РУЧНОЙ НАСТРОЙКИ НОРМЫ КБЖУ =================
function openMacroTargetsModal() {
  const cur = calculateDailyMacroTargets();
  document.getElementById('target-cal-in').value = cur.calories;
  document.getElementById('target-prot-in').value = cur.protein;
  document.getElementById('target-fat-in').value = cur.fat;
  document.getElementById('target-carb-in').value = cur.carbs;
  document.getElementById('macro-targets-modal').classList.remove('hidden');
  haptic('light');
}

function closeMacroTargetsModal() {
  document.getElementById('macro-targets-modal').classList.add('hidden');
}

function saveCustomMacroTargets() {
  state.customMacros = {
    calories: Math.max(Number(document.getElementById('target-cal-in').value) || 2000, 1000),
    protein: Math.max(Number(document.getElementById('target-prot-in').value) || 150, 30),
    fat: Math.max(Number(document.getElementById('target-fat-in').value) || 65, 20),
    carbs: Math.max(Number(document.getElementById('target-carb-in').value) || 200, 20)
  };
  saveState();
  closeMacroTargetsModal();
  renderNutritionTab();
  haptic('success');
}

function resetAutoMacroTargets() {
  state.customMacros = null;
  saveState();
  closeMacroTargetsModal();
  renderNutritionTab();
  haptic('light');
}