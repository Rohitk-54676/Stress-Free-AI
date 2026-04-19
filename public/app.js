/* ═══════════════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════════════ */
const state = {
  moodSelected: null,
  forumTag: 'general',
  breathingActive: false,
  breathingInterval: null,
  breatheCycles: 0,
  breatheSessions: parseInt(localStorage.getItem('breathe_sessions') || '0'),
  active478: false,
  timer478: null,
  medTimer: null,
  medTotal: 0,
  medElapsed: 0,
  chatStep: 0,
  chatAnswers: {},
  chatBusy: false,
  currentSection: 'home',
  taskFilter: 'all',
  selectedMedCard: null
};

/* ═══════════════════════════════════════════════════════
   NAVIGATION
═══════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const sec = link.dataset.section;
      navigateTo(sec);
      if (window.innerWidth <= 900) closeSidebar();
    });
  });

  init();
});

function navigateTo(sec) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  document.getElementById(`section-${sec}`)?.classList.add('active');
  document.querySelector(`[data-section="${sec}"]`)?.classList.add('active');
  state.currentSection = sec;
  if (sec === 'analytics') renderAnalytics();
  if (sec === 'mood') renderMoodHistory();
  if (sec === 'schedule') renderTasks();
  if (sec === 'forum') renderForum();
  if (sec === 'assessment' && state.quizStarted !== false) initQuiz();
}

function goTo(sec) { navigateTo(sec); }

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}
function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
}

/* ═══════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════ */
function init() {
  initQuiz();
  renderMoodHistory();
  renderTasks();
  renderForum();
  updateHomeStats();
  updateSidebarStress();
}

/* ═══════════════════════════════════════════════════════
   HOME — AI INPUT
═══════════════════════════════════════════════════════ */
async function submitHomeQuery() {
  const input = document.getElementById('home-input');
  const text = input.value.trim();
  if (!text) { alert('Please describe what is stressing you.'); return; }

  const btn = document.getElementById('home-submit');
  const btnText = document.getElementById('home-btn-text');
  const spinner = document.getElementById('home-spinner');
  const responseBox = document.getElementById('home-response');

  btn.disabled = true;
  btnText.textContent = 'Analyzing...';
  spinner.classList.remove('hidden');
  responseBox.classList.add('hidden');

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problem: text, mode: 'chat' })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'AI error');

    responseBox.textContent = data.response;
    responseBox.classList.remove('hidden');
    localStorage.setItem('last_ai_response', data.response);
  } catch (e) {
    responseBox.textContent = '⚠ ' + e.message;
    responseBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btnText.textContent = 'Get AI Guidance';
    spinner.classList.add('hidden');
  }
}

/* ═══════════════════════════════════════════════════════
   HOME STATS
═══════════════════════════════════════════════════════ */
function updateHomeStats() {
  // Streak
  const logs = JSON.parse(localStorage.getItem('mood_logs') || '[]');
  document.getElementById('stat-streak').textContent = calcStreak(logs);

  // Avg mood (last 7 days)
  const recent = logs.slice(-7);
  if (recent.length) {
    const avg = (recent.reduce((s, l) => s + l.value, 0) / recent.length).toFixed(1);
    document.getElementById('stat-avg-mood').textContent = avg;
  }

  // Tasks pending
  const tasks = JSON.parse(localStorage.getItem('tasks') || '[]');
  const pending = tasks.filter(t => !t.done).length;
  document.getElementById('stat-tasks').textContent = pending;

  // Breathe sessions
  document.getElementById('stat-sessions').textContent = state.breatheSessions;
}

function calcStreak(logs) {
  if (!logs.length) return 0;
  const today = new Date().toDateString();
  const dates = [...new Set(logs.map(l => new Date(l.date).toDateString()))];
  dates.sort((a, b) => new Date(b) - new Date(a));
  let streak = 0;
  let current = new Date();
  for (const d of dates) {
    if (d === current.toDateString()) { streak++; current.setDate(current.getDate() - 1); }
    else break;
  }
  return streak;
}

/* ═══════════════════════════════════════════════════════
   SIDEBAR STRESS BADGE
═══════════════════════════════════════════════════════ */
function updateSidebarStress() {
  const result = localStorage.getItem('assessment_result');
  const dot = document.querySelector('.stress-dot');
  const text = document.getElementById('stress-level-text');
  if (result) {
    const { level } = JSON.parse(result);
    dot.className = 'stress-dot ' + level.toLowerCase();
    text.textContent = level + ' Stress';
  }
}

