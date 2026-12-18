import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkpointMissedOfficialStart,createLiveScoreData,decodeLiveMatch,encodeLiveMatch,generalRoomStateWithoutMatch,keepOfficialStart,liveMatchKey,ownsScoring,sameScorerBrowser,scorerIdFor,shouldAnnounceSyncedLiveScore,shouldTakeOverOwnBrowserScoring,shouldApplyIncomingLiveMatch,shouldKeepLatestLiveMatch,shouldShowScoreView,LIVE_SCORE_SCHEMA_VERSION} from '../src/live-score.js';

test('encodes Firestore-safe live score without nested arrays',()=>{
  const data=createLiveScoreData({
    active:true,
    format:'singles',
    players:[['a','b'],['c','d']],
    scores:[10,9],
    rallies:[0,1,0],
    serving:1,
    positions:[[1,0],[0,1]],
    winner:null,
    scoreFont:'orbitron',
    startedAt:'2026-07-22T00:00:00.000Z'
  });

  assert.equal(data.schemaVersion,LIVE_SCORE_SCHEMA_VERSION);
  assert.deepEqual(data.match.teamA,['a','b']);
  assert.deepEqual(data.match.teamB,['c','d']);
  assert.equal(Array.isArray(data.match.teamA[0]),false);
  assert.equal(data.match.scoreFont,'orbitron');
  assert.equal(data.match.format,'singles');
  assert.equal(JSON.stringify(data).length<1000,true);
});

test('decodes live score while preserving compatible fallback fields',()=>{
  const fallback={active:false,players:[[],[]],scores:[0,0],rallies:[],serving:0,positions:[[0,1],[0,1]],winner:null,custom:'keep'};
  const decoded=decodeLiveMatch({match:{active:true,teamA:['a','b'],teamB:['c','d'],scores:[11,8],rallies:[0,1],serving:0,posA:[1,0],posB:[0,1],winner:0,matchId:'m1',scoreFont:'bungee',startedAt:'now'}},fallback);

  assert.deepEqual(decoded.players,[['a','b'],['c','d']]);
  assert.deepEqual(decoded.positions,[[1,0],[0,1]]);
  assert.deepEqual(decoded.scores,[11,8]);
  assert.equal(decoded.winner,0);
  assert.equal(decoded.scoreFont,'bungee');
  assert.equal(decoded.custom,'keep');
});

test('normalizes malformed live score values',()=>{
  const encoded=encodeLiveMatch({scores:[-2,'4'],rallies:[0,2,1,'0'],serving:4,winner:3});
  assert.deepEqual(encoded.scores,[0,4]);
  assert.deepEqual(encoded.rallies,[0,1]);
  assert.equal(encoded.serving,0);
  assert.equal(encoded.winner,null);
});

test('creates the same compatibility key for encoded and decoded matches',()=>{
  const decoded={active:true,players:[['a','b'],['c','d']],scores:[3,2],rallies:[0,1,0,0,1],serving:1,positions:[[1,0],[0,1]],winner:null,matchId:'m1',startedAt:'now'};
  assert.equal(liveMatchKey(decoded),liveMatchKey(encodeLiveMatch(decoded)));
});

test('does not announce a score update by voice',()=>{
  assert.equal(shouldAnnounceSyncedLiveScore({announce:true,snapshotReady:true,changed:true,scoreVisible:true,androidRemote:false,matchActive:true,voiceEnabled:true}),false);
});

test('does not announce initial, hidden, disabled, or Android remote snapshots',()=>{
  const ready={announce:true,snapshotReady:true,changed:true,scoreVisible:true,androidRemote:false,matchActive:true,voiceEnabled:true};
  for(const blocked of [
    {...ready,snapshotReady:false},
    {...ready,changed:false},
    {...ready,scoreVisible:false},
    {...ready,androidRemote:true},
    {...ready,matchActive:false},
    {...ready,voiceEnabled:false}
  ])assert.equal(shouldAnnounceSyncedLiveScore(blocked),false);
});

