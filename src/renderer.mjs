import {
  STATUSES, copyTaskToDay, createTask, cycleStatus, dateKey, indent, insertChild,
  localDate, migrateTasks, moveTask, outdent, parseTitle, prioritize, rowsForDay, setStatus,
  searchTasks, shiftDay, shiftMonth,
} from './tasks.mjs';

const $ = (id) => document.getElementById(id);
const desktop = window.todoodle;
const isMac = desktop.platform === 'darwin';
const modifier = isMac ? '⌘' : 'Ctrl+';
const workspace = $('workspace');
const sortButton = $('sort-tasks');
const list = $('task-list');
const draftRow = $('draft-row');
const composer = $('composer');
const addTask = $('add-task');
const input = $('new-task');
const feedback = $('task-feedback');
const calendar = $('calendar-dialog');
const calendarDays = $('calendar-days');
const details = $('details-dialog');
const detailsForm = $('details-form');
const notes = $('edit-notes');
const deleteDialog = $('delete-dialog');
const shortcuts = $('shortcuts-dialog');
const search = $('search-dialog');
const searchInput = $('search-input');
const searchResults = $('search-results');
const openTasks = $('open-tasks-dialog');
const openTasksResults = $('open-tasks-results');
const appearance = $('appearance');
const appearanceError = $('appearance-error');

const dayHeading = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric' });
const windowDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const monthHeading = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const resultDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const draftsByDay = new Map();
const vimDirections = { h: 'arrowleft', j: 'arrowdown', k: 'arrowup', l: 'arrowright' };
const sortLabels = { az: 'A–Z', za: 'Z–A', manual: 'Manual' };
const sortModes = Object.keys(sortLabels);

let tasks = [];
let today = dateKey();
let day = today;
let rows = [];
let selectedId = null;
let draft = null;
let sortMode = 'az';
let feedbackTimeout;
let calendarFocus = day;
let editingId = null;
let deletingId = null;
let saveVersion = 0;

if (isMac) document.body.classList.add('mac');
for (const key of document.querySelectorAll('[data-mod]')) key.textContent = modifier + key.dataset.mod;
$('open-calendar').title = `Open calendar (${modifier}K)`;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  const use = document.createElementNS(namespace, 'use');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#${name}`);
  svg.append(use);
  return svg;
}

function findRow(id = selectedId) {
  return rows.find((row) => row.task.id === id);
}

function selectRow(id, focus = false) {
  if (selectedId !== id) {
    const previous = document.getElementById(`task-${selectedId}`);
    if (previous) {
      previous.classList.remove('selected');
      previous.tabIndex = -1;
    }
    selectedId = id;
  }
  const current = document.getElementById(`task-${selectedId}`);
  if (!current) return;
  current.classList.add('selected');
  current.tabIndex = 0;
  if (focus) current.focus();
}

function focusList() {
  if (selectedId) selectRow(selectedId, true);
  else if (draft) input.focus();
  else addTask.focus();
}

function renderDay() {
  const date = localDate(day);
  const label = date.getFullYear() === localDate(today).getFullYear() ? windowDate : fullDate;
  $('day-heading').textContent = label.format(date);
  $('open-calendar').setAttribute('aria-label', `Open calendar, ${label.format(date)}`);
}

function isCalendarDate(key) {
  const year = localDate(key).getFullYear();
  return year >= 1 && year <= 9999;
}