/* ═══════════════════════════════════════════════════════
   ASSESSMENT QUIZ
═══════════════════════════════════════════════════════ */
const QUESTIONS = [
  { q: "How often do you feel overwhelmed by your academic workload?", opts: ["Never","Rarely","Sometimes","Often","Always"], scores: [0,1,3,4,5] },
  { q: "How well do you sleep on most nights?", opts: ["Very well","Well","Average","Poorly","Very poorly"], scores: [0,1,2,4,5] },
  { q: "How often do you feel anxious or worried about the future?", opts: ["Never","Rarely","Sometimes","Often","Always"], scores: [0,1,2,4,5] },
  { q: "How is your relationship with friends and family currently?", opts: ["Excellent","Good","Okay","Strained","Very bad"], scores: [0,1,2,4,5] },
  { q: "How often do you experience physical symptoms of stress (headaches, fatigue, stomach aches)?", opts: ["Never","Rarely","Sometimes","Often","Daily"], scores: [0,1,2,4,5] },
  { q: "How confident do you feel about your career or academic future?", opts: ["Very confident","Confident","Uncertain","Worried","Very worried"], scores: [0,1,2,4,5] },
  { q: "How often do you feel unable to concentrate or focus on studies?", opts: ["Never","Rarely","Sometimes","Often","Always"], scores: [0,1,2,4,5] },
  { q: "How often do you engage in activities you enjoy (hobbies, sports)?", opts: ["Daily","A few times/week","Weekly","Rarely","Never"], scores: [0,1,2,4,5] },
  { q: "How much control do you feel over your daily life?", opts: ["Full control","Mostly","Some","Little","No control"], scores: [0,1,2,4,5] },
  { q: "How often do you feel emotionally exhausted or burnt out?", opts: ["Never","Rarely","Sometimes","Often","Always"], scores: [0,1,2,4,5] }
];

let quizAnswers = [];
let quizCurrent = 0;
let quizScore = 0;

function initQuiz() {
  quizAnswers = [];
  quizCurrent = 0;
  quizScore = 0;
  document.getElementById('quiz-container').classList.remove('hidden');
  document.getElementById('quiz-result').classList.add('hidden');
  renderQuestion();
}

function restartQuiz() { initQuiz(); }

function renderQuestion() {
  const q = QUESTIONS[quizCurrent];
  document.getElementById('quiz-fill').style.width = ((quizCurrent / QUESTIONS.length) * 100) + '%';
  document.getElementById('quiz-counter').textContent = `Question ${quizCurrent + 1} of ${QUESTIONS.length}`;
  document.getElementById('quiz-question').textContent = q.q;

  const optionsEl = document.getElementById('quiz-options');
  optionsEl.innerHTML = '';
  q.opts.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = 'quiz-option';
    btn.textContent = opt;
    btn.onclick = () => selectOption(i, q.scores[i]);
    optionsEl.appendChild(btn);
  });

  // Animate card
  const card = document.getElementById('quiz-card');
  card.style.animation = 'none';
  setTimeout(() => { card.style.animation = 'fadeIn 0.4s ease'; }, 10);
}

function selectOption(i, score) {
  document.querySelectorAll('.quiz-option').forEach((b, idx) => {
    b.classList.toggle('selected', idx === i);
  });
  quizAnswers[quizCurrent] = i;

  setTimeout(() => {
    quizScore += score;
    quizCurrent++;
    if (quizCurrent < QUESTIONS.length) {
      renderQuestion();
    } else {
      showQuizResult();
    }
  }, 400);
}

async function showQuizResult() {
  document.getElementById('quiz-container').classList.add('hidden');
  const result = document.getElementById('quiz-result');
  result.classList.remove('hidden');

  document.getElementById('orb-score').textContent = quizScore;
  const level = quizScore <= 15 ? 'Low' : quizScore <= 30 ? 'Medium' : 'High';
  const badge = document.getElementById('result-level-badge');
  badge.textContent = level + ' Stress';
  badge.className = 'result-level-badge ' + level.toLowerCase();

  // Store result
  const resultData = { score: quizScore, level, date: new Date().toISOString() };
  localStorage.setItem('assessment_result', JSON.stringify(resultData));
  updateSidebarStress();

  // Get AI feedback
  const aiBox = document.getElementById('result-ai-text');
  aiBox.innerHTML = '<div class="loading-dots"><span></span><span></span><span></span></div>';

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problem: `My stress score is ${quizScore}/50`, score: quizScore, answers: quizAnswers, mode: 'assessment' })
    });
    const data = await res.json();
    aiBox.textContent = data.success ? data.response : 'Please consult a counselor for personalized advice.';
  } catch {
    aiBox.textContent = 'AI feedback unavailable. Score saved. Try again later.';
  }

  updateHomeStats();
}

