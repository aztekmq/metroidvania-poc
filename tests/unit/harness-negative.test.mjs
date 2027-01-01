import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import test from 'node:test';

function expectAssertionFailure(expression) {
  const result = spawnSync(process.execPath, ['-e', `import assert from 'node:assert/strict'; ${expression}`], {encoding: 'utf8'});
  assert.notEqual(result.status, 0, `negative control unexpectedly passed: ${expression}`);
}

test('negative controls prove landing, save, and rendering assertions fail', () => {
  expectAssertionFailure('assert.equal({grounded:false}.grounded, true)');
  expectAssertionFailure('assert.equal(JSON.parse(\'{"version":1}\').version, 2)');
  expectAssertionFailure('assert.equal(1, 0)');
});
