// Модуль питания SETLAB: расчёт КБЖУ, 4 приёма пищи, встроенная камера и подсказка для ИИ

function getNutrTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

let selectedNutritionDate = getNutrTodayIso();
let pendingFoodDraft = null;
let selectedMealType = 'lunch';
let liveCameraStream = null;
let pendingHintPhotoBase64 = null;

const MEAL_SECTIONS = [
  { id: 'breakfast', title: 'Завтрак', icon: '🌅' },
  { id: 'lunch', title: 'Обед', icon: '🍲' },
  { id: 'dinner', title: 'Ужин', icon: '🌙' },
  { id: 'snack', title: 'Перекус', icon: '☕' }
];

function calculateDailyMacroTargets() {
  if (state.customMacros && Number(state.customMacros.calories) > 0) {
    return {
      calories: Number(state.customMacros.calories),
      protein: Number(state.customMacros.protein),
      fat: Number(state.customMacros.fat),
      carbs: Number(state.customMacros.carbs),
      waterMl: Math.round((Number(state.profile.weight) || 80) * 32)
    };
  }

  const p = state.profile;
  const weight = Number(p.weight) || 80;
  const height = Number(p.height) || 180;
  const age = Number(p.age) || 26;
  const isMale = p.gender !== 'female';

  const bmr = isMale
    ? (10 * weight + 6.25 * height - 5 * age + 5)
    : (10 * weight + 6.25 * height - 5 * age - 161);

  const activityMultMap = { '3k': 1.32, '6k': 1.45, '10k': 1.58, '15k': 1.72 };
  const tdee = bmr * (activityMultMap[p.activity] || 1.45);

  const mainGoal = p.goals?.[0] || 'build_muscle';
  let targetCalories = tdee;
  let proteinPerKg = 1.8;
  let fatPerKg = 0.95;

  if (mainGoal === 'lose_fat') {
    targetCalories = Math.max(tdee * 0.82, bmr * 1.1);
    proteinPerKg = 1.95;
    fatPerKg = 0.85;
  } else if (mainGoal === 'build_muscle' || mainGoal === 'get_stronger') {
    targetCalories = tdee * 1.12;
    proteinPerKg = 1.8;
    fatPerKg = 1.0;
  }

  const calories = Math.round(targetCalories);
  const protein = Math.round(weight * proteinPerKg);
  const fat = Math.round(weight * fatPerKg);
  const carbs = Math.max(Math.round((calories - protein * 4 - fat * 9) / 4), 50);
  const waterMl = Math.round(weight * 32);

  return { calories, protein, fat, carbs, waterMl };
}

function getDayNutritionEntries(dateIso) {
  if (!state.nutritionLog || typeof state.nutritionLog !== 'object') state.nutritionLog = {};
  if (!Array.isArray(state.nutritionLog[dateIso])) state.nutritionLog[dateIso] = [];
  return state.nutritionLog[dateIso];
}