/* ═══════════════════════════════════════════════════════
   MOOD TRACKER
═══════════════════════════════════════════════════════ */
const MOOD_EMOJIS = ['😭','😢','😔','😕','😐','🙂','😊','😄','🤩','🥳'];

document.querySelectorAll('.mood-emoji-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mood-emoji-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    state.moodSelected = parseInt(btn.dataset.val);
    const labels = ['Terrible','Very Sad','Sad','Low','Okay','Fine','Good','Happy','Great','Amazing!'];
    document.getElementById('mood-value-display').textContent =
      MOOD_EMOJIS[state.moodSelected - 1] + ' ' + labels[state.moodSelected - 1] + ' (' + state.moodSelected + '/10)';
  });
});

function logMood() {
  if (!state.moodSelected) { alert('Please select a mood first!'); return; }
  const note = document.getElementById('mood-note').value.trim();
  const logs = JSON.parse(localStorage.getItem('mood_logs') || '[]');
  logs.push({ value: state.moodSelected, note, date: new Date().toISOString() });
  localStorage.setItem('mood_logs', JSON.stringify(logs));

  // Reset
  state.moodSelected = null;
  document.querySelectorAll('.mood-emoji-btn').forEach(b => b.classList.remove('selected'));
  document.getElementById('mood-value-display').textContent = 'Select your mood ↑';
  document.getElementById('mood-note').value = '';

  renderMoodHistory();
  updateHomeStats();
  showToast('Mood logged! 🌟');
}

function renderMoodHistory() {
  const logs = JSON.parse(localStorage.getItem('mood_logs') || '[]');
  const list = document.getElementById('mood-list');
  const chart = document.getElementById('mood-chart');

  if (!logs.length) {
    list.innerHTML = '<div class="empty-state">No mood logs yet. Start today! 🌟</div>';
    chart.innerHTML = '';
    return;
  }

  const recent = logs.slice(-10).reverse();

  // Chart (last 10)
  chart.innerHTML = '';
  [...recent].reverse().forEach(log => {
    const bar = document.createElement('div');
    bar.className = 'mood-bar';
    const pct = (log.value / 10) * 100;
    const hue = Math.round(log.value * 12);
    bar.style.cssText = `height:${pct}%;background:hsl(${hue},70%,55%);`;
    bar.dataset.val = `${MOOD_EMOJIS[log.value-1]} ${log.value}/10`;
    chart.appendChild(bar);
  });

  // List
  list.innerHTML = recent.map(log => `
    <div class="mood-entry">
      <span class="mood-entry-emoji">${MOOD_EMOJIS[log.value-1]}</span>
      <div class="mood-entry-info">
        <div class="mood-entry-val">${log.value}/10</div>
        <div class="mood-entry-date">${new Date(log.date).toLocaleString()}</div>
        ${log.note ? `<div class="mood-entry-note">"${log.note}"</div>` : ''}
      </div>
    </div>
  `).join('');
}

/* ═══════════════════════════════════════════════════════
   STUDY SCHEDULE
═══════════════════════════════════════════════════════ */
function addTask() {
  const name = document.getElementById('task-name').value.trim();
  const date = document.getElementById('task-date').value;
  const time = document.getElementById('task-time').value;
  const priority = document.getElementById('task-priority').value;

  if (!name) { alert('Please enter a task name.'); return; }

  const tasks = JSON.parse(localStorage.getItem('tasks') || '[]');
  const task = { id: Date.now(), name, date, time, priority, done: false, created: new Date().toISOString() };
  tasks.push(task);
  localStorage.setItem('tasks', JSON.stringify(tasks));

  // Clear inputs
  document.getElementById('task-name').value = '';
  document.getElementById('task-date').value = '';
  document.getElementById('task-time').value = '';

  // Set reminder if time given
  if (date && time) scheduleReminder(task);

  renderTasks();
  updateHomeStats();
  showToast('Task added! ✅');
}

