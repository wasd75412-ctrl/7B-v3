import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arrangeTeamsWithTeammateLimit, balanceLineupSides, consecutiveTeammateGames, applyGenderRemoteToggle, genderGroupingActive, keepGenderGroupingDuringMatch, lineupExceedsTeammateLimit, orientLineupToReference } from '../src/team-rotation.js';

const game=(teamA,teamB)=>({teams:[teamA,teamB]});
const pairs=lineup=>[lineup.slice(0,2).sort().join('|'),lineup.slice(2,4).sort().join('|')];

test('allows teammates to repeat once',()=>{
  const history=[game(['A','B'],['C','D'])];
  assert.equal(consecutiveTeammateGames(history,'A','B'),1);
  assert.equal(lineupExceedsTeammateLimit(['A','B','C','D'],history),false);
});

test('splits teammates before a third consecutive game',()=>{
  const history=[game(['A','B'],['C','D']),game(['A','B'],['C','D'])];
  const lineup=arrangeTeamsWithTeammateLimit(['A','B','C','D'],history,0);
  assert.equal(lineupExceedsTeammateLimit(['A','B','C','D'],history),true);
  assert.equal(pairs(lineup).includes('A|B'),false);
  assert.equal(pairs(lineup).includes('C|D'),false);
});

test('keeps former teammates eligible but prefers a less-used pairing',()=>{
  const history=[
    game(['A','B'],['C','D']),
    game(['A','B'],['C','D']),
    game(['A','C'],['B','D'])
  ];
  const lineup=arrangeTeamsWithTeammateLimit(['A','B','C','D'],history,0);
  assert.equal(consecutiveTeammateGames(history,'A','B'),0);
  assert.equal(lineupExceedsTeammateLimit(lineup,history),false);
  assert.deepEqual(pairs(lineup),['A|D','B|C']);
});

test('ignores games where one teammate was resting',()=>{
  const history=[game(['A','B'],['C','D']),game(['A','E'],['F','G'])];
  assert.equal(consecutiveTeammateGames(history,'A','B'),1);
});

test('prefers the least-used teammate pairing from today',()=>{
  const history=[
    game(['A','B'],['C','D']),
    game(['A','C'],['B','D'])
  ];
  const lineup=arrangeTeamsWithTeammateLimit(['A','B','C','D'],history,0);
  assert.deepEqual(pairs(lineup),['A|D','B|C']);
});

test('randomizes only between pairings with the same repeat count',()=>{
  const history=[game(['A','B'],['C','D'])];
  const first=arrangeTeamsWithTeammateLimit(['A','B','C','D'],history,0);
  const second=arrangeTeamsWithTeammateLimit(['A','B','C','D'],history,1);
  assert.notDeepEqual(pairs(first),pairs(second));
  assert.equal(pairs(first).includes('A|B'),false);
  assert.equal(pairs(second).includes('A|B'),false);
});

test('separates male players when fewer than three men are present',()=>{
  const genderByPlayer={A:'male',B:'male',C:'female',D:'female'};
  const history=[game(['A','C'],['B','D'])];
  const lineup=arrangeTeamsWithTeammateLimit(['A','B','C','D'],history,0,2,{genderByPlayer,malePresentCount:2});
  assert.equal(pairs(lineup).includes('A|B'),false);
});

test('uses the four selected players for the three-men exception',()=>{
  const genderByPlayer={A:'male',B:'male',C:'female',D:'female',E:'male'};
  const lineup=arrangeTeamsWithTeammateLimit(['A','B','C','D'],[],0,2,{genderByPlayer,malePresentCount:3});
  assert.equal(pairs(lineup).includes('A|B'),false);
});

test('uses the original teammate rules when gender grouping is disabled',()=>{
  const genderByPlayer={A:'male',B:'male',C:'female',D:'female'};
  const lineup=arrangeTeamsWithTeammateLimit(['A','B','C','D'],[],0,2,{genderGroupingEnabled:false,genderByPlayer,malePresentCount:2});
  assert.deepEqual(pairs(lineup),['A|B','C|D']);
});

