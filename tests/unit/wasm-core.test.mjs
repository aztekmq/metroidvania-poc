import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {jsFallback} from '../../wasm/core.js';

const wasmPath = fileURLToPath(new URL('../../wasm/echoes_core.wasm', import.meta.url));
const wasmBytes = await readFile(wasmPath);
const {instance} = await WebAssembly.instantiate(wasmBytes, {});
const wasm = instance.exports;
const closeTo = (actual, expected, tolerance = 1e-5) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

test('shipped WASM exports the simulation contract', () => {
  assert.equal(typeof wasm.b, 'function');
  assert.equal(typeof wasm.c, 'function');
  assert.equal(typeof wasm.d, 'function');
  closeTo(wasm.b(0, 1, 1 / 120, 4.2), 0.49);
  closeTo(wasm.c(6.4, -16, 1 / 120), 6.2666667);
  assert.equal(wasm.d(2.2, 1, 2.9), 1);
  assert.equal(wasm.d(2.2, -1, 2.9), 0);
  assert.equal(wasm.d(0, -1, 2.9), 1);
});

test('JavaScript fallback preserves the shipped motion and hit contract', () => {
  closeTo(jsFallback.stepHorizontal(0, 1, 1 / 120, 4.2), 0.49);
  closeTo(jsFallback.stepVertical(6.4, -16, 1 / 120), 6.2666667);
  assert.equal(jsFallback.canHit(2.2, 1, 2.9), true);
  assert.equal(jsFallback.canHit(2.2, -1, 2.9), false);
  // Known backend discrepancy: WASM treats zero distance as a hit while the
  // shipped fallback uses Math.sign(0) and rejects it. Keep this visible.
  assert.equal(jsFallback.canHit(0, -1, 2.9), false);
});
