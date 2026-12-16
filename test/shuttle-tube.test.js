import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateShuttleTube,
  adjustSessionShuttleUsage,
  createShuttleClickGuard,
  createShuttleTube,
  enforceLegacyActiveShuttleTube,
  finishShuttleTube,
  keepNewerShuttleUsage,
  forgetShuttlePreset,
  normalizeShuttleTubes,
  rememberShuttlePreset,
  restoreShuttleTube,
  seedShuttlePresets,
  sessionShuttleTotals,
  sessionShuttleUsage,
  shuttleSessionKeys,
  setSessionShuttleRemaining,
  setSessionShuttleUsage,
  setShuttlePaymentStatus,
  setShuttlePayment,
  setShuttleRemaining,
  shuttleShareCost,
  shuttleUnitPrice,
  softDeleteShuttleTube,
  shuttlePaymentStatus,
  updateShuttleTube
} from '../src/shuttle-tube.js';

test('calculates a 12-shuttle unit price and includes the buyer in the split',()=>{
  assert.equal(shuttleUnitPrice(960),80);
  assert.equal(shuttleShareCost(960,5,10),40);
  assert.equal(shuttleShareCost(950,3,8),29.6875);
  assert.equal(shuttleShareCost(950,3,0),0);
});

test('counts shuttle usage only for the current session key',()=>{
  const tube={sessionUsageKey:'event-old',sessionUsedShuttles:2};
  assert.equal(sessionShuttleUsage(tube,'event-new'),0);
  assert.equal(sessionShuttleUsage(tube,'event-old'),2);
  assert.equal(sessionShuttleUsage({sessionUsedShuttles:2},'event-new'),0);
});

test('sums session usage across a finished tube and the newly activated tube',()=>{
  const tubes=[
    {id:'old',name:'舊桶',price:720,status:'finished',createdAt:'2026-10-01T00:00:00.000Z',sessionUsageKey:'event-today',sessionUsedShuttles:2},
    {id:'new',name:'新桶',price:960,status:'active',createdAt:'2026-10-04T00:00:00.000Z',sessionUsageKey:'event-today',sessionUsedShuttles:1},
    {id:'gone',name:'刪除桶',price:720,status:'deleted',createdAt:'2026-09-01T00:00:00.000Z',sessionUsageKey:'event-today',sessionUsedShuttles:5},
    {id:'past',name:'過往桶',price:720,status:'finished',createdAt:'2026-08-01T00:00:00.000Z',sessionUsageKey:'event-old',sessionUsedShuttles:3}
  ];
  assert.deepEqual(sessionShuttleTotals(tubes,'event-today'),{used:3,cost:200});
  assert.deepEqual(sessionShuttleTotals(tubes,'event-none'),{used:0,cost:0});
});

test('seeds presets from past tubes once, then keeps the saved list',()=>{
  const tubes=[
    {name:'Volar-30',price:720,createdAt:'2026-07-27T15:35:27.074Z'},
    {name:'Nicofly 紅3',price:720,createdAt:'2026-10-04T09:26:12.522Z'},
    {name:'Nicofly 紅3',price:700,createdAt:'2026-08-28T02:30:42.131Z'},
    {name:'Volar-10',price:590,createdAt:'2026-07-27T15:34:24.799Z',status:'deleted'}
  ];
  assert.deepEqual(seedShuttlePresets(undefined,tubes),[
    {name:'Nicofly 紅3',price:720},{name:'Volar-30',price:720},{name:'Volar-10',price:590}
  ]);
  assert.deepEqual(seedShuttlePresets([],tubes),[]);
  assert.deepEqual(seedShuttlePresets([{name:'AS-30',price:950},{name:'',price:1},{name:'AS-30',price:900}],tubes),[{name:'AS-30',price:950}]);
});

test('remembers a newly bought tube at the front and forgets a removed preset',()=>{
  const presets=[{name:'Nicofly 紅3',price:720},{name:'Volar-30',price:720}];
  assert.deepEqual(rememberShuttlePreset(presets,{name:'AS-30',price:950}),[{name:'AS-30',price:950},...presets]);
  assert.deepEqual(rememberShuttlePreset(presets,{name:'Volar-30',price:750}),[{name:'Volar-30',price:750},{name:'Nicofly 紅3',price:720}]);
  assert.deepEqual(forgetShuttlePreset(presets,'Volar-30'),[{name:'Nicofly 紅3',price:720}]);
});

