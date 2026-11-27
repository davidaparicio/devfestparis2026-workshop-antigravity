const form = document.getElementById('task-form');
const input = document.getElementById('task-title');
const list = document.getElementById('task-list');
const emptyState = document.getElementById('empty-state');
const errorMessage = document.getElementById('error-message');

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = '';
  errorMessage.hidden = true;
}

function renderTasks(tasks) {
  list.innerHTML = '';

  if (tasks.length === 0) {
    emptyState.hidden = false;
    return;
  }

  emptyState.hidden = true;
  for (const task of tasks) {
    const item = document.createElement('li');
    item.className = 'task-item';
    item.textContent = task.title;
    list.appendChild(item);
  }
}

async function loadTasks() {
  try {
    clearError();
    const response = await fetch('/api/tasks');
    if (!response.ok) {
      throw new Error('Impossible de charger les tâches.');
    }
    const tasks = await response.json();
    renderTasks(tasks);
  } catch (error) {
    showError(error.message);
  }
}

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