function scheduleReminder(task) {
  const taskTime = new Date(`${task.date}T${task.time}`);
  const now = new Date();
  const diff = taskTime - now;
  if (diff > 0 && diff < 24 * 60 * 60 * 1000) {
    setTimeout(() => {
      showToast(`⏰ Reminder: "${task.name}" is due now!`, 6000);
    }, diff);
  }
}

function filterTasks(filter, btn) {
  state.taskFilter = filter;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderTasks();
}

function renderTasks() {
  const tasks = JSON.parse(localStorage.getItem('tasks') || '[]');
  const list = document.getElementById('task-list');

  let filtered = tasks;
  if (state.taskFilter !== 'all') filtered = tasks.filter(t => t.priority === state.taskFilter);

  filtered.sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return order[a.priority] - order[b.priority];
  });

  if (!filtered.length) {
    list.innerHTML = '<div class="empty-state">No tasks found. Add one! 📝</div>';
    return;
  }

  list.innerHTML = filtered.map(task => `
    <div class="task-item priority-${task.priority} ${task.done ? 'done' : ''}" id="task-${task.id}">
      <div class="task-check ${task.done ? 'checked' : ''}" onclick="toggleTask(${task.id})"></div>
      <div class="task-info">
        <div class="task-name">${escHtml(task.name)}</div>
        <div class="task-meta">
          ${task.date ? '📅 ' + new Date(task.date).toLocaleDateString() : ''}
          ${task.time ? ' ⏰ ' + task.time : ''}
          · ${task.priority.toUpperCase()}
        </div>
      </div>
      <button class="task-delete" onclick="deleteTask(${task.id})">✕</button>
    </div>
  `).join('');
}

function toggleTask(id) {
  const tasks = JSON.parse(localStorage.getItem('tasks') || '[]');
  const t = tasks.find(t => t.id === id);
  if (t) { t.done = !t.done; localStorage.setItem('tasks', JSON.stringify(tasks)); }
  renderTasks();
  updateHomeStats();
}

function deleteTask(id) {
  const tasks = JSON.parse(localStorage.getItem('tasks') || '[]').filter(t => t.id !== id);
  localStorage.setItem('tasks', JSON.stringify(tasks));
  renderTasks();
  updateHomeStats();
}

/* ═══════════════════════════════════════════════════════
   BREATHE — BOX BREATHING
═══════════════════════════════════════════════════════ */
const BOX_PHASES = [
  { text: 'Inhale', sub: 'Breathe in slowly...', dur: 4000, cls: 'inhale', phaseId: 'phase-in' },
  { text: 'Hold', sub: 'Hold your breath...', dur: 4000, cls: '', phaseId: 'phase-hold1' },
  { text: 'Exhale', sub: 'Breathe out slowly...', dur: 4000, cls: 'exhale', phaseId: 'phase-out' },
  { text: 'Hold', sub: 'Hold empty...', dur: 4000, cls: '', phaseId: 'phase-hold2' }
];

let boxPhaseIdx = 0;
let boxCountdown = null;

function toggleBreathing() {
  state.breathingActive = !state.breathingActive;
  const btn = document.getElementById('breathe-btn');
  if (state.breathingActive) {
    btn.textContent = 'Stop Session';
    runBoxPhase();
  } else {
    stopBreathing();
    btn.textContent = 'Start Session';
  }
}

function runBoxPhase() {
  if (!state.breathingActive) return;
  const phase = BOX_PHASES[boxPhaseIdx];
  document.getElementById('breathe-text').textContent = phase.text;
  document.getElementById('breathe-sub').textContent = phase.sub;

  const ring = document.getElementById('breathe-ring');
  ring.className = 'breathe-3d-ring ' + phase.cls;

  document.querySelectorAll('.phase').forEach(p => p.classList.remove('active'));
  document.getElementById(phase.phaseId).classList.add('active');

  if (boxPhaseIdx === 3) state.breatheCycles++;
  document.getElementById('breathe-cycles').textContent = state.breatheCycles;

  boxCountdown = setTimeout(() => {
    boxPhaseIdx = (boxPhaseIdx + 1) % 4;
    runBoxPhase();
  }, phase.dur);
}