test('does not restore an old match while a newly started match is being written',()=>{
  assert.equal(shouldApplyIncomingLiveMatch({isHost:true,writePending:true,currentMatchId:'new-match',incomingMatchId:'old-match'}),false);
  assert.equal(shouldApplyIncomingLiveMatch({isHost:true,writePending:true,currentMatchId:'new-match',incomingMatchId:'new-match'}),true);
  assert.equal(shouldApplyIncomingLiveMatch({isHost:false,writePending:false,currentMatchId:'old-match',incomingMatchId:'new-match'}),true);
});

test('keeps the live match authoritative when a stale room snapshot arrives',()=>{
  assert.equal(shouldKeepLatestLiveMatch({liveScoreReady:true,hasLatestLiveMatch:true}),true);
  assert.equal(shouldKeepLatestLiveMatch({liveScoreReady:false,hasLatestLiveMatch:true}),false);
  assert.equal(shouldKeepLatestLiveMatch({liveScoreReady:true,hasLatestLiveMatch:false}),false);
});

test('keeps general admin writes separate from the live match',()=>{
  assert.deepEqual(generalRoomStateWithoutMatch({roster:['p1'],match:{active:true},adminNotices:[]}),{roster:['p1'],adminNotices:[]});
});

test('a late checkpoint cannot erase an official start on the same match',()=>{
  const current={matchId:'m1',startedAt:'2026-09-30T11:10:05.000Z',scores:[1,0]};
  const cleared={matchId:'m1',startedAt:'',scores:[1,0]};
  assert.equal(keepOfficialStart(current,cleared).startedAt,current.startedAt);
  assert.equal(keepOfficialStart(current,{matchId:'m1',startedAt:'2026-09-30T11:11:00.000Z'}).startedAt,'2026-09-30T11:11:00.000Z');
  assert.equal(keepOfficialStart(current,{matchId:'m2',startedAt:''}).startedAt,'');
  assert.equal(checkpointMissedOfficialStart({matchId:'m1',startedAt:''},current),true);
  assert.equal(checkpointMissedOfficialStart({matchId:'m1',startedAt:current.startedAt},current),false);
  assert.equal(checkpointMissedOfficialStart({matchId:'m2',startedAt:''},current),false);
});

test('only opens the scoreboard on the admin device that requested it',()=>{
  const activeAdmin={matchActive:true,isHost:true,androidRemote:false};
  assert.equal(shouldShowScoreView({...activeAdmin,requested:true}),true);
  assert.equal(shouldShowScoreView({...activeAdmin,requested:false}),false);
  assert.equal(shouldShowScoreView({...activeAdmin,requested:true,isHost:false}),false);
});

test('remote input only drives the device that opened scoring',()=>{
  assert.equal(ownsScoring({scorerDevice:'phone-a'},'phone-a'),true);
  assert.equal(ownsScoring({scorerDevice:'phone-a'},'phone-b'),false);
  assert.equal(ownsScoring({scorerDevice:''},'phone-b'),true);
  assert.equal(ownsScoring({},'phone-b'),true);
  const encoded=createLiveScoreData({active:true,matchId:'m1',scorerDevice:'phone-a'});
  assert.equal(encoded.match.scorerDevice,'phone-a');
  assert.equal(decodeLiveMatch(encoded).scorerDevice,'phone-a');
  assert.equal(decodeLiveMatch({match:{active:true,matchId:'m1'}},{matchId:'m1',scorerDevice:'phone-a'}).scorerDevice,'phone-a');
});

