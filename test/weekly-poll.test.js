import test from 'node:test';
import assert from 'node:assert/strict';
import { WEEKLY_POLL_SCAN_MS, archivePollHistoryFirestoreValue, isWeeklyPollNotifyWindow, needsWeeklyPollPush, nextWeeklyPollScan, shouldArchiveExpiredPoll, shouldOpenWeeklyPoll, shouldScanWeeklyPollRooms, taipeiWeekSchedule, weeklyPollFirestoreValue, weeklyPollNotifySummary, weeklyPollPushPayload } from '../netlify/functions/lib/weekly-poll.mjs';

test('the five-minute trigger lists rooms only when opening, just past the deadline, or hourly',()=>{
  const opens=Date.parse('2026-08-10T00:00:00.000Z'),deadline=Date.parse('2026-08-16T14:00:00.000Z');
  assert.equal(shouldScanWeeklyPollRooms(null,opens),true);
  const failed=nextWeeklyPollScan(null,{now:opens,failed:1});
  assert.equal(failed.openedCycle,'');
  assert.equal(shouldScanWeeklyPollRooms(failed,opens+5*60*1000),true);
  const opened=nextWeeklyPollScan(failed,{now:opens+5*60*1000,failed:0});
  assert.equal(opened.openedCycle,'2026-08-10');
  assert.equal(shouldScanWeeklyPollRooms(opened,opens+10*60*1000),false);
  assert.equal(shouldScanWeeklyPollRooms(opened,opens+5*60*1000+WEEKLY_POLL_SCAN_MS),true);
  const late={scannedAt:deadline-10*60*1000,openedCycle:'2026-08-10'};
  assert.equal(shouldScanWeeklyPollRooms(late,deadline-5*60*1000),false);
  assert.equal(shouldScanWeeklyPollRooms(late,deadline),true);
  const archived=nextWeeklyPollScan(late,{now:deadline});
  assert.equal(archived.openedCycle,'2026-08-10');
  assert.equal(shouldScanWeeklyPollRooms(archived,deadline+5*60*1000),false);
  const before=Date.parse('2026-08-09T16:00:00.000Z');
  assert.equal(shouldScanWeeklyPollRooms({scannedAt:before-60*1000,openedCycle:'2026-08-03'},before),false);
});

test('builds next week Monday through Sunday with a Monday 08:00 open and Sunday 22:00 deadline in Taipei',()=>{
  const now=Date.parse('2026-08-09T16:00:00.000Z'); // Monday 00:00 in Taipei
  const schedule=taipeiWeekSchedule(now);
  assert.equal(schedule.cycle,'2026-08-10');
  assert.equal(schedule.opensAt,'2026-08-10T00:00:00.000Z');
  assert.equal(schedule.deadlineAt,'2026-08-16T14:00:00.000Z');
  assert.equal(schedule.options.length,14);
  assert.deepEqual([...new Set(schedule.options.map(option=>option.date))],['2026-08-17','2026-08-18','2026-08-19','2026-08-20','2026-08-21','2026-08-22','2026-08-23']);
  for(const date of [...new Set(schedule.options.map(option=>option.date))]){
    const slots=schedule.options.filter(option=>option.date===date).map(option=>`${option.time}-${option.endTime}`);
    assert.deepEqual(slots,['01:00-04:00','11:00-13:00']);
  }
  assert.ok(schedule.options.filter(option=>option.time==='01:00').every(option=>option.note==='立羽會館'));
  assert.ok(schedule.options.filter(option=>option.time==='11:00').every(option=>option.note==='飛颺羽球館'));
  assert.equal(new Set(schedule.options.map(option=>option.id)).size,14);
});

test('opens once at Monday 08:00 in Taipei during the weekly voting window',()=>{
  assert.equal(shouldOpenWeeklyPoll({},Date.parse('2026-08-09T23:59:59.999Z')),false);
  const now=Date.parse('2026-08-10T00:00:00.000Z');
  assert.equal(shouldOpenWeeklyPoll({},now),true);
  const value=weeklyPollFirestoreValue(now);
  assert.equal(value.mapValue.fields.autoCycle.stringValue,'2026-08-10');
  assert.equal(shouldOpenWeeklyPoll({fields:{weeklyPollCycle:{stringValue:'2026-08-10'}}},now),true);
  assert.equal(shouldOpenWeeklyPoll({fields:{weeklyPollCycle:{stringValue:'2026-08-10'},schedulePoll:weeklyPollFirestoreValue(now)}},now),false);
  const stalePoll=weeklyPollFirestoreValue(Date.parse('2026-08-03T00:00:00.000Z'));
  assert.equal(shouldOpenWeeklyPoll({fields:{weeklyPollCycle:{stringValue:'2026-08-10'},schedulePoll:stalePoll}},now),true);
  assert.equal(shouldOpenWeeklyPoll({},Date.parse('2026-08-16T13:59:59.999Z')),true);
  assert.equal(shouldOpenWeeklyPoll({},Date.parse('2026-08-16T14:00:00.000Z')),false);
});