function stopBreathing() {
  clearTimeout(boxCountdown);
  state.breathingActive = false;
  document.getElementById('breathe-ring').className = 'breathe-3d-ring';
  document.getElementById('breathe-text').textContent = 'Ready';
  document.getElementById('breathe-sub').textContent = '4 seconds each phase';
  document.querySelectorAll('.phase').forEach(p => p.classList.remove('active'));
  document.getElementById('phase-in').classList.add('active');

  if (state.breatheCycles > 0) {
    state.breatheSessions++;
    localStorage.setItem('breathe_sessions', state.breatheSessions);
    updateHomeStats();
    showToast(`Session complete! ${state.breatheCycles} cycles done. 🧘`);
    state.breatheCycles = 0;
    document.getElementById('breathe-cycles').textContent = '0';
  }
}

/* ── 4-7-8 Technique ─────────────────────────────── */
const PHASES_478 = [
  { text: 'Inhale', dur: 4, cls: 'inhale' },
  { text: 'Hold', dur: 7, cls: '' },
  { text: 'Exhale', dur: 8, cls: 'exhale' }
];

let idx478 = 0;
let counter478 = 0;
let interval478 = null;

function toggle478() {
  state.active478 = !state.active478;
  const btn = document.getElementById('btn-478');
  if (state.active478) {
    btn.textContent = 'Stop';
    idx478 = 0;
    run478Phase();
  } else {
    clearInterval(interval478);
    clearTimeout(state.timer478);
    btn.textContent = 'Start';
    document.getElementById('breathe-text-478').textContent = 'Ready';
    document.getElementById('breathe-counter-478').textContent = '';
    document.getElementById('breathe-ring-478').className = 'breathe-3d-ring small';
    state.active478 = false;
  }
}

function run478Phase() {
  if (!state.active478) return;
  const phase = PHASES_478[idx478];
  counter478 = phase.dur;
  document.getElementById('breathe-text-478').textContent = phase.text;
  document.getElementById('breathe-ring-478').className = 'breathe-3d-ring small ' + phase.cls;

  clearInterval(interval478);
  interval478 = setInterval(() => {
    document.getElementById('breathe-counter-478').textContent = counter478 + 's';
    counter478--;
    if (counter478 < 0) {
      clearInterval(interval478);
      idx478 = (idx478 + 1) % 3;
      state.timer478 = setTimeout(run478Phase, 200);
    }
  }, 1000);
}

/* ── Breathing Tab Switcher ──────────────────────── */
function switchBTab(tab) {
  document.querySelectorAll('.btab').forEach((b, i) => {
    b.classList.toggle('active', b.onclick.toString().includes(tab));
  });
  document.querySelectorAll('.btab').forEach(b => {
    const t = b.onclick?.toString().match(/switchBTab\('(.+?)'\)/)?.[1];
    b.classList.toggle('active', t === tab);
  });
  document.querySelectorAll('.btab-content').forEach(c => c.classList.remove('active'));
  document.getElementById(`btab-${tab}`)?.classList.add('active');
}

/* ── Meditation ──────────────────────────────────── */
const MED_INSTRUCTIONS = [
  'Close your eyes and breathe naturally...',
  'Inhale deeply through your nose...',
  'Exhale slowly through your mouth...',
  'Let your thoughts pass like clouds...',
  'Focus only on your breath...',
  'Feel your body relax with each exhale...',
  'You are calm. You are safe. You are present...'
];

let medInstructionIdx = 0;
let medInstructionInterval = null;
const CIRCUMFERENCE = 2 * Math.PI * 90;

function startMeditation(card, title, seconds) {
  state.medTotal = seconds;
  state.medElapsed = 0;

  const overlay = document.getElementById('med-overlay');
  overlay.classList.remove('hidden');
  document.getElementById('med-overlay-title').textContent = title;

  const circle = document.getElementById('timer-circle');
  circle.style.strokeDasharray = CIRCUMFERENCE;
  circle.style.strokeDashoffset = 0;

  // Instruction cycle
  medInstructionIdx = 0;
  document.getElementById('med-instruction').textContent = MED_INSTRUCTIONS[0];
  medInstructionInterval = setInterval(() => {
    medInstructionIdx = (medInstructionIdx + 1) % MED_INSTRUCTIONS.length;
    document.getElementById('med-instruction').textContent = MED_INSTRUCTIONS[medInstructionIdx];
  }, 6000);

  state.medTimer = setInterval(() => {
    state.medElapsed++;
    const remaining = state.medTotal - state.medElapsed;
    const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
    const secs = String(remaining % 60).padStart(2, '0');
    document.getElementById('med-timer-display').textContent = `${mins}:${secs}`;

    const progress = state.medElapsed / state.medTotal;
    circle.style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);

    if (state.medElapsed >= state.medTotal) {
      stopMeditation();
      showToast('Meditation complete! 🧘 Well done!', 5000);
    }
  }, 1000);

  // Track session
  state.breatheSessions++;
  localStorage.setItem('breathe_sessions', state.breatheSessions);
  updateHomeStats();
}