function taskItem({ task, status, depth, completedChildren }) {
  const item = element('li');
  const row = element('div', 'task-line task-row');
  row.style.setProperty('--depth', Math.min(10, depth));
  row.id = `task-${task.id}`;
  row.dataset.id = task.id;
  row.dataset.status = status;
  row.tabIndex = -1;
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', `${task.title}, ${STATUSES[status].label}${task.priority ? ', priority' : ''}`);

  const toggle = element('button', 'status-button', status === 'doing' ? STATUSES.doing.marker : '');
  toggle.type = 'button';
  toggle.tabIndex = -1;
  toggle.dataset.action = 'toggle';
  toggle.title = `${STATUSES[status].label} · ${status === 'done' ? 'Reopen' : 'Complete'} (Space)`;
  toggle.setAttribute('aria-label', status === 'done' ? 'Reopen task' : 'Complete task');
  if (status === 'done') toggle.append(icon('check'));
  row.append(toggle);
  if (task.priority) {
    const priority = element('span', 'priority-badge', '!');
    priority.title = 'Priority (press ! to clear)';
    priority.setAttribute('aria-hidden', 'true');
    row.append(priority);
  }
  row.append(element('span', 'task-title', task.title));

  const metadata = element('span', 'task-meta');
  if (task.notes) {
    const note = element('span', 'task-note');
    note.title = 'Has notes';
    note.setAttribute('aria-label', 'Has notes');
    note.append(icon('note'));
    metadata.append(note);
  }
  if (task.deadline) {
    const deadline = element('time', 'deadline');
    deadline.dateTime = task.deadline;
    deadline.title = `Due ${fullDate.format(localDate(task.deadline))}`;
    deadline.append(icon('calendar'), shortDate.format(localDate(task.deadline)));
    if (task.deadline < today && status !== 'done') deadline.classList.add('overdue');
    metadata.append(deadline);
  }
  if (task.children.length) {
    const progress = element('span', 'child-progress', `${completedChildren}/${task.children.length}`);
    progress.title = `${completedChildren} of ${task.children.length} subtasks complete`;
    metadata.append(progress);
  }
  if (metadata.childElementCount) row.append(metadata);

  const actions = element('span', 'row-actions');
  const addSubtask = element('button', 'icon-button');
  addSubtask.type = 'button';
  addSubtask.tabIndex = -1;
  addSubtask.dataset.action = 'subtask';
  addSubtask.title = 'Add subtask (T)';
  addSubtask.setAttribute('aria-label', `Add subtask to ${task.title}`);
  addSubtask.append(icon('plus'));

  const edit = element('button', 'icon-button');
  edit.type = 'button';
  edit.tabIndex = -1;
  edit.dataset.action = 'edit';
  edit.title = 'Task details (E)';
  edit.setAttribute('aria-label', 'Edit task details');
  edit.append(icon('more'));
  actions.append(addSubtask, edit);
  row.append(actions);
  item.append(row);
  return item;
}

function renderTasks() {
  const inputFocused = document.activeElement === input;
  rows = rowsForDay(tasks, day, sortMode);
  selectedId = findRow()?.task.id ?? rows[0]?.task.id ?? null;

  const fragment = document.createDocumentFragment();
  const branches = new Map();
  const items = new Map();
  const draftParent = draft && findRow(draft.parentId);
  for (const row of rows) {
    const item = taskItem(row);
    items.set(row.task.id, item);
    const container = row.parent ? branches.get(row.parent.id) : fragment;
    container.append(item);
    if (row.task.children.length || row === draftParent) {
      const branch = element('ul', 'subtasks');
      if (row.depth < 10) {
        branch.classList.add('subtask-guide');
        branch.style.setProperty('--depth', row.depth);
      }
      item.append(branch);
      branches.set(row.task.id, branch);
    }
  }
  if (draft) {
    draft.parentId = draftParent?.task.id ?? null;
    const container = draftParent ? branches.get(draftParent.task.id) : fragment;
    const after = items.get(draft.afterId);
    if (after?.parentNode === container) after.after(draftRow);
    else if (draftParent) container.prepend(draftRow);
    else container.append(draftRow);
    composer.style.setProperty('--depth', Math.min(10, draftParent ? draftParent.depth + 1 : 0));
    input.placeholder = draftParent ? 'New subtask…' : 'New task…';
    input.setAttribute('aria-label', draftParent ? `New subtask for ${draftParent.task.title}` : 'New task');
  }
  draftRow.hidden = !draft;
  addTask.hidden = Boolean(draft);
  list.replaceChildren(fragment);
  selectRow(selectedId);
  if (draft && inputFocused) input.focus();
}