test('gender grouping turns back on after the day it was disabled',()=>{
  assert.equal(genderGroupingActive({},'2026-10-11'),true);
  assert.equal(genderGroupingActive({genderGroupingEnabled:false},'2026-10-11'),true);
  assert.equal(genderGroupingActive({genderGroupingEnabled:false,genderGroupingOffDate:'2026-10-10'},'2026-10-11'),true);
  assert.equal(genderGroupingActive({genderGroupingEnabled:false,genderGroupingOffDate:'2026-10-11'},'2026-10-11'),false);
});

test('keeps gender grouping off when a match snapshot still says it is on',()=>{
  const off={genderGroupingEnabled:false,genderGroupingOffDate:'2026-11-06',target:11};
  const on={genderGroupingEnabled:true,target:11};
  const kept=keepGenderGroupingDuringMatch(off,on,{host:true,matchOpen:true,dateKey:'2026-11-06'});
  assert.equal(genderGroupingActive(kept,'2026-11-06'),false);
  assert.equal(kept.target,11);
  assert.equal(keepGenderGroupingDuringMatch(off,on,{host:true,matchOpen:false,dateKey:'2026-11-06'}).genderGroupingEnabled,true);
  assert.equal(keepGenderGroupingDuringMatch(on,off,{host:true,matchOpen:true,dateKey:'2026-11-06'}).genderGroupingEnabled,false);
  const newerOn={genderGroupingEnabled:true,genderGroupingOffDate:'',genderGroupingEpoch:2,target:21};
  const olderOff={...off,genderGroupingEpoch:1};
  const keptOn=keepGenderGroupingDuringMatch(newerOn,olderOff,{host:true,matchOpen:true,dateKey:'2026-11-06'});
  assert.equal(genderGroupingActive(keptOn,'2026-11-06'),true);
  assert.equal(keptOn.target,11);
  const followed=keepGenderGroupingDuringMatch(olderOff,newerOn,{host:true,matchOpen:true,dateKey:'2026-11-06'});
  assert.equal(genderGroupingActive(followed,'2026-11-06'),true);
  assert.equal(keepGenderGroupingDuringMatch(off,on,{host:false,matchOpen:true,dateKey:'2026-11-06'}).genderGroupingEnabled,true);
});