function stopMeditation() {
  clearInterval(state.medTimer);
  clearInterval(medInstructionInterval);
  document.getElementById('med-overlay').classList.add('hidden');
}

/* ── Tips Tab Switcher ───────────────────────────── */
function switchTTab(tab) {
  document.querySelectorAll('.ttab').forEach(b => {
    const t = b.onclick?.toString().match(/switchTTab\('(.+?)'\)/)?.[1];
    b.classList.toggle('active', t === tab);
  });
  document.querySelectorAll('.ttab-content').forEach(c => c.classList.remove('active'));
  document.getElementById(`ttab-${tab}`)?.classList.add('active');
}

/* ═══════════════════════════════════════════════════════
   ANALYTICS
═══════════════════════════════════════════════════════ */
function renderAnalytics() {
  const logs = JSON.parse(localStorage.getItem('mood_logs') || '[]');
  const tasks = JSON.parse(localStorage.getItem('tasks') || '[]');
  const assessment = JSON.parse(localStorage.getItem('assessment_result') || 'null');

  // Mood chart (last 7 days)
  const chart = document.getElementById('mood-bar-chart');
  chart.innerHTML = '';
  const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const today = new Date();

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dayStr = d.toDateString();
    const dayLogs = logs.filter(l => new Date(l.date).toDateString() === dayStr);
    const avg = dayLogs.length ? dayLogs.reduce((s, l) => s + l.value, 0) / dayLogs.length : 0;

    const col = document.createElement('div');
    col.className = 'chart-col';
    const pct = avg ? (avg / 10 * 100).toFixed(0) : 0;
    const hue = Math.round(avg * 12);
    col.innerHTML = `
      <div class="chart-bar" style="height:${pct}%;background:${avg ? `hsl(${hue},70%,55%)` : 'rgba(255,255,255,0.05)'};" title="${avg ? avg.toFixed(1) : 'No data'}"></div>
      <div class="chart-label">${days[d.getDay()]}</div>
    `;
    chart.appendChild(col);
  }

  // Gauge
  if (assessment) {
    const pct = assessment.score / 50;
    const hue = Math.round((1 - pct) * 120);
    document.getElementById('gauge-ring').style.background =
      `conic-gradient(hsl(${hue},70%,55%) ${pct * 360}deg, rgba(255,255,255,0.05) 0deg)`;
    document.getElementById('gauge-val').textContent = assessment.score + '/50';
    document.getElementById('gauge-label').textContent = assessment.level + ' Stress';
  }

  // Tasks
  const done = tasks.filter(t => t.done).length;
  document.getElementById('analytics-tasks-done').textContent = done;
  document.getElementById('analytics-tasks-total').textContent = `of ${tasks.length} total tasks`;

  // Breathe sessions
  document.getElementById('analytics-breathe').textContent = state.breatheSessions;

  // Insights
  generateInsights(logs, tasks, assessment);
}