function beginDraft(parent = null, after = null) {
  draft = { parentId: parent?.id ?? null, afterId: after?.id ?? null };
  renderTasks();
  input.focus();
}

function setDay(key) {
  if (day === key) return false;
  if (draft && input.value.trim()) draftsByDay.set(day, { draft, text: input.value });

  const pending = draftsByDay.get(key);
  draftsByDay.delete(key);
  day = key;
  feedback.textContent = '';
  selectedId = null;
  draft = pending?.draft ?? null;
  input.value = pending?.text ?? '';
  renderDay();
  return true;
}

function changeDay(key, focus = false) {
  if (setDay(key)) renderTasks();
  if (focus) focusList();
}

function showError(message, retry) {
  $('error-message').textContent = message;
  $('retry-save').hidden = !retry;
  $('error-banner').hidden = false;
}

async function saveTasks() {
  const version = ++saveVersion;
  try {
    await desktop.save(tasks);
    if (version === saveVersion) $('error-banner').hidden = true;
  } catch {
    if (version === saveVersion) showError('Couldn’t save your changes to disk.', true);
  }
}

function updateTasks(focus = true) {
  renderTasks();
  if (focus) focusList();
  void saveTasks();
}

function toggleTask(row) {
  setStatus(row, row.status === 'done' ? 'todo' : 'done');
  updateTasks();
}

function showFeedback(message) {
  clearTimeout(feedbackTimeout);
  feedback.textContent = message;
  feedbackTimeout = setTimeout(() => { feedback.textContent = ''; }, 3500);
}

function cycleSortMode() {
  const mode = sortModes[(sortModes.indexOf(sortMode) + 1) % sortModes.length];
  sortMode = mode;
  sortButton.textContent = `Sort: ${sortLabels[mode]}`;
  renderTasks();
  focusList();
  showFeedback(mode === 'manual' ? 'Manual order: move tasks with Shift+↑/↓ or Shift+K/J.' : `Sorted ${sortLabels[mode]}`);
  void desktop.setSortMode(mode).catch(() => {
    if (sortMode === mode) showFeedback('Couldn’t save your sort preference.');
  });
}

function copyToNextDay(task, scheduledDay) {
  const destination = shiftDay(scheduledDay, 1);
  if (!isCalendarDate(destination)) {
    showFeedback('There is no next day in the calendar.');
    return false;
  }
  const copied = copyTaskToDay(tasks, task, destination);
  const date = dayHeading.format(localDate(destination));
  showFeedback(copied ? `Copied to ${date}.` : `This task was already copied to ${date}.`);
  return copied;
}

function openCalendar() {
  calendarFocus = day;
  renderCalendar();
  calendar.showModal();
  focusCalendarDay();
}

function renderCalendar() {
  const date = localDate(calendarFocus);
  const first = `${calendarFocus.slice(0, 7)}-01`;
  const offset = (localDate(first).getDay() + 6) % 7;
  const scheduledDays = new Set(tasks.map((task) => task.day));
  $('month-title').textContent = monthHeading.format(date);
  $('previous-month').disabled = !isCalendarDate(shiftMonth(calendarFocus, -1));
  $('next-month').disabled = !isCalendarDate(shiftMonth(calendarFocus, 1));

  const fragment = document.createDocumentFragment();
  for (let index = 0; index < 42; index += 1) {
    const key = shiftDay(first, index - offset);
    const current = localDate(key);
    const button = element('button', 'calendar-day', current.getDate());
    const hasTasks = scheduledDays.has(key);
    button.type = 'button';
    button.dataset.day = key;
    button.disabled = !isCalendarDate(key);
    button.tabIndex = key === calendarFocus ? 0 : -1;
    button.setAttribute('aria-label', fullDate.format(current) + (hasTasks ? ', has tasks' : ''));
    button.setAttribute('aria-pressed', String(key === day));
    if (key === today) button.setAttribute('aria-current', 'date');
    if (current.getMonth() !== date.getMonth()) button.classList.add('other-month');
    if (hasTasks) button.classList.add('has-tasks');
    fragment.append(button);
  }
  calendarDays.replaceChildren(fragment);
}

