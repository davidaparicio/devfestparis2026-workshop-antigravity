import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addTask, deleteTask, readTasks, updateTask } from '../src/tasksStore.js';

describe('tasksStore', () => {
  let tempDir;
  let tasksFile;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'todo-store-'));
    tasksFile = join(tempDir, 'tasks.json');
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('retourne un tableau vide si tasks.json n existe pas encore', async () => {
    const tasks = await readTasks(tasksFile);
    assert.deepEqual(tasks, []);
  });

  it('ajoute et persiste une tâche dans tasks.json', async () => {
    const created = await addTask(tasksFile, '  Acheter du pain  ');
    assert.equal(created.title, 'Acheter du pain');
    assert.equal(created.done, false);
    assert.ok(created.id);
    assert.ok(created.createdAt);

    const raw = JSON.parse(await readFile(tasksFile, 'utf-8'));
    assert.equal(raw.length, 1);
    assert.equal(raw[0].title, 'Acheter du pain');
    assert.equal(raw[0].done, false);
  });

  it('lance une erreur si le titre est vide ou composé uniquement d espaces', async () => {
    await assert.rejects(
      async () => addTask(tasksFile, ''),
      { message: 'Le titre de la tâche est requis.' }
    );
    await assert.rejects(
      async () => addTask(tasksFile, '   '),
      { message: 'Le titre de la tâche est requis.' }
    );
    await assert.rejects(
      async () => addTask(tasksFile, null),
      { message: 'Le titre de la tâche est requis.' }
    );
  });

  it('normalise done à false pour les tâches existantes sans cette propriété', async () => {
    await writeFile(
      tasksFile,
      JSON.stringify([{ id: 'legacy-1', title: 'Ancienne tâche', createdAt: '2026-01-01T00:00:00.000Z' }]),
      'utf-8'
    );

    const tasks = await readTasks(tasksFile);
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].done, false);
  });

  it('met à jour l état done d une tâche et retourne null si introuvable', async () => {
    const created = await addTask(tasksFile, 'Faire les courses');

    const markedDone = await updateTask(tasksFile, created.id, { done: true });
    assert.equal(markedDone.done, true);

    const afterDone = await readTasks(tasksFile);
    assert.equal(afterDone[0].done, true);

    const markedTodo = await updateTask(tasksFile, created.id, { done: false });
    assert.equal(markedTodo.done, false);

    const missing = await updateTask(tasksFile, 'id-inexistant', { done: true });
    assert.equal(missing, null);
  });

  it('supprime une tâche existante et retourne false si introuvable', async () => {
    const first = await addTask(tasksFile, 'Tâche 1');
    const second = await addTask(tasksFile, 'Tâche 2');

    const deleted = await deleteTask(tasksFile, first.id);
    assert.equal(deleted, true);

    const remaining = await readTasks(tasksFile);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, second.id);

    const missing = await deleteTask(tasksFile, 'id-inexistant');
    assert.equal(missing, false);
  });

  it('retourne un tableau vide si le contenu JSON n est pas un tableau', async () => {
    await writeFile(tasksFile, JSON.stringify({ message: 'pas un tableau' }), 'utf-8');
    const tasks = await readTasks(tasksFile);
    assert.deepEqual(tasks, []);
  });

  it('propage l erreur si le fichier tasks.json contient du JSON invalide', async () => {
    await writeFile(tasksFile, '{ json invalide', 'utf-8');
    await assert.rejects(async () => readTasks(tasksFile), SyntaxError);
  });
});
