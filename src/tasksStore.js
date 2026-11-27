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
    return Array.isArray(parsed) ? parsed : [];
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
    createdAt: new Date().toISOString(),
  };

  tasks.push(task);
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(tasks, null, 2) + '\n', 'utf-8');

  return task;
}