function focusCalendarDay() {
  calendarDays.querySelector('[tabindex="0"]').focus();
}

function chooseCalendarDay(key) {
  calendar.close();
  changeDay(key, true);
}

function selectSearchResult(option) {
  searchResults.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
  if (!option) {
    searchInput.removeAttribute('aria-activedescendant');
    return;
  }
  option.setAttribute('aria-selected', 'true');
  searchInput.setAttribute('aria-activedescendant', option.id);
  option.scrollIntoView({ block: 'nearest' });
}

function renderSearch() {
  const results = searchTasks(tasks, searchInput.value, day);
  const fragment = document.createDocumentFragment();
  for (const [index, result] of results.entries()) {
    const option = element('div', 'search-result');
    option.id = `search-match-${index}`;
    option.dataset.taskId = result.id;
    option.dataset.day = result.day;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');

    const title = element('span', 'search-result-title', result.title);
    if (result.parentTitle) title.append(element('span', 'search-result-parent', result.parentTitle));
    const date = element('time', 'search-result-date', resultDate.format(localDate(result.day)));
    date.dateTime = result.day;
    option.append(title, date);
    fragment.append(option);
  }
  searchResults.replaceChildren(fragment);
  searchResults.hidden = results.length === 0;
  searchInput.setAttribute('aria-expanded', String(results.length > 0));
  $('search-message').textContent = results.length ? ''
    : searchInput.value.trim() ? 'No matching tasks.' : 'Search tasks and subtasks across all days.';
  selectSearchResult(searchResults.firstElementChild);
}

function openSearch() {
  if (!search.open) {
    searchInput.value = '';
    search.showModal();
    renderSearch();
  }
  searchInput.focus();
  searchInput.select();
}

function chooseSearchResult(option) {
  if (!option) return;
  search.close();
  changeDay(option.dataset.day);
  selectRow(option.dataset.taskId, true);
}

function showOpenTasks() {
  const tasksByDay = Map.groupBy(tasks, (task) => task.day);
  const fragment = document.createDocumentFragment();
  for (const scheduledDay of [...tasksByDay.keys()].sort()) {
    for (const { task, parent, status } of rowsForDay(tasksByDay.get(scheduledDay), scheduledDay, sortMode)) {
      if (status === 'done') continue;
      const button = element('button', 'search-result open-task-result');
      button.type = 'button';
      button.dataset.taskId = task.id;
      button.dataset.day = scheduledDay;

      const title = element('span', 'search-result-title', task.title);
      const context = parent ? `${parent.title} · ${STATUSES[status].label}` : STATUSES[status].label;
      title.append(element('span', 'search-result-parent', context));
      const date = element('time', 'search-result-date', resultDate.format(localDate(scheduledDay)));
      date.dateTime = scheduledDay;
      button.append(title, date);
      fragment.append(button);
    }
  }
  $('open-tasks-empty').hidden = Boolean(fragment.firstChild);
  openTasksResults.replaceChildren(fragment);
  openTasks.showModal();
  openTasksResults.firstElementChild?.focus();
}

function editTask(row) {
  const { task } = row;
  editingId = task.id;
  $('edit-title').value = task.title;
  $('edit-title').setCustomValidity('');
  notes.value = task.notes;
  $('edit-deadline').value = task.deadline;
  $('edit-day-field').hidden = Boolean(row.parent);
  $('edit-day').required = !row.parent;
  $('edit-day').value = row.root.day;
  details.showModal();
  $('edit-title').focus();
  $('edit-title').select();
}

