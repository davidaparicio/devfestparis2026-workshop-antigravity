import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

/**
 * Lit la liste des tâches depuis le fichier JSON.
 * Retourne un tableau vide si le fichier n'existe pas encore.
 */
export async function readTasks(filePath) {
  try {
    const content = await readFile(filePath, 'utf-8');
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map((task) => ({ ...task, done: Boolean(task.done) }));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

/**
 * Ajoute une nouvelle tâche dans le fichier JSON et la retourne.
 */
export async function addTask(filePath, rawTitle) {
  const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
  if (!title) {
    throw new Error('Le titre de la tâche est requis.');
  }

  const tasks = await readTasks(filePath);
  const task = {
    id: randomUUID(),
    title,
    done: false,
    createdAt: new Date().toISOString(),
  };

  tasks.push(task);
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(tasks, null, 2) + '\n', 'utf-8');

  return task;
}

/**
 * Met à jour l'état d'une tâche par son identifiant dans le fichier JSON.
 * Retourne la tâche mise à jour, ou null si elle est introuvable.
 */
export async function updateTask(filePath, id, { done }) {
  const tasks = await readTasks(filePath);
  const index = tasks.findIndex((task) => task.id === id);

  if (index === -1) {
    return null;
  }

  const updated = { ...tasks[index], done: Boolean(done) };
  tasks[index] = updated;

  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(tasks, null, 2) + '\n', 'utf-8');

  return updated;
}

/**
 * Supprime une tâche par son identifiant dans le fichier JSON.
 * Retourne true si la tâche existait et a été supprimée, false sinon.
 */
export async function deleteTask(filePath, id) {
  const tasks = await readTasks(filePath);
  const nextTasks = tasks.filter((task) => task.id !== id);

  if (nextTasks.length === tasks.length) {
    return false;
  }

  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(nextTasks, null, 2) + '\n', 'utf-8');

  return true;
}
