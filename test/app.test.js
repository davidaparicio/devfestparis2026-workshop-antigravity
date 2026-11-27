import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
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
});

describe('API et serveur Express', () => {
  let tempDir;
  let tasksFile;
  let server;
  let baseUrl;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'todo-api-'));
    tasksFile = join(tempDir, 'tasks.json');
    const app = createApp({ tasksFilePath: tasksFile });

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(tempDir, { recursive: true, force: true });
  });

  it('GET /api/tasks retourne une liste vide au départ', async () => {
    const response = await fetch(`${baseUrl}/api/tasks`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), []);
  });

  it('POST /api/tasks ajoute une tâche puis GET /api/tasks la retourne', async () => {
    const postResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Préparer la démo' }),
    });

    assert.equal(postResponse.status, 201);
    const created = await postResponse.json();
    assert.equal(created.title, 'Préparer la démo');

    const getResponse = await fetch(`${baseUrl}/api/tasks`);
    assert.equal(getResponse.status, 200);
    const tasks = await getResponse.json();
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].title, 'Préparer la démo');
  });

  it('POST /api/tasks refuse un titre vide avec 400', async () => {
    const response = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' }),
    });

    assert.equal(response.status, 400);
    const body = await response.json();
    assert.ok(body.error);
  });

  it('GET / sert la page HTML sans étape de build', async () => {
    const response = await fetch(`${baseUrl}/`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/html/);
    const html = await response.text();
    assert.match(html, /Ma liste de tâches/);
  });

  it('DELETE /api/tasks/:id supprime une tâche existante avec 204', async () => {
    const postResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Tâche à supprimer' }),
    });
    const created = await postResponse.json();

    const deleteResponse = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
      method: 'DELETE',
    });
    assert.equal(deleteResponse.status, 204);

    const getResponse = await fetch(`${baseUrl}/api/tasks`);
    assert.deepEqual(await getResponse.json(), []);
  });

  it('DELETE /api/tasks/:id retourne 404 si la tâche est introuvable', async () => {
    const response = await fetch(`${baseUrl}/api/tasks/inexistant`, {
      method: 'DELETE',
    });

    assert.equal(response.status, 404);
    const body = await response.json();
    assert.ok(body.error);
  });

  it('PATCH /api/tasks/:id bascule l état done et persiste dans tasks.json', async () => {
    const postResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Tester le filtre' }),
    });
    const created = await postResponse.json();
    assert.equal(created.done, false);

    const doneResponse = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done: true }),
    });
    assert.equal(doneResponse.status, 200);
    const doneTask = await doneResponse.json();
    assert.equal(doneTask.done, true);

    const todoResponse = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done: false }),
    });
    assert.equal(todoResponse.status, 200);
    const todoTask = await todoResponse.json();
    assert.equal(todoTask.done, false);

    const getResponse = await fetch(`${baseUrl}/api/tasks`);
    const tasks = await getResponse.json();
    assert.equal(tasks[0].done, false);
  });

  it('PATCH /api/tasks/:id refuse une valeur non booléenne avec 400 et 404 si introuvable', async () => {
    const badResponse = await fetch(`${baseUrl}/api/tasks/quelconque`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done: 'oui' }),
    });
    assert.equal(badResponse.status, 400);

    const missingResponse = await fetch(`${baseUrl}/api/tasks/inexistant`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done: true }),
    });
    assert.equal(missingResponse.status, 404);
  });
});