test('returns a used shuttle to zero usage and restores the inventory',()=>{
  const tube=createShuttleTube({id:'tube',name:'AS-30',price:960,status:'active'});
  const used=adjustSessionShuttleUsage(tube,-1,'event-today');
  const returned=adjustSessionShuttleUsage(used,1,'event-today');
  assert.equal(used.remainingShuttles,11);
  assert.equal(used.sessionUsedShuttles,1);
  assert.equal(returned.remainingShuttles,12);
  assert.equal(returned.sessionUsedShuttles,0);
});

test('finishes an active tube without deleting its inventory record',()=>{
  const tube=createShuttleTube({id:'tube',name:'AS-30',price:960,status:'active'});
  const finished=finishShuttleTube([tube],'tube','2026-08-27T12:00:00.000Z')[0];
  assert.equal(finished.status,'finished');
  assert.equal(finished.finishedAt,'2026-08-27T12:00:00.000Z');
  assert.equal(finished.price,960);
});

test('tracks paid players separately from unpaid players',()=>{
  const tube=createShuttleTube({id:'tube-1',name:'AS-30',price:950,createdAt:'2026-07-24T01:00:00.000Z'});
  const paid=setShuttlePayment(tube,'p1',true,{paidAt:'2026-07-24T02:00:00.000Z',historyCount:1});
  assert.equal(shuttlePaymentStatus(paid,[],'p1'),'paid-waiting');
  assert.equal(shuttlePaymentStatus(paid,[],'p2'),'unpaid');
});

test('changes a paid player to played after a later match',()=>{
  const tube=setShuttlePayment(
    createShuttleTube({id:'tube-1',name:'AS-30',price:950,createdAt:'2026-07-24T01:00:00.000Z',status:'active'}),
    'p1',
    true,
    {paidAt:'2026-07-24T02:00:00.000Z',historyCount:1}
  );
  const history=[
    {endedAt:'2026-07-24T01:30:00.000Z',teams:[['p1','p2'],['p3','p4']]},
    {endedAt:'2026-07-24T03:00:00.000Z',teams:[['p1','p3'],['p2','p4']]}
  ];
  assert.equal(shuttlePaymentStatus(tube,history,'p1'),'paid-played');
});

test('syncs a paid player who already played after the tube was activated',()=>{
  const tube=setShuttlePayment(
    normalizeShuttleTubes([{
      id:'tube-1',name:'AS-30',status:'active',createdAt:'2026-07-24T00:30:00.000Z',
      activatedAt:'2026-07-24T01:00:00.000Z',activationHistoryCount:0
    }])[0],
    'p1',
    true,
    {paidAt:'2026-07-24T04:00:00.000Z',historyCount:1}
  );
  const history=[{endedAt:'2026-07-24T03:00:00.000Z',teams:[['p1','p2'],['p3','p4']]}];
  assert.equal(shuttlePaymentStatus(tube,history,'p1'),'paid-played');
});

test('keeps a paid player waiting while a new tube is not active',()=>{
  const tube=setShuttlePayment(
    createShuttleTube({id:'pending',name:'AS-30',createdAt:'2026-07-24T01:00:00.000Z'}),
    'p1',
    true,
    {paidAt:'2026-07-24T02:00:00.000Z',historyCount:0}
  );
  const history=[{endedAt:'2026-07-24T03:00:00.000Z',teams:[['p1','p2'],['p3','p4']]}];
  assert.equal(tube.status,'pending');
  assert.equal(shuttlePaymentStatus(tube,history,'p1'),'paid-waiting');
});