function confirmDelete(row) {
  deletingId = row.task.id;
  $('delete-message').textContent = row.task.children.length
    ? `“${row.task.title}” and its subtasks will be removed.`
    : `“${row.task.title}” will be removed.`;
  deleteDialog.returnValue = 'cancel';
  deleteDialog.showModal();
  $('cancel-delete').focus();
}

composer.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!draft) return;
  const { title, status, priority, copy } = parseTitle(input.value);
  if (!title) {
    input.focus();
    return;
  }

  const task = createTask(title, status);
  const parent = findRow(draft.parentId)?.task;
  const siblings = parent ? parent.children : tasks;
  const after = sortMode === 'manual' ? findRow(draft.afterId)?.task : null;
  const afterIndex = siblings.indexOf(after);
  const index = afterIndex !== -1 ? afterIndex + 1
    : parent && sortMode === 'manual' ? 0 : siblings.length;
  if (parent) insertChild(parent, task, index);
  else {
    task.day = day;
    tasks.splice(index, 0, task);
  }
  if (priority) prioritize(task, siblings);
  feedback.textContent = '';
  if (copy) copyToNextDay(task, day);
  selectedId = task.id;
  draft = null;
  input.value = '';
  updateTasks();
});

addTask.addEventListener('click', () => beginDraft());
sortButton.addEventListener('click', cycleSortMode);

list.addEventListener('focusin', (event) => {
  const node = event.target.closest('.task-row');
  if (node) selectRow(node.dataset.id);
});

list.addEventListener('click', (event) => {
  const node = event.target.closest('.task-row');
  if (!node) return;
  selectRow(node.dataset.id, true);
  const action = event.target.closest('button')?.dataset.action;
  const row = findRow();
  if (action === 'toggle') toggleTask(row);
  if (action === 'edit') editTask(row);
  if (action === 'subtask') beginDraft(row.task);
});

detailsForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const row = findRow(editingId);
  const titleField = $('edit-title');
  const { task } = row;
  const { title, status, priority, copy } = titleField.value === task.title
    ? { title: task.title }
    : parseTitle(titleField.value);
  if (!title) {
    titleField.setCustomValidity('Enter a task title.');
    titleField.reportValidity();
    return;
  }

  task.title = title;
  task.notes = notes.value.trim() ? notes.value : '';
  task.deadline = $('edit-deadline').value;
  if (status) setStatus(row, status);
  if (priority) prioritize(task, row.siblings);
  if (!row.parent && task.day !== $('edit-day').value) {
    task.day = $('edit-day').value;
    setDay(task.day);
  }
  feedback.textContent = '';
  if (copy) copyToNextDay(task, row.root.day);
  selectedId = task.id;
  details.close();
  updateTasks();
});

const spelling = $('spelling-dialog');
const spellingForm = $('spelling-form');
const languageList = $('language-list');
const spellingMessage = $('spelling-message');
const applyLanguages = spellingForm.querySelector('button');

function updateLanguageCount() {
  const count = languageList.querySelectorAll(':checked').length;
  $('language-count').textContent = count ? `${count} selected` : 'Select at least one language';
  applyLanguages.disabled = !count;
}

$('open-spelling').addEventListener('click', async () => {
  spellingForm.hidden = true;
  spellingMessage.textContent = isMac
    ? 'macOS detects languages automatically. Choose spelling languages in System Settings → Keyboard → Text Input → Edit → Spelling.'
    : 'Loading languages…';
  spelling.showModal();
  if (isMac) return;

  try {
    const { available, selected } = await desktop.getSpelling();
    if (!available.length) {
      spellingMessage.textContent = 'No spell check languages are available.';
      return;
    }
    const names = new Intl.DisplayNames('en', { type: 'language' });
    const languages = available.map(code => ({ code, name: names.of(code) || code }));
    languages.sort((a, b) => selected.includes(b.code) - selected.includes(a.code)
      || a.name.localeCompare(b.name));
    languageList.replaceChildren(...languages.map(({ code, name }) => {
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = code;
      checkbox.checked = selected.includes(code);
      label.append(checkbox, name);
      return label;
    }));
    spellingMessage.textContent = 'Check all tasks and notes in the selected languages. New dictionaries may need to download.';
    spellingForm.hidden = false;
    languageList.scrollTop = 0;
    updateLanguageCount();
  } catch {
    spellingMessage.textContent = 'Could not load spell check languages. Close and reopen to try again.';
  }
});

