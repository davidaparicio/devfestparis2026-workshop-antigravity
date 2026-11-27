import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';

describe('Groupe de routes /api/tasks', () => {
  let tempDir;
  let tasksFile;
  let server;
  let baseUrl;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'todo-tasks-api-'));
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

  describe('GET /api/tasks', () => {
    it('retourne un tableau vide avec le statut 200 quand aucune tâche n existe', async () => {
      const response = await fetch(`${baseUrl}/api/tasks`);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type') || '', /application\/json/);
      const data = await response.json();
      assert.deepEqual(data, []);
    });

    it('retourne la liste des tâches avec statut 200 après ajouts', async () => {
      await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Première tâche' }),
      });
      await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Deuxième tâche' }),
      });

      const response = await fetch(`${baseUrl}/api/tasks`);
      assert.equal(response.status, 200);
      const tasks = await response.json();
      assert.equal(tasks.length, 2);
      assert.equal(tasks[0].title, 'Première tâche');
      assert.equal(tasks[1].title, 'Deuxième tâche');
    });

    it('retourne des objets tâches complets avec id, title, done et createdAt', async () => {
      const postRes = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Vérifier la structure' }),
      });
      const created = await postRes.json();

      const getRes = await fetch(`${baseUrl}/api/tasks`);
      const tasks = await getRes.json();
      const task = tasks.find((t) => t.id === created.id);

      assert.ok(task);
      assert.equal(typeof task.id, 'string');
      assert.equal(task.title, 'Vérifier la structure');
      assert.equal(task.done, false);
      assert.equal(typeof task.createdAt, 'string');
      assert.ok(!Number.isNaN(Date.parse(task.createdAt)));
    });

    it('normalise la propriété done à false pour les tâches héritées sans ce champ', async () => {
      await writeFile(
        tasksFile,
        JSON.stringify([
          { id: 'legacy-id-1', title: 'Tâche ancienne', createdAt: new Date().toISOString() },
        ]),
        'utf-8'
      );

      const response = await fetch(`${baseUrl}/api/tasks`);
      assert.equal(response.status, 200);
      const tasks = await response.json();
      assert.equal(tasks.length, 1);
      assert.equal(tasks[0].id, 'legacy-id-1');
      assert.equal(tasks[0].done, false);
    });

    it('retourne le statut 500 si le fichier tasks.json est corrompu', async () => {
      await writeFile(tasksFile, '{ json non valide', 'utf-8');

      const response = await fetch(`${baseUrl}/api/tasks`);
      assert.equal(response.status, 500);
    });
  });

  describe('POST /api/tasks', () => {
    it('ajoute une tâche valide et retourne le statut 201 avec la tâche créée', async () => {
      const response = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Acheter du café' }),
      });

      assert.equal(response.status, 201);
      assert.match(response.headers.get('content-type') || '', /application\/json/);
      const task = await response.json();
      assert.ok(task.id);
      assert.equal(task.title, 'Acheter du café');
      assert.equal(task.done, false);
      assert.ok(task.createdAt);
    });

    it('nettoie les espaces au début et à la fin du titre', async () => {
      const response = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: '   Ranger le bureau   ' }),
      });

      assert.equal(response.status, 201);
      const task = await response.json();
      assert.equal(task.title, 'Ranger le bureau');
    });

    it('persiste la tâche dans le fichier et est retrouvée par GET', async () => {
      const postRes = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Persistance test' }),
      });
      const created = await postRes.json();

      const fileContent = JSON.parse(await readFile(tasksFile, 'utf-8'));
      assert.equal(fileContent.length, 1);
      assert.equal(fileContent[0].id, created.id);

      const getRes = await fetch(`${baseUrl}/api/tasks`);
      const list = await getRes.json();
      assert.equal(list.length, 1);
      assert.equal(list[0].id, created.id);
    });

    it('refuse un titre vide avec le statut 400 et un message d erreur', async () => {
      const response = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: '' }),
      });

      assert.equal(response.status, 400);
      const body = await response.json();
      assert.deepEqual(body, { error: 'Le titre de la tâche est requis.' });
    });

    it('refuse un titre composé uniquement d espaces avec le statut 400', async () => {
      const response = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: '     ' }),
      });

      assert.equal(response.status, 400);
      const body = await response.json();
      assert.deepEqual(body, { error: 'Le titre de la tâche est requis.' });
    });

    it('refuse un corps de requête sans propriété title avec le statut 400', async () => {
      const response = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      assert.equal(response.status, 400);
      const body = await response.json();
      assert.deepEqual(body, { error: 'Le titre de la tâche est requis.' });
    });

    it('refuse un titre non textuel (nombre, booléen, objet, tableau, null) avec le statut 400', async () => {
      const invalidTitles = [42, true, false, null, { text: 'test' }, ['tâche']];

      for (const title of invalidTitles) {
        const response = await fetch(`${baseUrl}/api/tasks`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title }),
        });

        assert.equal(response.status, 400, `Échec attendu pour title=${JSON.stringify(title)}`);
        const body = await response.json();
        assert.deepEqual(body, { error: 'Le titre de la tâche est requis.' });
      }
    });

    it('retourne le statut 400 si le corps de requête JSON est malformé', async () => {
      const response = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"title": "incomplet...',
      });

      assert.equal(response.status, 400);
    });
  });

  describe('PATCH /api/tasks/:id', () => {
    it('bascule l état done à true et retourne 200 avec la tâche mise à jour', async () => {
      const postRes = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Terminer le projet' }),
      });
      const created = await postRes.json();
      assert.equal(created.done, false);

      const patchRes = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: true }),
      });

      assert.equal(patchRes.status, 200);
      const updated = await patchRes.json();
      assert.equal(updated.id, created.id);
      assert.equal(updated.title, 'Terminer le projet');
      assert.equal(updated.done, true);
      assert.equal(updated.createdAt, created.createdAt);
    });

    it('bascule l état done à false et retourne 200 avec la tâche mise à jour', async () => {
      const postRes = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Tâche à réouvrir' }),
      });
      const created = await postRes.json();

      await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: true }),
      });

      const patchRes = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: false }),
      });

      assert.equal(patchRes.status, 200);
      const updated = await patchRes.json();
      assert.equal(updated.done, false);
    });

    it('persiste l état done dans tasks.json', async () => {
      const postRes = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Persistance PATCH' }),
      });
      const created = await postRes.json();

      await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: true }),
      });

      const getRes = await fetch(`${baseUrl}/api/tasks`);
      const tasks = await getRes.json();
      assert.equal(tasks[0].done, true);
    });

    it('ne modifie pas les autres tâches', async () => {
      const res1 = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Tâche 1' }),
      });
      const task1 = await res1.json();

      const res2 = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Tâche 2' }),
      });
      const task2 = await res2.json();

      await fetch(`${baseUrl}/api/tasks/${task1.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: true }),
      });

      const getRes = await fetch(`${baseUrl}/api/tasks`);
      const tasks = await getRes.json();
      const t1 = tasks.find((t) => t.id === task1.id);
      const t2 = tasks.find((t) => t.id === task2.id);

      assert.equal(t1.done, true);
      assert.equal(t2.done, false);
    });

    it('refuse une requête sans champ done avec le statut 400', async () => {
      const response = await fetch(`${baseUrl}/api/tasks/quelconque`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      assert.equal(response.status, 400);
      const body = await response.json();
      assert.deepEqual(body, { error: 'Le champ "done" doit être un booléen.' });
    });

    it('refuse une valeur done non booléenne avec le statut 400', async () => {
      const invalidValues = ['true', 'false', 1, 0, null, {}, []];

      for (const val of invalidValues) {
        const response = await fetch(`${baseUrl}/api/tasks/quelconque`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ done: val }),
        });

        assert.equal(response.status, 400, `Échec attendu pour done=${JSON.stringify(val)}`);
        const body = await response.json();
        assert.deepEqual(body, { error: 'Le champ "done" doit être un booléen.' });
      }
    });

    it('retourne 404 avec un message d erreur si la tâche est introuvable', async () => {
      const response = await fetch(`${baseUrl}/api/tasks/id-qui-n-existe-pas`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: true }),
      });

      assert.equal(response.status, 404);
      const body = await response.json();
      assert.deepEqual(body, { error: 'Tâche introuvable.' });
    });
  });

  describe('DELETE /api/tasks/:id', () => {
    it('supprime une tâche existante et retourne le statut 204 sans contenu', async () => {
      const postRes = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Tâche éphémère' }),
      });
      const created = await postRes.json();

      const deleteRes = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: 'DELETE',
      });

      assert.equal(deleteRes.status, 204);
      const text = await deleteRes.text();
      assert.equal(text, '');

      const getRes = await fetch(`${baseUrl}/api/tasks`);
      const tasks = await getRes.json();
      assert.deepEqual(tasks, []);
    });

    it('ne supprime que la tâche ciblée lorsqu il y en a plusieurs', async () => {
      const res1 = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Garder 1' }),
      });
      const t1 = await res1.json();

      const res2 = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Supprimer' }),
      });
      const t2 = await res2.json();

      const res3 = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Garder 2' }),
      });
      const t3 = await res3.json();

      const deleteRes = await fetch(`${baseUrl}/api/tasks/${t2.id}`, {
        method: 'DELETE',
      });
      assert.equal(deleteRes.status, 204);

      const getRes = await fetch(`${baseUrl}/api/tasks`);
      const tasks = await getRes.json();
      assert.equal(tasks.length, 2);
      assert.deepEqual(
        tasks.map((t) => t.id),
        [t1.id, t3.id]
      );
    });

    it('retourne 404 avec un message d erreur si la tâche est introuvable', async () => {
      const response = await fetch(`${baseUrl}/api/tasks/id-inexistant`, {
        method: 'DELETE',
      });

      assert.equal(response.status, 404);
      const body = await response.json();
      assert.deepEqual(body, { error: 'Tâche introuvable.' });
    });

    it('retourne 404 lors d une seconde suppression de la même tâche', async () => {
      const postRes = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Suppression double' }),
      });
      const created = await postRes.json();

      const firstDelete = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: 'DELETE',
      });
      assert.equal(firstDelete.status, 204);

      const secondDelete = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: 'DELETE',
      });
      assert.equal(secondDelete.status, 404);
      const body = await secondDelete.json();
      assert.deepEqual(body, { error: 'Tâche introuvable.' });
    });
  });
});
