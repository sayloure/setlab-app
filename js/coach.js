// Живой чат с ИИ-тренером SETLAB: индивидуальная история переписки под каждый план

let pendingPlanPatch = null;
let pendingPatchPlanId = null;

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
      text: `Привет! Это личный чат по программе «${plan?.title || 'SETLAB'}». Спрашивай о технике, восстановлении или попроси поменять упражнения прямо в этом плане.`,
      hasPatch: false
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

    const isLastWithPatch = msg.hasPatch && pendingPlanPatch && pendingPatchPlanId === plan?.id && idx === chatList.length - 1;
    return `
      <div class="flex items-start gap-2.5 animate-msg">
        <div class="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center font-black text-emerald-400 text-[10px] shrink-0 mt-0.5">AI</div>
        <div class="bg-[#13161c] border border-zinc-800 text-zinc-100 text-xs leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-tl-sm max-w-[85%] space-y-2.5">
          <div class="whitespace-pre-line">${msg.text}</div>
          ${isLastWithPatch ? `
            <button onclick="applyCoachPlanPatch()" class="w-full py-2 px-3 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-xs">
              ✓ Применить изменения в этот план
            </button>
          ` : ''}
          ${msg.patchApplied ? `
            <div class="text-[11px] text-emerald-400 font-semibold">✓ Изменения применены к плану</div>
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
  saveState();
  renderCoachChat();
  haptic('light');
}

function sendQuickCoachPrompt(text) {
  document.getElementById('coach-input').value = text;
  sendCoachMessage();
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

    const planHistory = state.workoutHistory.filter(h => h.planTitle === plan.title).slice(0, 5);
    const dialogHistory = chatList.slice(-12).map(m => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.text
    }));

    const messagesPayload = [
      {
        role: 'system',
        content: `Ты персональный фитнес-тренер SETLAB. Помни весь ход диалога по текущей программе "${plan.title}". Отвечай ТОЛЬКО валидным JSON без markdown: {"reply":"твой ответ на русском","updateDays":null}. Если ученик просит изменить, заменить, добавить или убрать упражнения/нагрузку в текущем плане, верни в "updateDays" обновлённый массив всех дней текущей недели в формате [{"dayName":"Пн","focus":"Фокус","exercises":[{"name":"Название на русском","enName":"Exact English Exercise Name","type":"weighted","muscle":"Мышца","weight":25,"reps":10,"setsCount":3}]}], иначе оставь "updateDays":null. Поле "type": "weighted", "bodyweight" (отжимания, подтягивания, брусья — weight: 0), "cardio" (weight: 0, setsCount: 1), "plank" (weight: 0).
Профиль ученика: пол ${state.profile.gender}, вес ${state.profile.weight} кг (цель ${state.profile.targetWeight} кг), травмы: ${state.profile.injuries || 'нет'}, оборудование: ${state.profile.equipment.join(', ')}.
Активный план: "${plan.title}", неделя ${state.activeWeek + 1} из ${plan.weeksCount}.
Текущие дни недели: ${JSON.stringify(compactDays)}.
История тренировок по этому плану: ${JSON.stringify(planHistory)}.`
      },
      ...dialogHistory
    ];

    const parsed = await callAI(messagesPayload, 0.5);

    const replyText = String(parsed?.reply || 'Готово, учёл твои пожелания.');
    const hasDaysUpdate = Array.isArray(parsed?.updateDays) && parsed.updateDays.length > 0;

    if (hasDaysUpdate) {
      pendingPlanPatch = parsed.updateDays;
      pendingPatchPlanId = plan.id;
    } else {
      pendingPlanPatch = null;
      pendingPatchPlanId = null;
    }

    chatList.push({
      role: 'assistant',
      text: replyText,
      hasPatch: hasDaysUpdate,
      patchApplied: false
    });
    saveState();
    renderCoachChat();
    haptic('success');
  } catch (err) {
    chatList.push({
      role: 'assistant',
      text: `Не удалось связаться с тренером: ${err.message}`,
      hasPatch: false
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