languageList.addEventListener('change', updateLanguageCount);
spellingForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  applyLanguages.disabled = true;
  try {
    await desktop.setSpelling(Array.from(languageList.querySelectorAll(':checked'), input => input.value));
    spelling.close();
    notes.focus();
  } catch {
    spellingMessage.textContent = 'Could not apply spell check languages. Please try again.';
    updateLanguageCount();
  }
});

notes.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;

  const { value, selectionStart, selectionEnd } = notes;
  const lineStart = value.slice(0, selectionStart).lastIndexOf('\n') + 1;
  const nextLineBreak = value.indexOf('\n', selectionStart);
  const lineEnd = nextLineBreak === -1 ? value.length : nextLineBreak;
  if (selectionEnd > lineEnd) return;

  const marker = /^([ \t]*)(?:([-+*])|(\d{1,9})([.)]))([ \t]+)(.*)$/.exec(value.slice(lineStart, selectionStart));
  if (!marker) return;

  const [, indent, bullet, number, delimiter, spacing, beforeSelection] = marker;
  const emptyItem = !(beforeSelection + value.slice(selectionEnd, lineEnd)).trim();
  const nextMarker = bullet ?? `${String(Number(number) + 1).padStart(number.length, '0')}${delimiter}`;
  const replacement = emptyItem ? '' : `\n${indent}${nextMarker}${spacing}`;
  const start = emptyItem ? lineStart : selectionStart;
  const end = emptyItem ? lineEnd : selectionEnd;

  event.preventDefault();
  notes.setSelectionRange(start, end);
  // Use Chromium's editing commands so list changes are part of the text undo history.
  const applied = emptyItem ? document.execCommand('delete') : document.execCommand('insertText', false, replacement);
  if (!applied) notes.setRangeText(replacement, start, end, 'end');
});

detailsForm.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || !event.shiftKey || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  if (!event.repeat) detailsForm.requestSubmit();
});

$('edit-title').addEventListener('input', () => $('edit-title').setCustomValidity(''));
$('delete-task').addEventListener('click', () => confirmDelete(findRow(editingId)));
deleteDialog.addEventListener('close', () => {
  if (deleteDialog.returnValue !== 'delete') return;
  const row = findRow(deletingId);
  const { siblings, task } = row;
  siblings.splice(siblings.indexOf(task), 1);
  if (details.open) details.close();
  selectedId = row.parent?.id ?? rows[rows.indexOf(row) - 1]?.task.id ?? null;
  updateTasks();
});

$('open-calendar').addEventListener('click', openCalendar);
$('calendar-today').addEventListener('click', () => chooseCalendarDay(dateKey()));
$('open-shortcuts').addEventListener('click', () => shortcuts.showModal());
$('retry-save').addEventListener('click', saveTasks);

desktop.getAppearance().then((savedAppearance) => {
  appearance.value = savedAppearance;
  appearance.disabled = false;
}).catch(() => {
  appearanceError.textContent = 'Couldn’t load your appearance preference.';
});

appearance.addEventListener('change', async () => {
  const choice = appearance.value;
  appearanceError.textContent = '';
  try {
    await desktop.setAppearance(choice);
  } catch {
    if (appearance.value === choice) appearanceError.textContent = 'Couldn’t save your appearance preference.';
  }
});

