import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');

test('the score view no longer has a mirror control',()=>{
  assert.doesNotMatch(html,/courtFlipToggle|鏡像/);
  assert.doesNotMatch(main,/COURT_FLIP_KEY|courtFlipped|toggleCourtFlip|court-flipped/);
  assert.doesNotMatch(css,/courtFlipToggle|court-flipped/);
  assert.match(main,/const displaySides=singles\?\[0\]:t===0\?\[0,1\]:\[1,0\];/);
});
