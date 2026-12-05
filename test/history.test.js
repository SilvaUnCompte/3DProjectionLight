import { test } from 'node:test';
import assert from 'node:assert/strict';
import { History } from '../src/ui/history.js';

test('undo and redo restore the recorded settings', () => {
  const settings = { a: 1, b: 'x' };
  let applied = 0;
  const history = new History(settings, () => applied++);
  settings.a = 2;
  history.record();
  settings.b = 'y';
  history.record();
  history.record(); // Nothing changed: no extra step.

  history.undo();
  assert.deepEqual(settings, { a: 2, b: 'x' });
  history.undo();
  assert.deepEqual(settings, { a: 1, b: 'x' });
  history.undo(); // Nothing left to undo.
  assert.deepEqual(settings, { a: 1, b: 'x' });
  history.redo();
  assert.deepEqual(settings, { a: 2, b: 'x' });
  assert.equal(applied, 3);

  settings.a = 5;
  history.record();
  history.redo(); // A new change drops the redo steps.
  assert.deepEqual(settings, { a: 5, b: 'x' });
});
