'use strict';

const STORAGE_KEY = 'campus-compass-v1';
const chatLog = document.querySelector('#chat-log');
const form = document.querySelector('#chat-form');
const input = document.querySelector('#message-input');
const suggestions = document.querySelector('#suggestions');
const charCount = document.querySelector('#char-count');
const clearButton = document.querySelector('#clear-chat');

const initialMessage = "Hi there! I'm Compass. I can help you make a study plan, break a tricky topic into smaller pieces, or find a way to get started when you're feeling stuck.\n\nWhat are you working on today?";
const initialSuggestions = ['Make me a study plan', 'I feel overwhelmed', 'Help me study a topic'];
const topicTips = {
  math: 'For a math-heavy subject, try worked examples: study one solved problem, cover the solution, then solve a similar one from memory. Keep an error log so you can spot patterns.',
  chemistry: 'For chemistry, alternate quick recall of key reactions or definitions with practice problems. Draw mechanisms from memory, then check each step instead of rereading the whole chapter.',
  biology: 'For biology, turn each process into a blank-page diagram. Label it from memory, explain how the pieces connect, and use short self-quizzes to revisit it later.',
  history: 'For history, build a cause-and-effect timeline rather than memorizing isolated dates. Practice explaining why an event happened and what changed afterward.',
  writing: 'For writing, make the first draft intentionally rough. Start with a one-sentence claim, add three supporting points, then revise for clarity in a separate pass.',
  physics: 'For physics, sketch the situation and list knowns before choosing an equation. After solving, check units and whether the answer is physically reasonable.',
  language: 'For language learning, use short daily retrieval: recall words before checking them, then put each one in a sentence. Spaced practice beats one long cram session.',
  general: 'Try active recall: close your notes, write or say what you remember, then check what you missed. Break the topic into small questions and revisit them over a few days.'
};

function freshState() {
  return { messages: [], context: { pending: null, slots: {} }, plan: null };
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return freshState();
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.messages) || !parsed.context || typeof parsed.context !== 'object') {
      throw new Error('Saved conversation has an unexpected format.');
    }
    return {
      messages: parsed.messages.filter(message => message && ['bot', 'user'].includes(message.role) && typeof message.text === 'string').slice(-80),
      context: { pending: parsed.context.pending === 'study-plan' ? 'study-plan' : null, slots: parsed.context.slots && typeof parsed.context.slots === 'object' ? parsed.context.slots : {} },
      plan: parsed.plan && Array.isArray(parsed.plan.days) ? parsed.plan : null
    };
  } catch (error) {
    console.error('Could not restore the saved conversation:', error);
    return freshState();
  }
}

let state = loadState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error('Could not save the conversation:', error);
    announce('Your browser could not save this conversation. You can still keep using the planner, but this chat may not be here next time.');
  }
}

function announce(text) {
  const notice = document.createElement('div');
  notice.className = 'storage-notice';
  notice.textContent = text;
  notice.setAttribute('role', 'status');
  document.querySelector('.chat-card').append(notice);
  window.setTimeout(() => notice.remove(), 6000);
}

function formatTime(timestamp) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp));
}

function addMessage(role, text, plan = null, persist = true) {
  const message = { role, text, time: Date.now(), plan };
  state.messages.push(message);
  state.messages = state.messages.slice(-80);
  renderMessage(message);
  if (persist) saveState();
  chatLog.scrollTop = chatLog.scrollHeight;
}

function renderMessage(message) {
  const row = document.createElement('div');
  row.className = `message-row ${message.role}`;
  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = message.role === 'bot' ? '✳' : '●';
  const bubble = document.createElement('div');
  bubble.className = 'message-bubble';
  bubble.textContent = message.text;
  if (message.role === 'bot' && message.plan) bubble.append(createPlanCard(message.plan));
  const time = document.createElement('span');
  time.className = 'message-time';
  time.textContent = formatTime(message.time || Date.now());
  row.append(avatar, bubble, time);
  chatLog.append(row);
}