function getTodayWorkoutBurnedKcal(dateIso) {
  const ruDate = formatShortRuDate(dateIso);
  let burned = 0;
  (state.workoutHistory || []).forEach(h => {
    if (h.date && h.date.startsWith(ruDate)) burned += Number(h.calories) || 0;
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
  if (!state.waterLog || typeof state.waterLog !== 'object') state.waterLog = {};
  const cur = Number(state.waterLog[selectedNutritionDate]) || 0;
  state.waterLog[selectedNutritionDate] = Math.max(cur + ml, 0);
  saveState();
  renderNutritionTab();
  haptic('light');
}

function renderNutritionTab() {
  const targets = calculateDailyMacroTargets();
  const entries = getDayNutritionEntries(selectedNutritionDate);
  const todayIso = getNutrTodayIso();

  const dateLabelEl = document.getElementById('nutr-date-label');
  if (dateLabelEl) {
    dateLabelEl.textContent = selectedNutritionDate === todayIso
      ? `Сегодня (${formatShortRuDate(selectedNutritionDate)})`
      : formatShortRuDate(selectedNutritionDate);
  }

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
  const effectiveGoalKcal = targets.calories;
  const remainingKcal = effectiveGoalKcal - Math.round(totals.calories);
  const calPct = Math.min(Math.round((totals.calories / Math.max(effectiveGoalKcal, 1)) * 100), 100);

  const calCard = document.getElementById('nutr-calories-card');
  if (calCard) {
    calCard.innerHTML = `
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-white">Калории за день</span>
        <span class="text-xs font-bold ${remainingKcal >= 0 ? 'text-emerald-400' : 'text-rose-400'}">
          ${remainingKcal >= 0 ? `Осталось ${remainingKcal} ккал` : `Перебор ${Math.abs(remainingKcal)} ккал`}
        </span>
      </div>

      <div class="w-full h-2 rounded-full bg-zinc-950 overflow-hidden">
        <div class="h-full bg-emerald-500 transition-all duration-300" style="width: ${calPct}%"></div>
      </div>

      <div class="grid grid-cols-3 gap-2 text-center pt-1">
        <div>
          <div class="text-lg font-black text-emerald-400">${Math.round(totals.calories)}</div>
          <div class="text-[10px] text-zinc-500">Съедено</div>
        </div>
        <div onclick="openMacroTargetsModal()" class="cursor-pointer">
          <div class="text-lg font-black text-white">${effectiveGoalKcal}</div>
          <div class="text-[10px] text-zinc-500 underline">Цель ✎</div>
        </div>
        <div>
          <div class="text-lg font-black text-emerald-400">${Math.max(remainingKcal, 0)}</div>
          <div class="text-[10px] text-zinc-500">Остаток</div>
        </div>
      </div>
      ${burnedKcal > 0 ? `<div class="text-[10px] text-center text-zinc-400">🔥 Расход на тренировке: ~${burnedKcal} ккал (для справки, к норме не прибавляется)</div>` : ''}
    `;
  }

  const protPct = Math.min(Math.round((totals.protein / Math.max(targets.protein, 1)) * 100), 100);
  const carbPct = Math.min(Math.round((totals.carbs / Math.max(targets.carbs, 1)) * 100), 100);
  const fatPct = Math.min(Math.round((totals.fat / Math.max(targets.fat, 1)) * 100), 100);

  const macrosCard = document.getElementById('nutr-macros-card');
  if (macrosCard) {
    macrosCard.innerHTML = `
      <div class="text-xs font-bold text-white">Макронутриенты</div>

      <div class="space-y-2.5 text-xs">
        <div class="space-y-1">
          <div class="flex justify-between text-[11px]">
            <span class="text-zinc-300">Белки</span>
            <span class="text-zinc-400 font-semibold">${Math.round(totals.protein)} / ${targets.protein} г</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-zinc-950 overflow-hidden">
            <div class="h-full bg-sky-400 transition-all" style="width: ${protPct}%"></div>
          </div>
        </div>

        <div class="space-y-1">
          <div class="flex justify-between text-[11px]">
            <span class="text-zinc-300">Углеводы</span>
            <span class="text-zinc-400 font-semibold">${Math.round(totals.carbs)} / ${targets.carbs} г</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-zinc-950 overflow-hidden">
            <div class="h-full bg-emerald-400 transition-all" style="width: ${carbPct}%"></div>
          </div>
        </div>

        <div class="space-y-1">
          <div class="flex justify-between text-[11px]">
            <span class="text-zinc-300">Жиры</span>
            <span class="text-zinc-400 font-semibold">${Math.round(totals.fat)} / ${targets.fat} г</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-zinc-950 overflow-hidden">
            <div class="h-full bg-amber-400 transition-all" style="width: ${fatPct}%"></div>
          </div>
        </div>
      </div>

      <div class="pt-2 border-t border-zinc-800/80 flex items-center justify-between gap-2">
        <div class="text-[11px] text-zinc-300">
          💧 Вода: <span class="font-bold text-sky-400">${((Number(state.waterLog?.[selectedNutritionDate]) || 0) / 1000).toFixed(2)}</span> / ${(targets.waterMl / 1000).toFixed(1)} л
        </div>
        <div class="flex items-center gap-1.5">
          <button onclick="addWaterMl(250)" class="text-[10px] px-2 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 font-bold">+250 мл</button>
          <button onclick="addWaterMl(500)" class="text-[10px] px-2 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 font-bold">+500 мл</button>
        </div>
      </div>
    `;
  }

  const mealsBox = document.getElementById('nutr-meals-sections');
  if (mealsBox) {
    mealsBox.innerHTML = MEAL_SECTIONS.map(sec => {
      const mealItems = entries
        .map((item, globalIdx) => ({ ...item, globalIdx }))
        .filter(item => item.mealType === sec.id);

      const mealKcal = mealItems.reduce((sum, i) => sum + (Number(i.calories) || 0), 0);

      const itemsHtml = mealItems.length === 0
        ? `<div class="text-[11px] text-zinc-500 text-center py-2">Пока пусто — нажми + чтобы добавить</div>`
        : mealItems.map(item => `
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-950 border border-zinc-800/80">
              <div class="flex items-center gap-2.5 min-w-0">
                ${item.photoThumb
                  ? `<img src="${item.photoThumb}" alt="" class="w-10 h-10 rounded-lg object-cover bg-zinc-900 shrink-0" />`
                  : `<div class="w-10 h-10 rounded-lg bg-zinc-900 flex items-center justify-center text-sm shrink-0">${sec.icon}</div>`}
                <div class="min-w-0">
                  <div class="text-xs font-bold text-white truncate">${item.dishName}</div>
                  <div class="text-[10px] text-zinc-400">
                    ${item.calories} ккал · Б ${item.protein}г · У ${item.carbs}г · Ж ${item.fat}г
                  </div>
                </div>
              </div>
              <button onclick="deleteFoodEntry(${item.globalIdx})" class="shrink-0 w-7 h-7 rounded-lg bg-zinc-900 text-zinc-500 hover:text-rose-400 text-xs flex items-center justify-center">✕</button>
            </div>
          `).join('');

      return `
        <div class="bg-[#13161c] border border-zinc-800 rounded-2xl p-3.5 space-y-2.5">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="text-base">${sec.icon}</span>
              <span class="text-xs font-bold text-white">${sec.title}</span>
              ${mealKcal > 0 ? `<span class="text-[11px] text-emerald-400 font-semibold">${mealKcal} ккал</span>` : ''}
            </div>
            <button onclick="openFoodScannerModal('${sec.id}')"
              class="w-7 h-7 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-zinc-950 font-black text-base flex items-center justify-center transition">
              +
            </button>
          </div>
          <div class="space-y-1.5">${itemsHtml}</div>
        </div>
      `;
    }).join('');
  }
}

function deleteFoodEntry(globalIdx) {
  const entries = getDayNutritionEntries(selectedNutritionDate);
  entries.splice(globalIdx, 1);
  saveState();
  renderNutritionTab();
  haptic('light');
}

// ================= ПОДСКАЗКА ДЛЯ ИИ ПЕРЕД АНАЛИЗОМ ФОТО =================
function openFoodHintModal(base64Url) {
  pendingHintPhotoBase64 = base64Url;
  const existingName = document.getElementById('food-res-name')?.value.trim() || '';
  const textarea = document.getElementById('food-hint-textarea');
  if (textarea) textarea.value = existingName;
  document.getElementById('food-hint-modal').classList.remove('hidden');
  haptic('light');
}

function closeFoodHintModal() {
  pendingHintPhotoBase64 = null;
  document.getElementById('food-hint-modal').classList.add('hidden');
}

async function submitFoodHintAndAnalyze() {
  const base64Url = pendingHintPhotoBase64;
  const hintText = document.getElementById('food-hint-textarea')?.value.trim() || '';
  closeFoodHintModal();
  if (!base64Url) return;
  await processFoodBase64Photo(base64Url, hintText);
}

// ================= ВСТРОЕННАЯ КАМЕРА (getUserMedia, фикс чёрного экрана в WebView) =================
async function openLiveCamera() {
  stopLiveCamera();
  const statusEl = document.getElementById('food-scan-status');

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    document.getElementById('food-camera-input').click();
    return;
  }

  try {
    statusEl.className = 'text-[11px] text-center text-zinc-400 min-h-[14px]';
    statusEl.textContent = 'Запускаю камеру...';

    try {
      liveCameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false
      });
    } catch (e) {
      liveCameraStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
      });
    }

    const wrap = document.getElementById('live-camera-wrap');
    const videoEl = document.getElementById('live-camera-video');
    document.getElementById('food-preview-img-wrap').classList.add('hidden');

    // Сначала показываем контейнер, затем привязываем поток и явно запускаем play()
    wrap.classList.remove('hidden');
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('webkit-playsinline', '');
    videoEl.muted = true;
    videoEl.srcObject = liveCameraStream;

    await videoEl.play();
    statusEl.textContent = '';
    haptic('light');
  } catch (err) {
    stopLiveCamera();
    statusEl.textContent = '';
    document.getElementById('food-camera-input').click();
  }
}