function generateInsights(logs, tasks, assessment) {
  const container = document.getElementById('insights-list');
  const insights = [];

  if (logs.length >= 3) {
    const recent = logs.slice(-3).map(l => l.value);
    const avg = recent.reduce((s, v) => s + v, 0) / 3;
    const older = logs.slice(-6, -3).map(l => l.value);
    if (older.length) {
      const oldAvg = older.reduce((s, v) => s + v, 0) / older.length;
      if (avg > oldAvg + 0.5) insights.push({ icon: '📈', text: 'Your mood is improving over the past 3 days. Keep up the great work!' });
      else if (avg < oldAvg - 0.5) insights.push({ icon: '📉', text: 'Your mood has dipped recently. Consider trying a breathing exercise or talking to someone.' });
      else insights.push({ icon: '➡️', text: 'Your mood has been stable. Consistency is good — keep tracking daily.' });
    }
  }

  if (assessment) {
    if (assessment.level === 'High') insights.push({ icon: '⚠️', text: 'Your stress assessment indicates high stress. Please consider reaching out to a counselor.' });
    else if (assessment.level === 'Medium') insights.push({ icon: '💛', text: 'You have moderate stress. Regular breathing exercises and good sleep can help significantly.' });
    else insights.push({ icon: '💚', text: 'Your stress levels are low. You\'re managing well — keep your healthy habits up.' });
  }

  const pending = tasks.filter(t => !t.done).length;
  if (pending > 3) insights.push({ icon: '📋', text: `You have ${pending} pending tasks. Try breaking them into smaller steps and tackling one at a time.` });
  else if (tasks.length > 0 && pending === 0) insights.push({ icon: '✅', text: 'Amazing! You completed all your tasks. Take a well-deserved break.' });

  if (state.breatheSessions < 3) insights.push({ icon: '🧘', text: 'Try doing at least 3 breathing sessions per week. Even 5 minutes makes a significant difference.' });

  if (!insights.length) {
    container.innerHTML = '<div class="empty-state">Log more data to get personalized insights.</div>';
    return;
  }

  container.innerHTML = insights.map(i => `
    <div class="insight-item">
      <span class="insight-icon">${i.icon}</span>
      <span>${i.text}</span>
    </div>
  `).join('');
}

/* ═══════════════════════════════════════════════════════
   FORUM
═══════════════════════════════════════════════════════ */
const ANON_NAMES = ['Anonymous Panda 🐼','Silent Star ⭐','Quiet Moon 🌙','Gentle Wave 🌊','Hidden Fox 🦊','Mystery Owl 🦉','Calm Cloud ☁️','Brave Spark ✨'];
const ANON_AVATARS = ['🐼','⭐','🌙','🌊','🦊','🦉','☁️','✨'];

function selectTag(btn) {
  document.querySelectorAll('.tag-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.forumTag = btn.dataset.tag;
}

function postForumMessage() {
  const text = document.getElementById('forum-input').value.trim();
  if (!text) { alert('Please write something first.'); return; }

  const posts = JSON.parse(localStorage.getItem('forum_posts') || '[]');
  const nameIdx = Math.floor(Math.random() * ANON_NAMES.length);
  posts.unshift({
    id: Date.now(),
    text,
    tag: state.forumTag,
    name: ANON_NAMES[nameIdx],
    avatar: ANON_AVATARS[nameIdx],
    date: new Date().toISOString(),
    likes: 0
  });
  if (posts.length > 50) posts.pop();
  localStorage.setItem('forum_posts', JSON.stringify(posts));

  document.getElementById('forum-input').value = '';
  renderForum();
  showToast('Posted anonymously 💙');
}

function likePost(id) {
  const posts = JSON.parse(localStorage.getItem('forum_posts') || '[]');
  const p = posts.find(p => p.id === id);
  if (p) { p.likes = (p.likes || 0) + 1; localStorage.setItem('forum_posts', JSON.stringify(posts)); }
  renderForum();
}

function deletePost(id) {
  const posts = JSON.parse(localStorage.getItem('forum_posts') || '[]').filter(p => p.id !== id);
  localStorage.setItem('forum_posts', JSON.stringify(posts));
  renderForum();
}

function renderForum() {
  const posts = JSON.parse(localStorage.getItem('forum_posts') || '[]');
  const feed = document.getElementById('forum-feed');

  if (!posts.length) {
    feed.innerHTML = '<div class="empty-state">No posts yet. Be the first to share! 💙</div>';
    return;
  }

  feed.innerHTML = posts.map(p => `
    <div class="forum-post">
      <div class="forum-post-header">
        <div class="forum-avatar">${p.avatar}</div>
        <div>
          <div class="forum-user">${p.name}</div>
          <div class="forum-meta">${new Date(p.date).toLocaleString()}</div>
        </div>
        <span class="forum-tag-badge">${p.tag}</span>
      </div>
      <div class="forum-text">${escHtml(p.text)}</div>
      <div class="forum-actions">
        <button class="forum-action-btn" onclick="likePost(${p.id})">💙 ${p.likes || 0}</button>
        <button class="forum-action-btn" onclick="deletePost(${p.id})">🗑 Remove</button>
      </div>
    </div>
  `).join('');
}

/* ═══════════════════════════════════════════════════════
   CHATBOT
═══════════════════════════════════════════════════════ */
let chatOpen = false;

function toggleChat() {
  chatOpen = !chatOpen;
  document.getElementById('chat-popup').classList.toggle('open', chatOpen);
  document.getElementById('fab-icon').textContent = chatOpen ? '✕' : '🤖';
}

function handleChatKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat(); }
}