test('activating a new tube finishes the old tube and starts tracking from that match count',()=>{
  const oldTube=createShuttleTube({id:'old',name:'舊桶',createdAt:'2026-07-23T01:00:00.000Z',status:'active'});
  const pending=setShuttlePayment(
    createShuttleTube({id:'new',name:'新桶',createdAt:'2026-07-24T01:00:00.000Z'}),
    'p1',
    true,
    {paidAt:'2026-07-24T02:00:00.000Z',historyCount:0}
  );
  const activated=activateShuttleTube([pending,oldTube],'new',{activatedAt:'2026-07-24T04:00:00.000Z',historyCount:1});
  const current=activated.find(tube=>tube.id==='new'),finished=activated.find(tube=>tube.id==='old');
  assert.equal(current.status,'active');
  assert.equal(current.activationHistoryCount,1);
  assert.equal(finished.status,'finished');
  assert.equal(shuttlePaymentStatus(current,[{endedAt:'2026-07-24T03:00:00.000Z',teams:[['p1'],[]]}],'p1'),'paid-waiting');
  assert.equal(shuttlePaymentStatus(current,[
    {endedAt:'2026-07-24T03:00:00.000Z',teams:[['p1'],[]]},
    {endedAt:'2026-07-24T05:00:00.000Z',teams:[['p1'],[]]}
  ],'p1'),'paid-played');
});

test('migrates the newest legacy tube as active and clamps remaining shuttles',()=>{
  const migrated=normalizeShuttleTubes([
    {id:'old',name:'舊桶',createdAt:'2026-07-23T01:00:00.000Z'},
    {id:'new',name:'目前桶',createdAt:'2026-07-24T01:00:00.000Z'}
  ]);
  assert.equal(migrated[0].status,'active');
  assert.equal(migrated[1].status,'finished');
  assert.equal(setShuttleRemaining(migrated[0],99).remainingShuttles,12);
  assert.equal(setShuttleRemaining(migrated[0],-1).remainingShuttles,0);
});

test('lets an admin explicitly edit paid and played status',()=>{
  const tube=createShuttleTube({id:'tube',name:'AS-30',status:'active'});
  const paid=setShuttlePaymentStatus(tube,'p1','paid-waiting',{paidAt:'2026-07-28T01:00:00.000Z',historyCount:0});
  assert.equal(shuttlePaymentStatus(paid,[{endedAt:'2026-07-28T02:00:00.000Z',teams:[['p1'],[]]}],'p1'),'paid-played');
  const played=setShuttlePaymentStatus(paid,'p1','paid-played');
  assert.equal(shuttlePaymentStatus(played,[],'p1'),'paid-played');
  assert.equal(shuttlePaymentStatus(setShuttlePaymentStatus(played,'p1','unpaid'),[],'p1'),'unpaid');
});

test('removes legacy waiting overrides so participation can sync again',()=>{
  const tube=normalizeShuttleTubes([{
    id:'tube',name:'AS-30',status:'active',activatedAt:'2026-07-28T01:00:00.000Z',
    paid:{p1:{paidAt:'2026-07-28T03:00:00.000Z',historyCount:1,playedOverride:false}}
  }])[0];
  assert.equal('playedOverride' in tube.paid.p1,false);
  assert.equal(shuttlePaymentStatus(tube,[{endedAt:'2026-07-28T02:00:00.000Z',teams:[['p1'],[]]}],'p1'),'paid-played');
});

test('edits tube details while keeping remaining count valid',()=>{
  const tube=createShuttleTube({id:'tube',name:'AS-30',price:950,totalShuttles:12,status:'active'});
  const edited=updateShuttleTube(tube,{name:'Volar-10',price:880,totalShuttles:6,remainingShuttles:9});
  assert.equal(edited.name,'Volar-10');
  assert.equal(edited.price,880);
  assert.equal(edited.totalShuttles,6);
  assert.equal(edited.remainingShuttles,6);
});

test('soft deletes and restores an old tube without affecting the active tube',()=>{
  const active=createShuttleTube({id:'active',name:'目前桶',status:'active'});
  const old=createShuttleTube({id:'old',name:'舊桶',status:'finished'});
  const deleted=softDeleteShuttleTube([active,old],'old','2026-07-28T01:00:00.000Z');
  assert.equal(deleted.find(tube=>tube.id==='old').status,'deleted');
  const restored=restoreShuttleTube(deleted,'old');
  assert.equal(restored.find(tube=>tube.id==='active').status,'active');
  assert.equal(restored.find(tube=>tube.id==='old').status,'finished');
});

test('ignores the click that follows a confirm dialog for one second',()=>{
  const guard=createShuttleClickGuard(1000);
  guard.arm(1_000);
  assert.equal(guard.blocked(1_300),true);
  assert.equal(guard.blocked(1_999),true);
  assert.equal(guard.blocked(2_000),false);
  guard.arm(5_000);
  assert.equal(guard.blocked(5_900),true);
});