for (const [id, delta] of [['previous-month', -1], ['next-month', 1]]) {
  $(id).addEventListener('click', () => {
    calendarFocus = shiftMonth(calendarFocus, delta);
    renderCalendar();
  });
}

calendarDays.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button) chooseCalendarDay(button.dataset.day);
});

calendarDays.addEventListener('keydown', (event) => {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key.toLowerCase();
  const direction = (!event.shiftKey && vimDirections[key]) || key;
  const dayMoves = { arrowleft: -1, arrowright: 1, arrowup: -7, arrowdown: 7 };
  const monthMoves = { pageup: -1, pagedown: 1 };
  let destination;
  if (dayMoves[direction]) destination = shiftDay(calendarFocus, dayMoves[direction]);
  else if (monthMoves[key]) destination = shiftMonth(calendarFocus, monthMoves[key]);
  else return;
  event.preventDefault();
  if (!isCalendarDate(destination)) return;
  calendarFocus = destination;
  renderCalendar();
  focusCalendarDay();
});

calendar.addEventListener('keydown', (event) => {
  if (event.isComposing || event.key.toLowerCase() !== 't' || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  if (event.repeat) return;
  today = dateKey();
  calendarFocus = today;
  renderCalendar();
  focusCalendarDay();
});

searchInput.addEventListener('input', renderSearch);
searchInput.addEventListener('keydown', (event) => {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  const selected = searchResults.querySelector('[aria-selected="true"]');
  switch (event.key) {
    case 'ArrowDown':
      selectSearchResult(selected?.nextElementSibling ?? selected);
      break;
    case 'ArrowUp':
      selectSearchResult(selected?.previousElementSibling ?? selected);
      break;
    case 'Enter':
      if (!event.repeat) chooseSearchResult(selected);
      break;
    default:
      return;
  }
  event.preventDefault();
});
searchResults.addEventListener('click', (event) => {
  chooseSearchResult(event.target.closest('[role="option"]'));
});

openTasksResults.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  openTasks.close();
  changeDay(button.dataset.day);
  selectRow(button.dataset.taskId, true);
});