const CHAT_PROMPTS = [
  'What\'s bothering you most right now? Be as specific as you like.',
  'On a scale of 1–10, how stressed do you feel? And is this affecting your sleep or focus?',
  'Any extra context? (e.g., upcoming exams, family pressure, relationship issues) — or just hit Send to continue.'
];

async function sendChat() {
  if (state.chatBusy) return;
  const input = document.getElementById('chat-input');
  const msg = input.value.trim();
  if (!msg) return;
  input.value = '';

  addChatMsg('user', msg);
  state.chatAnswers[state.chatStep] = msg;
  state.chatStep++;

  if (state.chatStep < 3) {
    // Ask next guided question
    setTimeout(() => {
      addChatMsg('bot', CHAT_PROMPTS[state.chatStep]);
      updateStepIndicator();
    }, 400);
    updateStepIndicator();
    return;
  }

  // All answers collected — send to backend
  updateStepIndicator('Thinking...');
  state.chatBusy = true;
  document.getElementById('chat-send').disabled = true;

  const typingId = addTyping();

  const problem = state.chatAnswers[0] || '';
  const extra = `Stress level self-reported: ${state.chatAnswers[1]}. Additional context: ${state.chatAnswers[2] || 'none'}`;

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problem, extra, mode: 'chat' })
    });
    const data = await res.json();
    removeTyping(typingId);
    addChatMsg('bot', data.success ? data.response : '⚠ ' + (data.error || 'Something went wrong. Please try again.'));

    // Allow follow-up
    state.chatStep = 0;
    state.chatAnswers = {};
    setTimeout(() => {
      addChatMsg('bot', 'Feel free to ask me another question, or describe a new situation! 💙');
      updateStepIndicator('Follow-up');
    }, 1000);
  } catch {
    removeTyping(typingId);
    addChatMsg('bot', '⚠ Network error. Please check your connection.');
  } finally {
    state.chatBusy = false;
    document.getElementById('chat-send').disabled = false;
  }
}

function addChatMsg(role, text) {
  const messages = document.getElementById('chat-messages');
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  div.innerHTML = `<div class="msg-bubble">${escHtml(text)}</div>`;
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;

  // Save to localStorage
  const history = JSON.parse(localStorage.getItem('chat_history') || '[]');
  history.push({ role, text, time: new Date().toISOString() });
  if (history.length > 100) history.splice(0, history.length - 100);
  localStorage.setItem('chat_history', JSON.stringify(history));
}

function addTyping() {
  const messages = document.getElementById('chat-messages');
  const id = 'typing-' + Date.now();
  const div = document.createElement('div');
  div.className = 'chat-msg bot';
  div.id = id;
  div.innerHTML = `<div class="typing-bubble"><span></span><span></span><span></span></div>`;
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
  return id;
}

function removeTyping(id) {
  document.getElementById(id)?.remove();
}

function updateStepIndicator(custom) {
  const el = document.getElementById('chat-step-indicator');
  el.textContent = custom || `Step ${Math.min(state.chatStep + 1, 3)} of 3`;
}

/* ═══════════════════════════════════════════════════════
   TOAST
═══════════════════════════════════════════════════════ */
function showToast(msg, duration = 3000) {
  const existing = document.getElementById('toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'toast';
  toast.style.cssText = `
    position:fixed;bottom:90px;left:50%;transform:translateX(-50%);
    background:rgba(13,18,33,0.97);border:1px solid rgba(56,189,248,0.3);
    color:var(--text);padding:12px 24px;border-radius:99px;
    font-family:var(--font);font-size:0.88rem;font-weight:600;
    z-index:9999;backdrop-filter:blur(20px);
    box-shadow:0 8px 32px rgba(0,0,0,0.4);
    animation:fadeIn 0.3s ease;
  `;
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), duration);
}

/* ═══════════════════════════════════════════════════════
   UTILITY
═══════════════════════════════════════════════════════ */
function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}