test('turning gender grouping off during a match is written immediately',()=>{
  const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const handler=source.match(/function applyGenderGrouping\(enabled\)\{[\s\S]*?saveGenderGrouping\(\);\r?\n\}/)?.[0]||'';
  assert.match(handler,/saveGenderGrouping\(\)/);
  assert.doesNotMatch(handler,/saveSoon\(\)/);
  assert.match(handler,/updatePriority\(\)/);
  assert.match(handler,/genderGroupingEpoch/);
  assert.match(source,/function saveGenderGrouping\(attempt=0\)/);
  assert.match(source,/genderGroupingCommandId/);
  assert.match(source,/function genderLiveFields\(\)/);
  assert.match(source,/next\.id='scoreGenderLive'/);
  assert.match(html,/id="scoreGenderLive"/);
  assert.match(source,/next\.style\.position='absolute'/);
  assert.match(source,/for\(const changeDoc of snapshot\.docs\)/);
  assert.doesNotMatch(source,/if\(snapshot\.metadata\.fromCache\)return;/);
  assert.match(source,/\.\.\.genderLiveFields\(\)/);
  assert.doesNotMatch(source,/function saveGenderGrouping\(\)\{if\(isHost&&roomRef\)void saveNow/);
  assert.match(source,/next\.rules=keepGenderGroupingDuringMatch\(state\.rules,next\.rules,\{host:isHost,matchOpen:!!state\.match\?\.active&&state\.match\?\.winner==null,dateKey:localDateKey\(\)\}\)/);
  assert.match(source,/\$\('genderGrouping'\)\.onchange=\(\)=>applyGenderGrouping\(\$\('genderGrouping'\)\.value==='1'\)/);
  assert.match(source,/function toggleGenderGrouping\(commandId=''\)\{if\(!isHost\)return;if\(commandId\)\{state\.rules\.genderGroupingCommandId=commandId;genderRemoteToggleSeen=commandId;genderRemoteToggleArmed=true\}applyGenderGrouping\(!genderGroupingActive\(state\.rules,localDateKey\(\)\)\)\}/);
  assert.match(source,/takeGenderRemoteToggle\(next\.rules\)/);
  assert.match(source,/if\(action==='toggleGender'\)\{if\(!hostCanApplyGenderToggle\(\)\)return false;return applyRemoteGenderGrouping\(command,\{initial,skipAge\}\)\}/);
  assert.match(source,/function hostCanApplyGenderToggle\(\)\{[\s\S]*?scoreView[\s\S]*?ownsScoring\(state\.match,scoreDeviceId\)/);
  assert.match(source,/function applyRemoteGenderGrouping[\s\S]*?toggleGenderGrouping\(commandId\)/);
  assert.match(source,/\$\('scoreGenderGrouping'\)\.onclick=toggleGenderGrouping;\r?\n\$\('resultGenderGrouping'\)\.onclick=toggleGenderGrouping;/);
  assert.match(html,/id="scoreGenderGrouping"[^>]*aria-pressed="true"[^>]*>性別開<\/button>/);
  assert.match(html,/id="resultGenderGrouping"[^>]*aria-pressed="true"[^>]*>性別開<\/button><button id="shuffleNext"/);
});

test('regrouping the court changes pairings without breaking gender grouping',()=>{
  const genderByPlayer={A:'male',B:'female',C:'male',D:'female'};
  for(const random of[0,1,2]){
    const lineup=arrangeTeamsWithTeammateLimit(['A','B','C','D'],[],random,2,{genderByPlayer,avoidLineup:['A','B','C','D']});
    assert.deepEqual(pairs(lineup),['A|D','B|C']);
  }
  const free=arrangeTeamsWithTeammateLimit(['A','B','C','D'],[],0,2,{genderGroupingEnabled:false,genderByPlayer,avoidLineup:['A','B','C','D']});
  assert.notDeepEqual(pairs(free),['A|B','C|D']);
});

test('regroup button only re-pairs the players already on court',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  assert.match(html,/id="regroupCourt"/);
  const handler=source.match(/\$\('regroupCourt'\)\.onclick=\(\)=>\{[\s\S]*?\n\};/)?.[0]||'';
  assert.match(handler,/teammateSafeLineup\(court,\{randomize:true,regroup:true\}\)/);
  assert.doesNotMatch(handler,/selectablePlayerIds|attendance|waitingQueue\[/);
});

test('random court still prefers the least-used gender-safe pairing',()=>{
  const genderByPlayer={A:'male',B:'male',C:'female',D:'female'};
  const first=arrangeTeamsWithTeammateLimit(['A','B','C','D'],[game(['A','C'],['B','D'])],0,2,{genderByPlayer,malePresentCount:2,randomizeAll:true});
  const second=arrangeTeamsWithTeammateLimit(['A','B','C','D'],[game(['A','C'],['B','D'])],1,2,{genderByPlayer,malePresentCount:2,randomizeAll:true});
  assert.deepEqual(pairs(first),['A|D','B|C']);
  assert.deepEqual(pairs(second),['A|D','B|C']);
});

test('allows male teammates when three men are present',()=>{
  const genderByPlayer={A:'male',B:'male',C:'male',D:'female'};
  const lineup=arrangeTeamsWithTeammateLimit(['A','B','C','D'],[],0,2,{genderByPlayer,malePresentCount:3});
  assert.equal(pairs(lineup).some(pair=>pair==='A|B'||pair==='A|C'||pair==='B|C'),true);
});

test('still prefers an unseen gender-safe pairing',()=>{
  const genderByPlayer={A:'male',B:'male',C:'female',D:'female'};
  const history=[game(['A','C'],['B','D'])];
  const lineup=arrangeTeamsWithTeammateLimit(['A','B','C','D'],history,0,2,{genderByPlayer,malePresentCount:2});
  assert.deepEqual(pairs(lineup),['A|D','B|C']);
});

test('keeps an unavoidable four-men lineup unchanged',()=>{
  const genderByPlayer={A:'male',B:'male',C:'male',D:'male'};
  for(const random of[0,1,2])assert.deepEqual(arrangeTeamsWithTeammateLimit(['A','B','C','D'],[],random,2,{genderByPlayer,keepLineup:true}),['A','B','C','D']);
});

test('keeps players on their previous team when re-pairing',()=>{
  assert.deepEqual(orientLineupToReference(['C','D','A','B'],['A','B','C','D']),['A','B','C','D']);
  assert.deepEqual(orientLineupToReference(['B','C','A','D'],['A','B','C','D']),['A','D','B','C']);
  assert.deepEqual(orientLineupToReference(['A','B','C','D'],['C','D','A','B']),['C','D','A','B']);
});

test('starts exactly the lineup shown and applies teammate rules while it is being picked',()=>{
  const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  const startMatch=source.match(/function startMatch\(\{practice=false\}=\{\}\)\{[^\n]*/)?.[0]||'';
  const startNext=source.match(/function startNext\(\{practice=false\}=\{\}\)\{[\s\S]*?\n\}/)?.[0]||'';
  assert.match(startMatch,/const ids=\[\.\.\.selected\];/);
  assert.match(startNext,/const vals=\[\.\.\.selected\];/);
  for(const body of[startMatch,startNext])assert.doesNotMatch(body,/teammateSafeLineup/);
  assert.match(source,/state\.court=state\.court\.filter\(Boolean\);if\(!singles&&state\.court\.length===4\)\{const safe=teammateSafeLineup\(state\.court\);/);
});

test('keeps the winner side as the tie-break and balances unequal A and B counts',()=>{
  const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  assert.match(source,/genderViolation=genderGroupingEnabled&&lineupMaleCount===2&&hasMalePair/);
  assert.match(source,/balanceLineupSides\(arrangeTeamsWithTeammateLimit\(randomize\?shuffle\(values\):values,[^)]*keepLineup:!randomize,avoidLineup:regroup\?values:null\}\),values,todayHistory\)/);
  assert.match(source,/teammateSafeLineup\(m\.winner===0\?\[\.\.\.winners,\.\.\.chosen\]:\[\.\.\.chosen,\.\.\.winners\],\{randomize:true\}\)/);
  assert.match(source,/lineup=m\.winner===1\?\[\.\.\.rotation\.players\]\.reverse\(\):rotation\.players/);
});

test('puts the pair that has stood on A more often onto B',()=>{
  const history=[game(['W0','W1'],['C0','C1']),game(['W0','W1'],['C0','C1'])];
  const balanced=balanceLineupSides(['W0','W1','C0','C1'],['W0','W1','C0','C1'],history);
  assert.deepEqual(pairs(balanced),['C0|C1','W0|W1']);
});

test('keeps winners on their side when A and B counts are tied',()=>{
  const history=[game(['W0','W1'],['C0','C1']),game(['C0','C1'],['W0','W1'])];
  const balanced=balanceLineupSides(['C0','C1','W0','W1'],['W0','W1','C0','C1'],history);
  assert.deepEqual(balanced.slice(0,2).sort(),['W0','W1']);
  assert.deepEqual(balanced.slice(2,4).sort(),['C0','C1']);
});

test('side balance keeps mixed pairs intact',()=>{
  const history=[game(['M1','F1'],['M2','F2'])];
  const balanced=balanceLineupSides(['M1','F1','M2','F2'],['M1','F1','M2','F2'],history);
  assert.deepEqual(pairs(balanced),['F2|M2','F1|M1']);
});






test('a remote gender id flips the scoreboard after the listener is armed',()=>{
  const off={genderGroupingEnabled:false,genderGroupingOffDate:'2026-12-18',genderGroupingEpoch:4,target:21};
  const first=applyGenderRemoteToggle(off,{...off,genderRemoteToggleId:'a'},{dateKey:'2026-12-18',seenId:'',armed:false});
  assert.equal(first.toggled,false);
  assert.equal(first.seenId,'a');
  assert.equal(genderGroupingActive(first.rules,'2026-12-18'),false);
  const on=applyGenderRemoteToggle(off,{...off,genderGroupingEpoch:4,genderRemoteToggleId:'b'},{dateKey:'2026-12-18',seenId:first.seenId,armed:true});
  assert.equal(on.toggled,true);
  assert.equal(genderGroupingActive(on.rules,'2026-12-18'),true);
  assert.equal(on.rules.genderGroupingEpoch,5);
  assert.equal(on.rules.target,21);
  const again=applyGenderRemoteToggle(on.rules,on.rules,{dateKey:'2026-12-18',seenId:on.seenId,armed:true});
  assert.equal(again.toggled,false);
  assert.equal(genderGroupingActive(again.rules,'2026-12-18'),true);
});