test('keeps a legacy tube active until the admin intentionally starts the new tube',()=>{
  const legacy=createShuttleTube({id:'legacy',name:'舊桶',status:'finished'});
  const newTube=createShuttleTube({id:'new',name:'新桶',status:'active'});
  const locked=enforceLegacyActiveShuttleTube([newTube,legacy],'legacy');
  assert.equal(locked.find(tube=>tube.id==='legacy').status,'active');
  assert.equal(locked.find(tube=>tube.id==='new').status,'pending');
});

test('carries the previous evening into the overnight session and leaves an older event behind',()=>{
  const evening=adjustSessionShuttleUsage(createShuttleTube({id:'tube',status:'active'}),-2,'date:2026-12-15');
  const keys=shuttleSessionKeys('event-16','2026-12-16');
  assert.deepEqual(keys.aliases,['event-16','date:2026-12-16','date:2026-12-15']);
  assert.equal(sessionShuttleUsage(evening,keys.key,keys.aliases),2);
  const continued=adjustSessionShuttleUsage(evening,-1,keys.key,keys.aliases);
  assert.equal(continued.sessionUsageKey,'event-16');
  assert.equal(continued.sessionUsedShuttles,3);
  assert.equal(continued.remainingShuttles,9);
  const older={sessionUsageKey:'event-13',sessionUsedShuttles:4,status:'active',totalShuttles:12,remainingShuttles:8};
  assert.equal(sessionShuttleUsage(older,keys.key,keys.aliases),0);
});

test('counts usage stored under the date key when the session later has an event id',()=>{
  const used=adjustSessionShuttleUsage(createShuttleTube({id:'tube',status:'active'}),-1,'date:2026-11-30');
  assert.equal(sessionShuttleUsage(used,'event-today',['event-today','date:2026-11-30']),1);
  const continued=adjustSessionShuttleUsage(used,-1,'event-today',['event-today','date:2026-11-30']);
  assert.equal(continued.sessionUsageKey,'event-today');
  assert.equal(continued.sessionUsedShuttles,2);
  assert.equal(sessionShuttleTotals([continued],'event-today',['date:2026-11-30']).used,2);
});

test('keeps a newer local shuttle count when a stale snapshot arrives',()=>{
  const local=adjustSessionShuttleUsage(createShuttleTube({id:'tube',status:'active'}),-2,'event-today');
  const incoming=normalizeShuttleTubes([{...local,remainingShuttles:12,sessionUsedShuttles:0,sessionUsageRevision:0}]);
  const kept=keepNewerShuttleUsage([local],incoming);
  assert.equal(kept.keptLocal,true);
  assert.equal(kept.tubes[0].sessionUsedShuttles,2);
  assert.equal(kept.tubes[0].remainingShuttles,10);
});

test('edits session shuttle usage and moves the remaining stock with it',()=>{
  const tube=createShuttleTube({id:'tube',name:'AS-30',price:960,status:'active'});
  const used=setSessionShuttleUsage(tube,4,'event-today');
  assert.equal(used.sessionUsedShuttles,4);
  assert.equal(used.remainingShuttles,8);
  assert.equal(used.sessionUsageRevision,1);
  const corrected=setSessionShuttleUsage({...used,remainingShuttles:12},1,'event-today');
  assert.equal(corrected.sessionUsedShuttles,1);
  assert.equal(corrected.remainingShuttles,12);
  const restocked=setSessionShuttleRemaining(used,12,'event-today');
  assert.equal(restocked.remainingShuttles,12);
  assert.equal(restocked.sessionUsedShuttles,0);
  const consumed=setSessionShuttleRemaining(restocked,9,'event-today');
  assert.equal(consumed.remainingShuttles,9);
  assert.equal(consumed.sessionUsedShuttles,3);
  const unchanged=setSessionShuttleUsage(used,4,'event-today');
  assert.equal(unchanged.sessionUsedShuttles,4);
  assert.equal(unchanged.remainingShuttles,8);
  assert.equal(unchanged.sessionUsageRevision,used.sessionUsageRevision);
});





