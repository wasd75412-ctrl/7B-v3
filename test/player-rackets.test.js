import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MAX_PLAYER_RACKETS,
  RACKET_BRAND_OTHER,
  RACKET_BRANDS,
  applyPlayerRackets,
  formatPlayerRacket,
  normalizePlayerRacket,
  normalizePlayerRackets,
  normalizeRacketTension,
  parseLegacyRacketName,
  playerRacketSearchText,
  playerRacketSummary
} from '../src/player-rackets.js';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');

test('parses legacy racket names into brand and model',()=>{
  assert.deepEqual(parseLegacyRacketName('YONEX ArcSaber 11PRO'),{brand:'Yonex',brandOther:'',model:'ArcSaber 11PRO'});
  assert.deepEqual(parseLegacyRacketName('Victor Thruster'),{brand:'Victor',brandOther:'',model:'Thruster'});
  assert.equal(parseLegacyRacketName('神秘球拍').brand,'');
  assert.equal(parseLegacyRacketName('神秘球拍').model,'神秘球拍');
  assert.equal(formatPlayerRacket(parseLegacyRacketName('神秘球拍')),'神秘球拍');
});

test('migrates the old main and backup racket fields',()=>{
  const rackets=normalizePlayerRackets({
    racket:'YONEX ArcSaber 11PRO',
    racketTension:'26lbs',
    racketString:'YONEX EXBOLT 65',
    backupRacket:'YONEX ArcSaber 7TOUR',
    backupTension:'26lbs',
    backupString:'YONEX EXBOLT 65'
  });
  assert.equal(rackets.length,2);
  assert.equal(rackets[0].brand,'Yonex');
  assert.equal(rackets[0].model,'ArcSaber 11PRO');
  assert.equal(rackets[0].tension,'26');
  assert.equal(formatPlayerRacket(rackets[0]),'Yonex ArcSaber 11PRO · YONEX EXBOLT 65 · 26lbs');
  assert.equal(playerRacketSummary({rackets}),'Yonex ArcSaber 11PRO · YONEX EXBOLT 65 · 26lbs');
});

test('keeps more than two rackets and writes legacy fields from the first two',()=>{
  const saved=applyPlayerRackets({id:'p1'},[
    {brand:'Yonex',model:'Astrox 100ZZ',string:'BG80',tension:'27'},
    {brand:'Victor',model:'Jetspeed',string:'VS-850',tension:'26'},
    {brand:'Li-Ning',model:'Axforce 80',string:'No.1',tension:'28'}
  ]);
  assert.equal(saved.rackets.length,3);
  assert.equal(saved.racket,'Yonex Astrox 100ZZ');
  assert.equal(saved.backupRacket,'Victor Jetspeed');
  assert.equal(saved.rackets[2].model,'Axforce 80');
  assert.match(playerRacketSearchText(saved),/Axforce 80/);
});

test('normalizes tension to a number and keeps lbs as the display unit',()=>{
  assert.equal(normalizeRacketTension('26lbs'),'26');
  assert.equal(normalizeRacketTension('27.5 磅'),'27.5');
  assert.equal(normalizePlayerRacket({brand:'Yonex',model:'NF-700',tension:'26lbs'}).tension,'26');
});

test('caps the racket list and keeps the common brand options',()=>{
  const rackets=normalizePlayerRackets({
    rackets:Array.from({length:MAX_PLAYER_RACKETS+3},(_,index)=>({brand:'Yonex',model:`R${index}`}))
  });
  assert.equal(rackets.length,MAX_PLAYER_RACKETS);
  assert.deepEqual(RACKET_BRANDS.slice(0,2),['Yonex','Victor']);
  assert.ok(RACKET_BRANDS.includes('Li-Ning'));
});

test('does not drop rackets when only the rackets array is provided',()=>{
  const saved=applyPlayerRackets({id:'p1'},[
    {brand:'Yonex',model:'Astrox 100ZZ',string:'BG80',tension:'27'}
  ]);
  assert.equal(normalizePlayerRackets({rackets:saved.rackets}).length,1);
  assert.equal(saved.rackets[0].model,'Astrox 100ZZ');
});

test('rebuilds the first two rackets when an older client edits the legacy fields',()=>{
  const rackets=normalizePlayerRackets({
    rackets:[
      {brand:'Yonex',model:'ArcSaber 11PRO',tension:'26',string:'EXBOLT 65'},
      {brand:'Yonex',model:'ArcSaber 7TOUR',tension:'26',string:'EXBOLT 65'},
      {brand:'Victor',model:'Auraspeed',tension:'27',string:'VS-69'}
    ],
    racket:'Victor Thruster',
    racketTension:'28lbs',
    racketString:'VS-850',
    backupRacket:'',
    backupTension:'',
    backupString:''
  });
  assert.equal(rackets[0].brand,'Victor');
  assert.equal(rackets[0].model,'Thruster');
  assert.equal(rackets[1].model,'Auraspeed');
});

test('uses an expandable racket editor instead of the old two-slot inputs',()=>{
  assert.match(html,/id="racketEditorList"/);
  assert.match(html,/id="addRacketBtn"/);
  assert.match(html,/id="profileRackets"/);
  assert.match(html,/id="profileRacketPanel"/);
  assert.doesNotMatch(html,/id="profileRacketPanel"[^>]*\sopen/);
  assert.doesNotMatch(html,/id="editRacket"/);
  assert.doesNotMatch(html,/id="editBackupRacket"/);
  assert.doesNotMatch(html,/id="racketEditorPanel"/);
  assert.match(main,/normalizePlayerRackets/);
  assert.match(main,/addRacketBtn/);
  assert.match(main,/RACKET_BRANDS/);
  assert.match(main,/data-racket-save/);
  assert.match(main,/data-racket-remove/);
  assert.match(main,/<span>線種<\/span>[\s\S]*<span>磅數<\/span>/);
});

test('keeps the player save bar in normal flow and expands each racket card',()=>{
  const styles=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
  const actions=styles.match(/\.player-edit-actions\{[^}]+\}/)?.[0]||'';
  assert.match(html,/class="toolbar player-edit-actions"/);
  assert.doesNotMatch(actions,/position:\s*sticky/);
  assert.match(styles,/\.racket-item>summary/);
  assert.match(main,/function renderRacketEditor/);
  assert.match(main,/keepOpen:true/);
});

test('keeps the racket list collapsed until the racket panel is opened',()=>{
  const styles=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
  assert.match(html,/id="profileRacketPanel" class="profile-panel fold-panel"/);
  assert.match(html,/id="profileRacketCount"/);
  assert.match(main,/setRacketPanelOpen\(false\)/);
  assert.match(main,/setRacketPanelOpen\(true\)/);
  assert.match(main,/toggleProfileDetails/);
  assert.match(main,/racket-summary/);
  assert.match(styles,/\.racket-item>summary\{display:block/);
  assert.match(styles,/\.racket-summary\{display:grid/);
});