function stopLiveCamera() {
  if (liveCameraStream) {
    liveCameraStream.getTracks().forEach(track => track.stop());
    liveCameraStream = null;
  }
  const videoEl = document.getElementById('live-camera-video');
  if (videoEl) {
    videoEl.pause();
    videoEl.srcObject = null;
  }
  const wrap = document.getElementById('live-camera-wrap');
  if (wrap) wrap.classList.add('hidden');
}

async function captureLiveCameraPhoto() {
  const videoEl = document.getElementById('live-camera-video');
  if (!videoEl || !videoEl.videoWidth) {
    const statusEl = document.getElementById('food-scan-status');
    if (statusEl) {
      statusEl.className = 'text-[11px] text-center text-amber-400 min-h-[14px]';
      statusEl.textContent = 'Камера ещё не готова — подожди секунду или выбери фото из галереи.';
    }
    return;
  }

  const maxSide = 800;
  let w = videoEl.videoWidth;
  let h = videoEl.videoHeight;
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
  canvas.getContext('2d').drawImage(videoEl, 0, 0, w, h);
  const base64Url = canvas.toDataURL('image/jpeg', 0.78);

  stopLiveCamera();
  haptic('medium');
  openFoodHintModal(base64Url);
}

// ================= МОДАЛКА ДОБАВЛЕНИЯ ЕДЫ (АВТО-ИИ, КАМЕРА, ГАЛЕРЕЯ) =================
function openFoodScannerModal(mealType = 'lunch') {
  stopLiveCamera();
  closeFoodHintModal();
  pendingFoodDraft = null;
  selectedMealType = mealType || 'lunch';

  document.getElementById('food-camera-input').value = '';
  document.getElementById('food-gallery-input').value = '';
  document.getElementById('food-res-name').value = '';
  document.getElementById('food-res-weight').value = '';
  document.getElementById('food-res-cal').value = '';
  document.getElementById('food-res-prot').value = '';
  document.getElementById('food-res-carb').value = '';
  document.getElementById('food-res-fat').value = '';
  document.getElementById('food-preview-img-wrap').classList.add('hidden');
  document.getElementById('food-res-tip').classList.add('hidden');
  document.getElementById('food-scan-status').textContent = '';

  renderMealTypeChips();
  document.getElementById('food-scanner-modal').classList.remove('hidden');
  haptic('light');
}

