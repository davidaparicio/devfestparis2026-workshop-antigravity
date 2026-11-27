import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addTask, deleteTask, readTasks, updateTask } from './tasksStore.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC_DIR = join(__dirname, '..', 'public');
const DEFAULT_TASKS_FILE = join(__dirname, '..', 'tasks.json');

/**
 * Crée et configure l'application Express sans démarrer le serveur HTTP.
 */
export function createApp({ tasksFilePath = DEFAULT_TASKS_FILE } = {}) {
  const app = express();

  app.use(express.json());
  app.use(express.static(DEFAULT_PUBLIC_DIR));

  app.get('/api/tasks', async (_req, res, next) => {
    try {
      const tasks = await readTasks(tasksFilePath);
      res.json(tasks);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/tasks', async (req, res, next) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      if (!title) {
        return res.status(400).json({ error: 'Le titre de la tâche est requis.' });
      }

      const task = await addTask(tasksFilePath, title);
      return res.status(201).json(task);
    } catch (error) {
      return next(error);
    }
  });

  app.patch('/api/tasks/:id', async (req, res, next) => {
    try {
      if (typeof req.body?.done !== 'boolean') {
        return res.status(400).json({ error: 'Le champ "done" doit être un booléen.' });
      }

      const updated = await updateTask(tasksFilePath, req.params.id, {
        done: req.body.done,
      });
      if (!updated) {
        return res.status(404).json({ error: 'Tâche introuvable.' });
      }

      return res.json(updated);
    } catch (error) {
      return next(error);
    }
  });

  app.delete('/api/tasks/:id', async (req, res, next) => {
    try {
      const deleted = await deleteTask(tasksFilePath, req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: 'Tâche introuvable.' });
      }

      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  return app;
}
