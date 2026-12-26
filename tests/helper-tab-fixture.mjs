import assert from 'node:assert/strict';
import {helperBuild} from '../src/helperTab.js';

// The operator can run either export, independently of the test process's env.
export async function waitForTabAnswer(page,open){
  const setting=await page.locator('html').getAttribute('data-helper-build');
  assert.ok(setting==='open'||setting==='closed','Missing published Helper setting');
  const build=helperBuild(setting);
  await page.waitForFunction(value=>localStorage.getItem('china-atlas:helper-tab-v1')===value,
    open?build.helper:build.translate);
}
