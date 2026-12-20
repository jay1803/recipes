import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preparationSteps, preparationMethods } from '../src/lib/preparations.ts';

test('shared steps fill each recipe\'s own parameters and escape them as text', () => {
  preparationMethods.__test = { reference: 'x.html', steps: ['先切片，再抓匀<b>{flavour}</b>。'] };
  try {
    assert.deepEqual(preparationSteps('__test', { flavour: '生抽' }), ['先切片，再抓匀<b>生抽</b>。']);
    assert.deepEqual(preparationSteps('__test', { flavour: '盐 & <胡椒>' }), ['先切片，再抓匀<b>盐 &amp; &lt;胡椒&gt;</b>。']);
  } finally {
    delete preparationMethods.__test;
  }
});

test('unknown methods and missing or extra parameters fail the build instead of producing empty steps', () => {
  preparationMethods.__test = { reference: 'x.html', steps: ['抓匀{flavour}。'] };
  try {
    assert.throws(() => preparationSteps('missing', {}));
    assert.throws(() => preparationSteps('__test', {}));
    assert.throws(() => preparationSteps('__test', { flavour: '盐', extra: '油' }));
  } finally {
    delete preparationMethods.__test;
  }
});

test('every shared method in steps.json has a technique page reference', () => {
  for (const [name, method] of Object.entries(preparationMethods)) {
    assert.match(method.reference, /^[a-z-]+\.html#[a-z-]+$/, name);
    assert.ok(method.steps.length > 0, name);
  }
});