openTasksResults.addEventListener('keydown', (event) => {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const key = event.key.toLowerCase();
  const direction = vimDirections[key] ?? key;
  if (direction === 'arrowdown') event.target.nextElementSibling?.focus();
  else if (direction === 'arrowup') event.target.previousElementSibling?.focus();
  else return;
  event.preventDefault();
});

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing || workspace.inert) return;
  const key = event.key.toLowerCase();
  const command = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  const appShortcut = command && !event.altKey && !event.shiftKey;
  if (details.open || deleteDialog.open || shortcuts.open || search.open || openTasks.open) return;
  if (appShortcut && key === 'k') {
    event.preventDefault();
    if (event.repeat) return;
    if (calendar.open) calendar.close();
    else openCalendar();
    return;
  }

  if (calendar.open) return;
  if (appShortcut && key === 'f') {
    event.preventDefault();
    if (!event.repeat) openSearch();
    return;
  }

  if (appShortcut && key === 'o') {
    event.preventDefault();
    if (!event.repeat) showOpenTasks();
    return;
  }

  const row = findRow();
  if (appShortcut && key === 'l') {
    event.preventDefault();
    if (row && !event.repeat) {
      cycleStatus(row);
      updateTasks(Boolean(event.target.closest('.task-row')));
    }
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  if (key === 'tab') {
    event.preventDefault();
    if (event.repeat) return;
    if (event.target === input && draft) {
      const parent = findRow(draft.parentId);
      if (parent) beginDraft(parent.parent, parent.task);
      else if (!event.shiftKey) {
        const preceding = draftRow.previousElementSibling?.querySelector(':scope > .task-row');
        if (preceding) beginDraft(findRow(preceding.dataset.id).task);
      }
    } else if (row) {
      const moved = row.parent
        ? outdent(row, findRow(row.parent.id))
        : !event.shiftKey && indent(row, rows);
      if (moved) updateTasks();
    }
    return;
  }

  const direction = (event.target !== input && vimDirections[key]) || key;
  if (row && event.shiftKey && event.target.closest('.task-row') && (direction === 'arrowup' || direction === 'arrowdown')) {
    event.preventDefault();
    if (sortMode === 'manual') {
      if (moveTask(row, direction === 'arrowup' ? -1 : 1, rows)) updateTasks();
    } else if (!event.repeat) {
      showFeedback('Switch to Manual sort to reorder tasks.');
    }
    return;
  }
  if (row && !event.shiftKey && (direction === 'arrowup' || direction === 'arrowdown')) {
    event.preventDefault();
    const offset = direction === 'arrowup' ? -1 : 1;
    const index = Math.max(0, Math.min(rows.length - 1, rows.indexOf(row) + offset));
    selectRow(rows[index].task.id, true);
    return;
  }

  if (!event.shiftKey && (direction === 'arrowleft' || direction === 'arrowright') && (event.target !== input || !input.value)) {
    event.preventDefault();
    const destination = shiftDay(day, direction === 'arrowleft' ? -1 : 1);
    if (isCalendarDate(destination)) changeDay(destination, true);
    return;
  }

  if (event.target === input) {
    if (key === 'enter' && event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) composer.requestSubmit();
    } else if (key === 'escape') {
      event.preventDefault();
      draft = null;
      input.value = '';
      renderTasks();
      focusList();
    }
    return;
  }
  if (key === '?') {
    event.preventDefault();
    shortcuts.showModal();
    return;
  }
  if (key === 's') {
    event.preventDefault();
    if (!event.repeat) cycleSortMode();
    return;
  }
  if (key === 't' && row) {
    event.preventDefault();
    if (!event.repeat) beginDraft(row.task);
    return;
  }
  if (!row || !event.target.closest('.task-row')) {
    if (key === 'enter' && event.target === document.body) {
      event.preventDefault();
      beginDraft();
    }
    return;
  }

  switch (key) {
    case 'enter':
      if (!event.repeat) {
        if (event.shiftKey) beginDraft(row.task);
        else beginDraft(row.parent, row.task);
      }
      break;
    case 'escape':
      if (draft) input.focus();
      else beginDraft();
      break;
    case ' ':
    case 'x':
      if (!event.repeat) toggleTask(row);
      break;
    case '-':
      if (!event.repeat) {
        setStatus(row, 'doing');
        updateTasks();
      }
      break;
    case '!':
      if (event.repeat) break;
      if (row.task.priority) delete row.task.priority;
      else prioritize(row.task, row.siblings);
      updateTasks();
      break;
    case '>':
      if (!event.repeat && copyToNextDay(row.task, row.root.day)) void saveTasks();
      break;
    case 'e':
    case 'f2':
      if (!event.repeat) editTask(row);
      break;
    case 'delete':
    case 'backspace':
      if (!event.repeat) confirmDelete(row);
      break;
    default:
      return;
  }
  event.preventDefault();
});

window.addEventListener('focus', () => {
  const current = dateKey();
  if (today === current || workspace.inert) return;
  today = current;
  const wasFocused = Boolean(document.activeElement.closest('.task-row'));
  renderDay();
  renderTasks();
  if (wasFocused) focusList();
  if (calendar.open) {
    const dayWasFocused = calendarDays.contains(document.activeElement);
    renderCalendar();
    if (dayWasFocused) focusCalendarDay();
  }
});

try {
  [tasks, sortMode] = await Promise.all([desktop.load(), desktop.getSortMode()]);
  migrateTasks(tasks);
  sortButton.textContent = `Sort: ${sortLabels[sortMode]}`;
  renderDay();
  renderTasks();
  workspace.inert = false;
  $('open-calendar').disabled = false;
  sortButton.disabled = false;
  if (rows.length) focusList();
  else beginDraft();
} catch {
  showError('Couldn’t read your saved tasks. The task file was left intact.', false);
}
