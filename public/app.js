const form = document.getElementById('task-form');
const input = document.getElementById('task-title');
const list = document.getElementById('task-list');
const emptyState = document.getElementById('empty-state');
const errorMessage = document.getElementById('error-message');
const filterContainer = document.getElementById('task-filters');
const filterButtons = Array.from(filterContainer.querySelectorAll('.filter-button'));

let allTasks = [];
let currentFilter = 'all';

const EMPTY_MESSAGES = {
  all: 'Aucune tâche pour le moment.',
  todo: 'Aucune tâche à faire.',
  done: 'Aucune tâche faite.',
};

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = '';
  errorMessage.hidden = true;
}

function getFilteredTasks() {
  if (currentFilter === 'todo') {
    return allTasks.filter((task) => !task.done);
  }
  if (currentFilter === 'done') {
    return allTasks.filter((task) => task.done);
  }
  return allTasks;
}

function updateFilterButtons() {
  for (const button of filterButtons) {
    const isActive = button.dataset.filter === currentFilter;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  }
}

function renderTasks() {
  list.innerHTML = '';
  const visibleTasks = getFilteredTasks();

  if (visibleTasks.length === 0) {
    emptyState.textContent = EMPTY_MESSAGES[currentFilter] || EMPTY_MESSAGES.all;
    emptyState.hidden = false;
    return;
  }

  emptyState.hidden = true;
  for (const task of visibleTasks) {
    const item = document.createElement('li');
    item.className = 'task-item';
    if (task.done) {
      item.classList.add('is-done');
    }

    const label = document.createElement('label');
    label.className = 'task-label';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'task-checkbox';
    checkbox.checked = Boolean(task.done);
    checkbox.setAttribute(
      'aria-label',
      task.done ? `Marquer "${task.title}" comme à faire` : `Marquer "${task.title}" comme faite`
    );
    checkbox.addEventListener('change', () => handleToggleTask(task.id, checkbox));

    const titleSpan = document.createElement('span');
    titleSpan.className = 'task-title';
    titleSpan.textContent = task.title;

    label.append(checkbox, titleSpan);

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'delete-button';
    deleteButton.textContent = 'Supprimer';
    deleteButton.setAttribute('aria-label', `Supprimer ${task.title}`);
    deleteButton.addEventListener('click', () => handleDeleteTask(task.id, deleteButton));

    item.append(label, deleteButton);
    list.appendChild(item);
  }
}

async function handleToggleTask(taskId, checkbox) {
  const nextDone = checkbox.checked;
  checkbox.disabled = true;
  try {
    clearError();
    const response = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done: nextDone }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || 'Impossible de mettre à jour la tâche.');
    }

    const updatedTask = await response.json();
    allTasks = allTasks.map((task) => (task.id === taskId ? updatedTask : task));
    renderTasks();
  } catch (error) {
    checkbox.checked = !nextDone;
    checkbox.disabled = false;
    showError(error.message);
  }
}

async function handleDeleteTask(taskId, button) {
  button.disabled = true;
  try {
    clearError();
    const response = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || 'Impossible de supprimer la tâche.');
    }

    await loadTasks();
  } catch (error) {
    button.disabled = false;
    showError(error.message);
  }
}

async function loadTasks() {
  try {
    clearError();
    const response = await fetch('/api/tasks');
    if (!response.ok) {
      throw new Error('Impossible de charger les tâches.');
    }
    allTasks = await response.json();
    renderTasks();
  } catch (error) {
    showError(error.message);
  }
}

filterContainer.addEventListener('click', (event) => {
  const button = event.target.closest('.filter-button');
  if (!button) {
    return;
  }
  const nextFilter = button.dataset.filter;
  if (!nextFilter || nextFilter === currentFilter) {
    return;
  }
  currentFilter = nextFilter;
  updateFilterButtons();
  renderTasks();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = input.value.trim();

  if (!title) {
    showError('Veuillez saisir une tâche.');
    input.focus();
    return;
  }

  try {
    clearError();
    const response = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || "Impossible d'ajouter la tâche.");
    }

    input.value = '';
    await loadTasks();
  } catch (error) {
    showError(error.message);
  }
});

loadTasks();