function closeFoodScannerModal() {
  stopLiveCamera();
  closeFoodHintModal();
  document.getElementById('food-scanner-modal').classList.add('hidden');
}

function renderMealTypeChips() {
  const box = document.getElementById('food-meal-type-chips');
  if (!box) return;
  box.innerHTML = MEAL_SECTIONS.map(sec => {
    const active = sec.id === selectedMealType;
    return `
      <button type="button" onclick="selectedMealType='${sec.id}'; renderMealTypeChips()"
        class="py-2 px-1.5 rounded-xl border text-[11px] font-bold transition ${active ? 'bg-emerald-500 text-zinc-950 border-emerald-500' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}">
        ${sec.title}
      </button>
    `;
  }).join('');
}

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

async function processFoodBase64Photo(base64Url, userHint = '') {
  const statusEl = document.getElementById('food-scan-status');
  statusEl.className = 'text-[11px] text-center text-emerald-400 min-h-[14px]';
  statusEl.textContent = 'Отправляю фото ИИ для оценки КБЖУ...';

  document.getElementById('food-preview-img').src = base64Url;
  document.getElementById('food-preview-img-wrap').classList.remove('hidden');

  try {
    const res = await analyzeFoodImageAI(base64Url, userHint);

    fillFoodEditorFields({
      dishName: String(res.dishName || userHint || 'Блюдо с фото'),
      weightGrams: Number(res.weightGrams) || 250,
      calories: Math.round(Number(res.calories) || 350),
      protein: Math.round(Number(res.protein) || 20),
      fat: Math.round(Number(res.fat) || 12),
      carbs: Math.round(Number(res.carbs) || 35),
      tip: String(res.tip || ''),
      photoThumb: base64Url
    });

    statusEl.textContent = 'Готово! Проверь цифры и нажми «Добавить в дневник».';
    haptic('success');
  } catch (err) {
    statusEl.className = 'text-[11px] text-center text-rose-400 min-h-[14px]';
    statusEl.textContent = `Ошибка фото: ${err.message}. Впиши название и нажми «Авто-ИИ».`;
  }
}

