'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { createAIManager } = require('../electron/ai/aiManager.cjs');
const { createKnowledgeController } = require('../electron/knowledge/knowledgeController.cjs');

const handlers = new Map();
const sender = {};
let fixtureDirectory;
let manager;
let selectedProject;

before(async () => {
  fixtureDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'echo-answer-modes-'));
  const aiManager = createAIManager({
    store: {
      getActiveProfile: async () => ({
        provider: 'custom',
        baseUrl: 'http://127.0.0.1:1/v1',
        model: 'test-model'
      })
    }
  });
  ({ manager } = createKnowledgeController({
    app: { isReady: () => true, getPath: () => fixtureDirectory },
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    dialog: {},
    aiManager,
    isTrustedRenderer: (candidate) => candidate === sender
  }));

  for (const [name, text] of [
    ['Atlas', 'Dependency injection in Atlas uses constructor parameters and AtlasWiring.'],
    ['Boreal', 'Dependency injection in Boreal uses a registry called BorealRegistry.']
  ]) {
    const project = await manager.createProject({ name });
    const file = path.join(fixtureDirectory, `${name}.md`);
    await fs.writeFile(file, text);
    const { imported, failed } = await manager.importFiles(project.id, [file]);
    assert.deepEqual(failed, []);
    assert.equal(imported[0].status, 'indexed');
    if (name === 'Atlas') selectedProject = project;
  }
});

after(async () => {
  if (fixtureDirectory) {
    assert.equal(path.dirname(path.resolve(fixtureDirectory)), path.resolve(os.tmpdir()));
    await fs.rm(fixtureDirectory, { recursive: true, force: true });
  }
});

function ask(input) {
  return handlers.get('echo:knowledge:ask')({ sender }, input);
}

function mockProvider(t) {
  return t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: 'A fixture answer.' } }]
  }));
}

function prompts(provider) {
  assert.equal(provider.mock.callCount(), 1);
  const [, request] = provider.mock.calls[0].arguments;
  const [system, user] = JSON.parse(request.body).messages;
  return [system.content, user.content];
}

test('general interview questions skip search even when indexed text matches', async (t) => {
  const provider = mockProvider(t);
  const search = t.mock.method(manager, 'search');
  const result = await ask({ mode: 'interview', question: 'What is dependency injection?' });
  const [system, user] = prompts(provider);

  assert.equal(search.mock.callCount(), 0);
  assert.match(system, /general technical questions.*illustrative example/i);
  assert.match(user, /What is dependency injection\?/);
  assert.doesNotMatch(user, /AtlasWiring|BorealRegistry/);
  assert.deepEqual(result.sources, []);
  assert.equal(result.retrieval, null);
});

test('Documents answers send only the selected project’s passages', async (t) => {
  const provider = mockProvider(t);
  const result = await ask({
    mode: 'documents',
    projectId: selectedProject.id,
    question: 'How does dependency injection work?'
  });
  const [system, user] = prompts(provider);

  assert.match(system, /source passages only/);
  assert.match(user, /AtlasWiring/);
  assert.doesNotMatch(user, /BorealRegistry/);
  assert.deepEqual(result.sources.map(({ projectId }) => projectId), [selectedProject.id]);
  assert.equal(result.retrieval.projectId, selectedProject.id);
});

test('project interview answers use the selected project without inferring the user’s role', async (t) => {
  const provider = mockProvider(t);
  const result = await ask({
    mode: 'interview',
    projectId: selectedProject.id,
    question: 'Why did you use dependency injection in Atlas?'
  });
  const [system, user] = prompts(provider);

  assert.match(system, /State when the passages do not establish.*decision/);
  assert.match(system, /Project facts and earlier assistant answers do not establish the user's role/);
  assert.match(user, /AtlasWiring/);
  assert.doesNotMatch(user, /BorealRegistry/);
  assert.deepEqual(result.sources.map(({ projectId }) => projectId), [selectedProject.id]);
});

test('personal interview questions ask for real experience or offer a labeled outline', async (t) => {
  const provider = mockProvider(t);
  const search = t.mock.method(manager, 'search');
  const result = await ask({
    mode: 'interview',
    question: 'Tell me about a time you handled a disagreement.'
  });
  const [system, user] = prompts(provider);

  assert.equal(search.mock.callCount(), 0);
  assert.match(system, /use only experiences the user explicitly supplied/);
  assert.match(system, /ask for one or give a clearly labeled Situation, Task, Action, Result outline/);
  assert.match(user, /Tell me about a time you handled a disagreement\./);
  assert.deepEqual(result.sources, []);
});

test('Documents mode refuses absent or invalid scope and returns a local answer for no matches', async (t) => {
  const provider = mockProvider(t);
  const search = t.mock.method(manager, 'search');
  const question = 'Zygomaticolithography';

  await assert.rejects(ask({ mode: 'documents', question }), /Select a project/);
  await assert.rejects(ask({ mode: 'any', question }), /Choose Documents or Interview/);
  await assert.rejects(ask({ mode: 'documents', question, projectId: {} }), /Invalid project selection/);
  assert.equal(search.mock.callCount(), 0);

  await assert.rejects(
    ask({ mode: 'interview', question, projectId: 'missing-project' }),
    /Selected project was not found/
  );
  const result = await ask({ mode: 'documents', question, projectId: selectedProject.id });
  assert.equal(provider.mock.callCount(), 0);
  assert.match(result.answer, /couldn’t find supporting passages/);
  assert.deepEqual(result.sources, []);
});
