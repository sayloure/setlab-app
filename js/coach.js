// Живой чат с ИИ-тренером SETLAB с памятью диалога и правкой плана на лету

let pendingPlanPatch = null;

function renderCoachChat() {
  const box = document.getElementById('coach-messages');
  if (!box) return;

  if (state.coachChat.length === 0) {
    const plan = getActivePlan();
    state.coachChat.push({
      role: 'assistant',
      text: `Привет! Я вижу твой активный план «${plan?.title || 'SETLAB'}». Спрашивай о технике, восстановлении или попроси поменять упражнения/нагрузку прямо в программе.`,
      hasPatch: false
    });
    saveState();
  }

  box.innerHTML = state.coachChat.map((msg, idx) => {
    if (msg.role === 'user') {
      return `
        <div class="flex justify-end animate-msg">
          <div class="bg-emerald-500 text-zinc-950 font-semibold text-xs leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-tr-sm max-w-[82%]">
            ${msg.text}
          </div>
        </div>
      `;
    }

    const isLastWithPatch = msg.hasPatch && pendingPlanPatch && idx === state.coachChat.length - 1;
    return `
      <div class="flex items-start gap-2.5 animate-msg">
        <div class="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center font-black text-emerald-400 text-[10px] shrink-0 mt-0.5">AI</div>
        <div class="bg-[#13161c] border border-zinc-800 text-zinc-100 text-xs leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-tl-sm max-w-[85%] space-y-2.5">
          <div class="whitespace-pre-line">${msg.text}</div>
          ${isLastWithPatch ? `
            <button onclick="applyCoachPlanPatch()" class="w-full py-2 px-3 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-xs">
              ✓ Применить изменения в план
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
  state.coachChat = [];
  pendingPlanPatch = null;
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

  input.value = '';
  state.coachChat.push({ role: 'user', text: userText });
  saveState();
  renderCoachChat();
  haptic('light');

  sendBtn.disabled = true;
  sendBtn.textContent = '...';

  try {
    const plan = getActivePlan();
    const currentWeek = plan?.weeks?.[state.activeWeek] || plan?.weeks?.[0];
    const compactDays = (currentWeek?.days || []).map(d => ({
      dayName: d.dayName,
      focus: d.focus,
      exercises: d.exercises.map(e => ({
        name: e.name,
        enName: e.enName || '',
        muscle: e.muscle,
        weight: e.sets[0]?.weight || 20,
        reps: e.sets[0]?.reps || 10,
        setsCount: e.sets.length,
        feedback: e.feedback
      }))
    }));

    const recentHistory = state.workoutHistory.slice(0, 5);

    // Берём последние 12 сообщений из state.coachChat, чтобы ИИ помнил контекст разговора
    const dialogHistory = state.coachChat.slice(-12).map(m => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.text
    }));

    const messagesPayload = [
      {
        role: 'system',
        content: `Ты персональный фитнес-тренер SETLAB. Помни весь ход диалога с учеником. Отвечай ТОЛЬКО валидным JSON без markdown: {"reply":"твой ответ на русском","updateDays":null}. Если ученик просит изменить, заменить, добавить или убрать упражнения/нагрузку в текущем плане, верни в "updateDays" обновлённый массив всех дней текущей недели в формате [{"dayName":"Пн","focus":"Фокус","exercises":[{"name":"Название на русском","enName":"Exact English Exercise Name","muscle":"Мышца","weight":25,"reps":10,"setsCount":3}]}], иначе оставь "updateDays":null.
Актуальный профиль ученика: пол ${state.profile.gender}, вес ${state.profile.weight} кг (цель ${state.profile.targetWeight} кг), травмы: ${state.profile.injuries || 'нет'}, оборудование: ${state.profile.equipment.join(', ')}.
Активный план: "${plan.title}", неделя ${state.activeWeek + 1} из ${plan.weeksCount}.
Текущие дни недели: ${JSON.stringify(compactDays)}.
Последние завершённые тренировки: ${JSON.stringify(recentHistory)}.`
      },
      ...dialogHistory
    ];

    const parsed = await callAI(messagesPayload, 0.5);

    const replyText = String(parsed?.reply || 'Готово, учёл твои пожелания.');
    const hasDaysUpdate = Array.isArray(parsed?.updateDays) && parsed.updateDays.length > 0;

    if (hasDaysUpdate) {
      pendingPlanPatch = parsed.updateDays;
    } else {
      pendingPlanPatch = null;
    }

    state.coachChat.push({
      role: 'assistant',
      text: replyText,
      hasPatch: hasDaysUpdate,
      patchApplied: false
    });
    saveState();
    renderCoachChat();
    haptic('success');
  } catch (err) {
    state.coachChat.push({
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
  if (!pendingPlanPatch) return;
  const plan = getActivePlan();
  const week = plan?.weeks?.[state.activeWeek];
  if (!week) return;

  week.days = pendingPlanPatch.map((d, dIdx) => ({
    dayName: String(d.dayName || `День ${dIdx + 1}`),
    focus: String(d.focus || 'Тренировка'),
    exercises: (d.exercises || []).map((ex, exIdx) => {
      const w = Number(ex.weight) || 20;
      const r = Number(ex.reps) || 10;
      const setsCount = Math.min(Math.max(Number(ex.setsCount) || 3, 1), 6);
      return {
        id: `patch_${Date.now()}_${dIdx}_${exIdx}`,
        name: String(ex.name || 'Упражнение'),
        enName: String(ex.enName || ''),
        muscle: String(ex.muscle || 'Мышцы'),
        feedback: null,
        lastResult: `Правка тренера: ${w} кг × ${r}`,
        sets: Array.from({ length: setsCount }, () => ({ weight: w, reps: r, done: false }))
      };
    })
  }));

  if (state.activeDay >= week.days.length) state.activeDay = 0;

  const lastMsg = state.coachChat[state.coachChat.length - 1];
  if (lastMsg) {
    lastMsg.hasPatch = false;
    lastMsg.patchApplied = true;
  }
  pendingPlanPatch = null;

  saveState();
  renderCoachChat();
  renderAll();
  haptic('success');
}