async function handleFoodPhotoSelected(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const statusEl = document.getElementById('food-scan-status');
  statusEl.className = 'text-[11px] text-center text-emerald-400 min-h-[14px]';
  statusEl.textContent = 'Сжимаю фото...';

  try {
    const base64Url = await compressImageFileToBase64(file);
    statusEl.textContent = '';
    openFoodHintModal(base64Url);
  } catch (err) {
    statusEl.className = 'text-[11px] text-center text-rose-400 min-h-[14px]';
    statusEl.textContent = err.message;
  }
}

async function analyzeFoodByText() {
  const textVal = document.getElementById('food-res-name').value.trim();
  if (!textVal) {
    const statusEl = document.getElementById('food-scan-status');
    statusEl.className = 'text-[11px] text-center text-amber-400 min-h-[14px]';
    statusEl.textContent = 'Сначала впиши название блюда в поле выше.';
    return;
  }

  const btn = document.getElementById('food-text-analyze-btn');
  const statusEl = document.getElementById('food-scan-status');
  btn.disabled = true;
  statusEl.className = 'text-[11px] text-center text-emerald-400 min-h-[14px]';
  statusEl.textContent = 'ИИ рассчитывает калории и БЖУ...';

  try {
    const parsed = await callAI([
      {
        role: 'system',
        content: 'Ты спортивный нутрициолог. Рассчитай калорийность и БЖУ описанного приёма пищи. Отвечай ТОЛЬКО валидным JSON без markdown: {"dishName":"Название блюда на русском","weightGrams":300,"calories":450,"protein":30,"fat":15,"carbs":45,"tip":"короткий совет"}'
      },
      { role: 'user', content: `Посчитай КБЖУ для: "${textVal}"` }
    ], 0.2);

    fillFoodEditorFields({
      dishName: String(parsed.dishName || textVal),
      weightGrams: Number(parsed.weightGrams) || 250,
      calories: Math.round(Number(parsed.calories) || 300),
      protein: Math.round(Number(parsed.protein) || 20),
      fat: Math.round(Number(parsed.fat) || 10),
      carbs: Math.round(Number(parsed.carbs) || 30),
      tip: String(parsed.tip || ''),
      photoThumb: pendingFoodDraft?.photoThumb || ''
    });

    statusEl.textContent = 'КБЖУ заполнены!';
    haptic('success');
  } catch (err) {
    statusEl.className = 'text-[11px] text-center text-rose-400 min-h-[14px]';
    statusEl.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
}

function fillFoodEditorFields(data) {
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
}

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

  if (!calories && !protein && !carbs && !fat) return;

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

// ================= ДНЕВНОЙ СОВЕТ НУТРИЦИОЛОГА И "ЧТО ДОЕСТЬ?" (ИИ) =================
const dailyAiFoodSuggestions = {};

function getActiveNutritionDateSafe() {
  if (typeof selectedNutritionDate === 'string' && selectedNutritionDate) return selectedNutritionDate;
  if (typeof currentNutritionDate === 'string' && currentNutritionDate) return currentNutritionDate;
  if (typeof activeNutritionDate === 'string' && activeNutritionDate) return activeNutritionDate;
  return typeof getTodayIsoDate === 'function' ? getTodayIsoDate() : new Date().toISOString().slice(0, 10);
}

function getDayNutritionBalance(dateIso) {
  const targets = typeof calculateDailyMacroTargets === 'function'
    ? calculateDailyMacroTargets()
    : { calories: 2200, protein: 150, fat: 70, carbs: 220, waterMl: 2500 };

  const entries = (state.nutritionLog || {})[dateIso] || [];
  let cal = 0, prot = 0, fat = 0, carb = 0;
  entries.forEach(item => {
    cal += Number(item.calories) || 0;
    prot += Number(item.protein) || 0;
    fat += Number(item.fat) || 0;
    carb += Number(item.carbs) || 0;
  });

  const water = Number((state.waterLog || {})[dateIso]) || 0;

  return {
    entries,
    targets,
    eaten: { cal: Math.round(cal), prot: Math.round(prot), fat: Math.round(fat), carb: Math.round(carb), water },
    rem: {
      cal: Math.round(targets.calories - cal),
      prot: Math.round(targets.protein - prot),
      fat: Math.round(targets.fat - fat),
      carb: Math.round(targets.carbs - carb)
    }
  };
}

function buildInstantNutritionTip(balance) {
  const { eaten, rem, targets } = balance;
  if (eaten.cal === 0) {
    return 'День ещё не заполнен. Начни с белкового завтрака (яйца, омлет, творог) — так проще закрыть норму белка без перебора по калориям.';
  }
  if (rem.cal < -150) {
    return `Превышение нормы на ${Math.abs(rem.cal)} ккал. Не переживай — не урезай еду в ноль завтра, просто добавь воды и лёгкую прогулку.`;
  }
  if (rem.cal <= 150 && rem.prot <= 15) {
    return 'Отличный баланс: дневная норма калорий и белка практически закрыта. Если захочется перекусить — лучше вода, чай или овощи.';
  }
  if (rem.prot >= 35 && rem.cal > 150) {
    return `В запасе ~${rem.cal} ккал и ещё ${rem.prot} г белка. Сделай упор на нежирное мясо, рыбу, творог, яйца или протеин.`;
  }
  if (rem.fat <= 5 && rem.cal > 150) {
    return `Жиры уже на лимите, но осталось ~${rem.cal} ккал. Добирай остаток нежирным белком и сложными углеводами (гречка, рис, фрукты, овощи).`;
  }
  const waterHint = (targets.waterMl && eaten.water < targets.waterMl * 0.5)
    ? ' Не забывай про воду.'
    : '';
  return `Осталось ~${rem.cal} ккал (Б: ${Math.max(0, rem.prot)} г · Ж: ${Math.max(0, rem.fat)} г · У: ${Math.max(0, rem.carb)} г) — можно спокойно закрыть полноценным приёмом пищи.${waterHint}`;
}

function renderDailyNutritionTip() {
  const card = document.getElementById('nutr-daily-tip-card');
  if (!card) return;

  const dateIso = getActiveNutritionDateSafe();
  const balance = getDayNutritionBalance(dateIso);
  const tipText = buildInstantNutritionTip(balance);
  const cachedAi = dailyAiFoodSuggestions[dateIso];
  const btnLabel = balance.rem.cal > 100 ? '✨ Что доесть под остаток КБЖУ?' : '✨ Совет нутрициолога на остаток дня';

  card.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <div class="text-xs font-black uppercase tracking-wider text-white">💡 Совет на сегодня</div>
      ${cachedAi ? `<button id="nutr-ai-suggest-btn" onclick="askAINutritionSuggestion('${dateIso}')" class="text-[10px] px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-emerald-400 font-bold">↻ Ещё варианты</button>` : ''}
    </div>

    <div class="text-[11px] text-zinc-300 leading-relaxed bg-zinc-950 border border-zinc-800/90 rounded-xl p-2.5">
      ${tipText}
    </div>

    ${cachedAi ? `
      <div class="space-y-1.5 animate-msg">
        ${(cachedAi.options || []).map(opt => `
          <div class="bg-zinc-950 border border-emerald-500/25 rounded-xl p-2.5 space-y-0.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-white">${opt.title}</span>
              <span class="text-[10px] text-emerald-400 font-semibold shrink-0">${opt.macros || ''}</span>
            </div>
            ${opt.desc ? `<div class="text-[11px] text-zinc-400 leading-snug">${opt.desc}</div>` : ''}
          </div>
        `).join('')}
        ${cachedAi.tip ? `<div class="text-[11px] text-sky-300 bg-sky-500/10 border border-sky-500/20 rounded-xl p-2.5">🥗 ${cachedAi.tip}</div>` : ''}
      </div>
    ` : `
      <button id="nutr-ai-suggest-btn" onclick="askAINutritionSuggestion('${dateIso}')"
        class="w-full py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-400 text-xs font-bold transition">
        ${btnLabel}
      </button>
    `}
    <div id="nutr-ai-suggest-status" class="text-[10px] text-rose-400 text-center"></div>
  `;
}

async function askAINutritionSuggestion(dateIso) {
  const btn = document.getElementById('nutr-ai-suggest-btn');
  const statusEl = document.getElementById('nutr-ai-suggest-status');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ ИИ подбирает варианты под остаток КБЖУ...';
  }
  if (statusEl) statusEl.textContent = '';

  try {
    const balance = getDayNutritionBalance(dateIso);
    const eatenList = balance.entries.map(e => `${e.name} (${e.calories} ккал)`).join(', ') || 'пока ничего';
    const goalText = typeof getGoalNamesText === 'function' ? getGoalNamesText() : 'Поддержание формы';

    const parsed = await callAI([
      {
        role: 'system',
        content: `Ты спортивный нутрициолог. Подбери 2-3 простых и доступных варианта еды/перекуса из обычных продуктов, которые идеально закроют остаток КБЖУ ученика на сегодня (если лимит уже закрыт или превышен — предложи лёгкий безопасный вариант или совет). Отвечай ТОЛЬКО валидным JSON:
{
  "options": [
    {"title": "Короткое название блюда", "desc": "Простой состав и вес в граммах", "macros": "~320 ккал · Б 35 / Ж 6 / У 25"}
  ],
  "tip": "Короткий практичный совет на остаток дня (1 предложение)"
}`
      },
      {
        role: 'user',
        content: `Цель: ${goalText}. Норма дня: ${balance.targets.calories} ккал (Б ${balance.targets.protein}, Ж ${balance.targets.fat}, У ${balance.targets.carbs}). Уже съедено: ${balance.eaten.cal} ккал (Б ${balance.eaten.prot}, Ж ${balance.eaten.fat}, У ${balance.eaten.carb}). Блюда сегодня: ${eatenList}. Осталось: ${balance.rem.cal} ккал (Б ${balance.rem.prot}г, Ж ${balance.rem.fat}г, У ${balance.rem.carb}г).`
      }
    ], 0.5);

    dailyAiFoodSuggestions[dateIso] = {
      options: Array.isArray(parsed?.options) ? parsed.options.slice(0, 3) : [],
      tip: String(parsed?.tip || '')
    };
    renderDailyNutritionTip();
    haptic('success');
  } catch (err) {
    if (statusEl) statusEl.textContent = `Ошибка: ${err.message}`;
    if (btn) {
      btn.disabled = false;
      btn.textContent = '✨ Попробовать снова';
    }
  }
}

// Автоматически подключаем рендер подсказки к существующей renderNutritionTab
if (typeof renderNutritionTab === 'function') {
  const _origRenderNutritionTab = renderNutritionTab;
  renderNutritionTab = function () {
    _origRenderNutritionTab();
    renderDailyNutritionTip();
  };
}