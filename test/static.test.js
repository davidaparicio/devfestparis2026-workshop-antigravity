import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';

describe('Groupe de routes statiques et fichiers publics', () => {
  let tempDir;
  let tasksFile;
  let server;
  let baseUrl;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'todo-static-'));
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

  it('GET / sert la page HTML principale avec statut 200', async () => {
    const response = await fetch(`${baseUrl}/`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/html/);
    const html = await response.text();
    assert.match(html, /<title>.*<\/title>/);
    assert.match(html, /Ma liste de tâches/);
  });

  it('GET /index.html sert directement le fichier HTML avec statut 200', async () => {
    const response = await fetch(`${baseUrl}/index.html`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/html/);
    const html = await response.text();
    assert.match(html, /Ma liste de tâches/);
  });

  it('GET /style.css sert la feuille de style avec statut 200 et bon Content-Type', async () => {
    const response = await fetch(`${baseUrl}/style.css`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/css/);
    const css = await response.text();
    assert.ok(css.length > 0);
  });

  it('GET /app.js sert le script client avec statut 200 et bon Content-Type', async () => {
    const response = await fetch(`${baseUrl}/app.js`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /(text|application)\/javascript/);
    const js = await response.text();
    assert.ok(js.length > 0);
  });

  it('GET /fichier-inconnu.xyz retourne 404', async () => {
    const response = await fetch(`${baseUrl}/fichier-inconnu.xyz`);
    assert.equal(response.status, 404);
  });

  it('méthode non gérée PUT sur /api/tasks/:id retourne 404', async () => {
    const response = await fetch(`${baseUrl}/api/tasks/123`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Non supporté' }),
    });
    assert.equal(response.status, 404);
  });
});