test('the newest page of a browser takes scoring over from an older page of the same browser',()=>{
  const own=scorerIdFor('ipad','3.3.18');
  assert.equal(own,'ipad@3.3.18');
  assert.equal(shouldTakeOverOwnBrowserScoring({scorerDevice:'ipad'},own),true);
  assert.equal(shouldTakeOverOwnBrowserScoring({scorerDevice:'ipad@3.3.10'},own),true);
  assert.equal(shouldTakeOverOwnBrowserScoring({scorerDevice:'ipad@3.4.0'},own),false);
  assert.equal(shouldTakeOverOwnBrowserScoring({scorerDevice:own},own),false);
  assert.equal(shouldTakeOverOwnBrowserScoring({scorerDevice:'phone@3.3.10'},own),false);
  assert.equal(shouldTakeOverOwnBrowserScoring({scorerDevice:''},own),false);
  assert.equal(ownsScoring({scorerDevice:own},'ipad'),false);
  assert.equal(ownsScoring({scorerDevice:own},'ipad@3.3.17'),false);
  assert.equal(sameScorerBrowser('ipad@3.3.17',own),true);
  assert.equal(sameScorerBrowser('ipad',own),true);
  assert.equal(sameScorerBrowser('phone@3.3.18',own),false);
  assert.equal(sameScorerBrowser('',own),false);
});

test('the page in view takes over its browser scoring from every live score update',()=>{
  const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  assert.match(main,/const scoreDeviceId=scorerIdFor\(browserDeviceId,BCM_VERSION\);/);
  assert.match(main,/state\.match=match;takeOverOwnBrowserScoring\(\);syncLocalLinkOwner\(\);/);
  assert.match(main,/function takeOverOwnBrowserScoring\(\)\{\s*if\(!isHost\|\|requestedAndroidRemote\|\|scorerTabSuperseded\|\|document\.visibilityState!=='visible'\|\|!shouldTakeOverOwnBrowserScoring\(state\.match,scoreDeviceId\)\)return false;\s*state\.match\.scorerDevice=scoreDeviceId;saveLiveScoreSoon\(\);/);
  assert.match(main,/function claimScoring\(\)\{[\s\S]*?if\(isHost&&!requestedAndroidRemote&&state\.match\.active&&state\.match\.scorerDevice!==scoreDeviceId\s*&&\(!state\.match\.scorerDevice\|\|ownsScoring\(state\.match,scoreDeviceId\)\|\|shouldTakeOverOwnBrowserScoring\(state\.match,scoreDeviceId\)\)\)/);
  assert.match(main,/scorerGuard:\{browser:browserDeviceId,version:BCM_VERSION,versionKey:versionSortKey\(BCM_VERSION\),device:scoreDeviceId\}/);
  assert.match(main,/if\(error\?\.code==='permission-denied'\)return;/);
  assert.match(main,/async function saveNewMatchCheckpointNow\(\)\{[\s\S]*?batch\.set\(liveScoreRef,liveScorePayload\(\),\{merge:true\}\)/);
});

test('other admin devices ignore remote commands while another device is scoring',()=>{
  const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  assert.match(main,/rememberSeenRemoteActionId\(id\);lastRemoteActionCommandId=id;\s*if\(action==='toggleGender'\)\{if\(!hostCanApplyGenderToggle\(\)\)return false;return applyRemoteGenderGrouping\(command,\{initial,skipAge\}\)\}\s*if\(!ownsScoring\(state\.match,scoreDeviceId\)\)return false;/);
  assert.match(main,/function handleRemoteOfficialStartCommand[\s\S]*?if\(started&&ownsScoring\(state\.match,scoreDeviceId\)&&/);
  assert.match(main,/function handleRemoteNextMatchCommand[\s\S]*?!ownsScoring\(state\.match,scoreDeviceId\)[\s\S]*?startNextFromRemote\(\)/);
  assert.match(main,/function handleRemoteUndoFinishedCommand[\s\S]*?!ownsScoring\(state\.match,scoreDeviceId\)[\s\S]*?performScoreRemoteAction\('undo'/);
  assert.match(main,/lastRemoteStartMatchCommandId=id;[^\n]*\n[^\n]*\n\s*if\(initial\|\|requestedAndroidRemote\|\|!isHost\|\|!ownsScoring\(state\.match,scoreDeviceId\)\|\|state\.match\.active/);
  assert.equal((main.match(/scorerDevice:scoreDeviceId,startedAt:''/g)||[]).length,2);
  assert.doesNotMatch(main,/localStorage\.getItem\(DEVICE_SYNC_TOKEN_KEY\)[^;]*scoreDeviceId/);
});