test('announces the new weekly poll and links directly to voting',()=>{
  const payload=weeklyPollPushPayload({siteUrl:'https://example.com',roomId:'7B room',cycle:'2026-08-10'});
  assert.equal(payload.title,'🏸 新投票開始了');
  assert.equal(payload.body,'下週球局投票已開放，請前往投票。');
  assert.equal(payload.url,'https://example.com/?room=7B%20room&page=poll');
  assert.equal(payload.tag,'7b-weekly-poll-7B room-2026-08-10');
});

test('retries the weekly poll push only during the first day after Monday 08:00 and once per device',()=>{
  assert.equal(isWeeklyPollNotifyWindow(Date.parse('2026-10-11T23:59:59.999Z')),false);
  assert.equal(isWeeklyPollNotifyWindow(Date.parse('2026-10-12T00:00:00.000Z')),true);
  assert.equal(isWeeklyPollNotifyWindow(Date.parse('2026-10-12T23:59:59.999Z')),true);
  assert.equal(isWeeklyPollNotifyWindow(Date.parse('2026-10-13T00:00:00.000Z')),false);
  assert.equal(needsWeeklyPollPush({},'2026-10-12'),true);
  assert.equal(needsWeeklyPollPush({lastWeeklyPollCycle:'2026-10-05'},'2026-10-12'),true);
  assert.equal(needsWeeklyPollPush({lastWeeklyPollCycle:'2026-10-12'},'2026-10-12'),false);
  const summary=weeklyPollNotifySummary({cycle:'2026-10-12',sent:1,failed:1,failures:[{roomId:'ROOM01',playerName:'A',host:'web.push.apple.com',status:403,error:'BadJwtToken',updatedAt:'x'}]});
  assert.deepEqual(summary.failures,[{roomId:'ROOM01',host:'web.push.apple.com',status:403,error:'BadJwtToken'}]);
});

test('archives the previous poll before a new weekly poll overwrites it',()=>{
  const oldPoll={mapValue:{fields:{createdAt:{stringValue:'2026-08-24T04:00:00.000Z'},autoCycle:{stringValue:'2026-08-24'},options:{arrayValue:{values:[{mapValue:{fields:{id:{stringValue:'old-slot'}}}}]}},votes:{mapValue:{fields:{device:{stringValue:'old-slot'}}}}}}};
  const result=archivePollHistoryFirestoreValue({fields:{schedulePoll:oldPoll}},Date.parse('2026-08-31T04:00:00.000Z'));
  assert.equal(result.arrayValue.values.length,1);
  assert.equal(result.arrayValue.values[0].mapValue.fields.id.stringValue,'2026-08-24');
  assert.equal(result.arrayValue.values[0].mapValue.fields.votes.mapValue.fields.device.stringValue,'old-slot');
});

test('archives an expired poll once before the next weekly cycle starts',()=>{
  const oldPoll={mapValue:{fields:{
    createdAt:{stringValue:'2026-09-21T00:00:00.000Z'},
    autoCycle:{stringValue:'2026-09-21'},
    deadlineAt:{stringValue:'2026-09-26T15:00:00.000Z'},
    status:{stringValue:'open'},
    options:{arrayValue:{values:[{mapValue:{fields:{id:{stringValue:'future-slot'}}}}]}}
  }}};
  const document={fields:{schedulePoll:oldPoll,pollHistory:{arrayValue:{values:[]}}}};
  assert.equal(shouldArchiveExpiredPoll(document,Date.parse('2026-09-26T14:59:59.999Z')),false);
  assert.equal(shouldArchiveExpiredPoll(document,Date.parse('2026-09-26T15:00:00.000Z')),true);
  document.fields.pollHistory=archivePollHistoryFirestoreValue(document,Date.parse('2026-09-26T15:00:00.000Z'));
  assert.equal(shouldArchiveExpiredPoll(document,Date.parse('2026-09-26T15:05:00.000Z')),false);
});