function createPlanCard(plan) {
  const card = document.createElement('section');
  card.className = 'plan-card';
  card.setAttribute('aria-label', 'Your study plan');
  const head = document.createElement('div');
  head.className = 'plan-card-head';
  const title = document.createElement('strong');
  title.textContent = `${plan.course} · ${plan.days.length}-day plan`;
  const subtitle = document.createElement('span');
  subtitle.textContent = `Exam ${new Date(`${plan.examDate}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${plan.hours} hours/day`;
  head.append(title, subtitle);
  card.append(head);
  plan.days.forEach(day => {
    const line = document.createElement('div');
    line.className = 'plan-day';
    const label = document.createElement('strong');
    label.textContent = `${new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} — `;
    line.append(label, document.createTextNode(`${day.focus} (${day.minutes} min)`));
    card.append(line);
  });
  const actions = document.createElement('div');
  actions.className = 'plan-actions';
  const download = document.createElement('button');
  download.type = 'button';
  download.textContent = 'Download plan';
  download.addEventListener('click', () => downloadPlan(plan));
  actions.append(download);
  card.append(actions);
  return card;
}

function downloadPlan(plan) {
  const lines = [`${plan.course} study plan`, `Exam date: ${plan.examDate}`, `Study time: ${plan.hours} hour(s) per day`, '', ...plan.days.map(day => `${day.date}: ${day.focus} (${day.minutes} min)`)];
  const file = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = `${plan.course.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-study-plan.txt`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function setSuggestions(items) {
  suggestions.replaceChildren();
  items.forEach(text => {
    const button = document.createElement('button');
    button.className = 'suggestion-chip';
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', () => {
      input.value = text;
      form.requestSubmit();
    });
    suggestions.append(button);
  });
}

function dayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseDate(text) {
  const today = dayStart(new Date());
  const normalized = text.toLowerCase();
  let date = null;
  const iso = normalized.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  const monthDay = normalized.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:,?\s+(20\d{2}))?\b/i);
  const relative = normalized.match(/\b(?:in|within)\s+(\d{1,3})\s+days?\b/);
  if (iso) {
    date = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (date.getFullYear() !== Number(iso[1]) || date.getMonth() !== Number(iso[2]) - 1 || date.getDate() !== Number(iso[3])) return { error: 'That date is not on the calendar. Try a date like Dec 20 or 2026-12-20.' };
  } else if (monthDay) {
    const month = new Date(`${monthDay[1]} 1, 2000`).getMonth();
    const year = monthDay[3] ? Number(monthDay[3]) : today.getFullYear();
    date = new Date(year, month, Number(monthDay[2]));
    if (date.getMonth() !== month || date.getDate() !== Number(monthDay[2])) return { error: 'That date is not on the calendar. Try a date like Dec 20 or 2026-12-20.' };
    if (!monthDay[3] && date < today) date.setFullYear(year + 1);
  } else if (relative) {
    date = new Date(today);
    date.setDate(date.getDate() + Number(relative[1]));
  } else if (/\btomorrow\b/.test(normalized)) {
    date = new Date(today);
    date.setDate(date.getDate() + 1);
  } else if (/\bin\s+a\s+week\b|\bnext week\b/.test(normalized)) {
    date = new Date(today);
    date.setDate(date.getDate() + 7);
  }
  if (!date) return { value: null };
  const days = Math.round((date - today) / 86400000);
  if (days < 1) return { error: 'That exam date has passed or is today. What future date should I plan around?' };
  if (days > 365) return { error: 'I can plan up to a year ahead. What exam date within the next 365 days should I use?' };
  return { value: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, days };
}

function extractEntities(text) {
  const entities = {};
  const date = parseDate(text);
  if (date.error) entities.dateError = date.error;
  if (date.value) entities.examDate = date.value;
  const hours = text.match(/\b(\d{1,2}(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i);
  if (hours) {
    const amount = Number(hours[1]);
    if (amount < 0.5 || amount > 16) entities.hoursError = 'Daily study time needs to be between 0.5 and 16 hours. How many hours can you realistically set aside?';
    else entities.hours = amount;
  }
  const coursePattern = text.match(/\b(?:for|about|subject(?:\s+is)?|class(?:\s+is)?)\s+(.+?)(?=\s+(?:exam|test|final|midterm)\b|,|\s+(?:in|within|on)\s+\d|\s+\d+(?:\.\d+)?\s*(?:hours?|hrs?|h)\b|$)/i);
  if (coursePattern) {
    const course = coursePattern[1].replace(/\b(my|the)\b/gi, '').trim().replace(/\s+/g, ' ');
    if (course && course.length <= 50 && !/^(a study|study plan|help)$/i.test(course)) entities.course = course;
  }
  return entities;
}

function detectIntent(text) {
  const value = text.toLowerCase();
  if (/\b(hi|hello|hey|good morning|good afternoon)\b/.test(value) && value.length < 45) return 'greeting';
  if (/\b(plan|schedule|timetable|study plan|exam prep|prepare for|preparation)\b/.test(value)) return 'study-plan';
  if (/\b(change|update|adjust)\b.*\b(hours?|time)\b/.test(value)) return 'change-hours';
  if (/\b(overwhelm|stressed|stress|anxious|procrastinat|can't start|cannot start|too much|burned out|burnt out)\b/.test(value)) return 'overwhelmed';
  if (/\b(study|explain|remember|revise|revision|understand|learn|topic|subject|practice|tips)\b/.test(value)) return 'study-help';
  if (/\b(clear|reset|start over|new chat)\b/.test(value)) return 'reset';
  if (/\b(help|what can you do|options)\b/.test(value)) return 'help';
  return 'unknown';
}

function updateSlots(text) {
  const found = extractEntities(text);
  if (found.dateError) return { error: found.dateError };
  if (found.hoursError) return { error: found.hoursError };
  if (found.course) state.context.slots.course = found.course;
  if (found.examDate) state.context.slots.examDate = found.examDate;
  if (found.hours) state.context.slots.hours = found.hours;
  if (!state.context.slots.course && text.trim().length <= 50 && !/\d/.test(text) && !/\b(hours?|hrs?|days?|tomorrow|week|exam|plan|study|help|please|yes|no)\b/i.test(text)) {
    state.context.slots.course = text.trim().replace(/\s+/g, ' ');
  }
  return { error: null };
}

function nextMissingSlot() {
  const slots = state.context.slots;
  if (!slots.course) return 'course';
  if (!slots.examDate) return 'date';
  if (!slots.hours) return 'hours';
  return null;
}

function promptForSlot(slot) {
  if (slot === 'course') return "Sure — let's make a realistic plan. What subject or course is the exam for?";
  if (slot === 'date') return `Got it: ${state.context.slots.course}. When is the exam? A date like “Dec 20” or “in 12 days” works.`;
  return 'How many hours a day can you realistically study?';
}

function buildPlan(slots) {
  const today = dayStart(new Date());
  const exam = new Date(`${slots.examDate}T12:00:00`);
  const daysUntil = Math.round((dayStart(exam) - today) / 86400000);
  const count = Math.min(daysUntil, 14);
  const minutesPerDay = Math.round(Number(slots.hours) * 60);
  const course = slots.course;
  const focus = daysUntil === 1
    ? ['Light review of key ideas; pack what you need and get a full night of sleep.']
    : [
      `List the main ${course} topics; do a 20-minute diagnostic to find the gaps.`,
      'Review the two topics that felt hardest; make a short recall sheet from memory.',
      'Work through practice questions without notes; check and log mistakes.',
      'Revisit missed questions and explain the key ideas out loud.',
      'Practice a mixed set under light time pressure; mark anything uncertain.',
      'Review weak spots in short blocks; take a proper break between them.',
      'Do a closed-book recall check, then correct gaps using your notes.',
      'Try an exam-style section and write down what to revisit.',
      'Focus on the highest-value topics; teach one concept as if to a friend.',
      'Use practice questions to test recall; add tricky ideas to a quick review list.',
      'Rework missed questions and revisit only the parts that still feel unclear.',
      'Do a final mixed review; avoid adding lots of new material.',
      'Light recall and an early finish: protect your sleep before the exam.'
    ];
  const days = [];
  for (let index = 0; index < count; index += 1) {
    const date = new Date(today);
    date.setDate(date.getDate() + index);
    days.push({
      date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
      focus: daysUntil > 14 && index === 13 ? 'Keep rotating through remaining topics; reserve the final day for a light review.' : focus[Math.min(index, focus.length - 1)],
      minutes: index === count - 1 ? Math.max(20, Math.round(minutesPerDay * 0.6)) : minutesPerDay
    });
  }
  return { course, examDate: slots.examDate, hours: slots.hours, days };
}

function completePlan() {
  const plan = buildPlan(state.context.slots);
  state.plan = plan;
  state.context.pending = null;
  const dayCount = Math.round((dayStart(new Date(`${plan.examDate}T12:00:00`)) - dayStart(new Date())) / 86400000);
  const note = dayCount > 14 ? `I mapped the next 14 days so it stays readable. Keep cycling through topics after that, and use the final day for a lighter review.` : 'I kept the day before your exam lighter, so you have room to review and rest.';
  addMessage('bot', `Here’s a starting plan for ${plan.course}, based on ${plan.hours} hour(s) a day. ${note} You can download it below and adjust any session to fit your week.`, plan);
  setSuggestions(['Change my study hours', 'Help me with a topic', 'Start a new chat']);
}

function reply(text) {
  const intent = detectIntent(text);
  if (state.context.pending === 'study-plan') {
    const result = updateSlots(text);
    if (result.error) {
      addMessage('bot', result.error);
      setSuggestions(['Tomorrow', 'In 7 days']);
      return;
    }
    const missing = nextMissingSlot();
    if (missing) {
      addMessage('bot', promptForSlot(missing));
      setSuggestions(missing === 'course' ? ['Biology', 'Calculus'] : missing === 'date' ? ['Tomorrow', 'In 7 days'] : ['1 hour a day', '2 hours a day']);
      return;
    }
    completePlan();
    return;
  }
  if (intent === 'greeting') {
    addMessage('bot', 'Hey! What would make today feel a little easier — a study plan, a topic breakdown, or a way to get started?');
    setSuggestions(initialSuggestions);
    return;
  }
  if (intent === 'change-hours' && state.plan) {
    state.context.slots = { course: state.plan.course, examDate: state.plan.examDate };
    state.context.pending = 'study-plan';
    addMessage('bot', promptForSlot('hours'));
    setSuggestions(['1 hour a day', '2 hours a day']);
    return;
  }
  if (intent === 'study-plan') {
    state.context.slots = {};
    const result = updateSlots(text);
    if (result.error) {
      addMessage('bot', result.error);
      state.context.pending = 'study-plan';
      setSuggestions(['Tomorrow', 'In 7 days']);
      return;
    }
    state.context.pending = 'study-plan';
    const missing = nextMissingSlot();
    if (missing) {
      addMessage('bot', promptForSlot(missing));
      setSuggestions(missing === 'course' ? ['Biology', 'Calculus'] : missing === 'date' ? ['Tomorrow', 'In 7 days'] : ['1 hour a day', '2 hours a day']);
    } else completePlan();
    return;
  }
  if (intent === 'overwhelmed') {
    addMessage('bot', "That sounds like a lot to carry. You don't have to solve everything at once. Try this: pick one small task you can finish in 10 minutes, put distractions away, and stop when the timer ends. A short reset or a glass of water counts, too.\n\nWant me to turn an exam deadline into a few manageable steps?");
    setSuggestions(['Make me a study plan', 'Help me study a topic']);
    return;
  }
  if (intent === 'study-help') {
    const value = text.toLowerCase();
    const key = Object.keys(topicTips).find(subject => subject !== 'general' && value.includes(subject));
    addMessage('bot', key ? topicTips[key] : topicTips.general);
    setSuggestions(['Make me a study plan', 'I feel overwhelmed']);
    return;
  }
  if (intent === 'reset') {
    resetChat();
    return;
  }
  if (intent === 'help') {
    addMessage('bot', 'I can help you build a study schedule around your subject, exam date, and available hours; share study techniques for a topic; or make an overwhelming task feel smaller. Try “Make me a study plan” to get started.');
    setSuggestions(initialSuggestions);
    return;
  }
  addMessage('bot', 'I’m not sure I caught that yet. I’m best at building exam study plans, sharing topic-specific study techniques, and helping break down a stressful study task. What would you like to work on?');
  setSuggestions(initialSuggestions);
}

function resetChat() {
  state = freshState();
  chatLog.replaceChildren();
  addMessage('bot', initialMessage);
  setSuggestions(initialSuggestions);
  saveState();
  input.focus();
}

function submitMessage(text) {
  const value = text.trim();
  if (!value) return;
  addMessage('user', value);
  input.value = '';
  charCount.textContent = '0 / 500';
  reply(value);
  input.focus();
}

function renderSavedMessages() {
  if (!state.messages.length) {
    addMessage('bot', initialMessage, null, false);
    state.messages[0].time = Date.now();
    setSuggestions(initialSuggestions);
    saveState();
    return;
  }
  state.messages.forEach(renderMessage);
  if (state.context.pending === 'study-plan') {
    const missing = nextMissingSlot();
    setSuggestions(missing === 'course' ? ['Biology', 'Calculus'] : missing === 'date' ? ['Tomorrow', 'In 7 days'] : ['1 hour a day', '2 hours a day']);
  } else if (state.plan) setSuggestions(['Change my study hours', 'Help me with a topic', 'Start a new chat']);
  else setSuggestions(initialSuggestions);
  chatLog.scrollTop = chatLog.scrollHeight;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  submitMessage(input.value);
});
input.addEventListener('input', () => { charCount.textContent = `${input.value.length} / 500`; });
clearButton.addEventListener('click', resetChat);
renderSavedMessages();
