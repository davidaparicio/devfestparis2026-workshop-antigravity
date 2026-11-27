import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { addTask, readTasks } from '../src/tasksStore.js';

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
    assert.ok(created.id);
    assert.ok(created.createdAt);

    const raw = JSON.parse(await readFile(tasksFile, 'utf-8'));
    assert.equal(raw.length, 1);
    assert.equal(raw[0].title, 'Acheter du pain');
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
});
