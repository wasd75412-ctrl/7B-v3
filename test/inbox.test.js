import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appendOpeningBookingInbox, mergeDeletedInboxIds, mergeSystemInbox, normalizeSystemInbox, openingBookingInboxId, pendingOpeningInboxNotices, unreadInboxCount, visibleSystemInbox } from '../src/inbox.js';

const poll={
  createdAt:'2026-12-20T00:00:00.000Z',
  options:[{id:'wed',date:'2026-12-16',time:'01:00'},{id:'short',date:'2026-12-17',time:'01:00'}],
  votes:{a:'wed',b:'wed',c:'wed',d:'wed',e:'wed',f:'short'},
  voterPlayers:{a:'p1',b:'p2',c:'p3',d:'p4',e:'p5',f:'p1'}
};

test('opening booking messages are stored once in the system inbox',()=>{
  const first=appendOpeningBookingInbox([],poll,'2026-12-20T01:00:00.000Z');
  assert.equal(first.length,1);
  assert.equal(first[0].title,'可開團');
  assert.equal(first[0].body,'老闆我要預約12月16日（三）、01:00-04:00 一面場地');
  assert.equal(first[0].id,openingBookingInboxId(poll,'wed',first[0].body));
  const again=appendOpeningBookingInbox(first,poll,'2026-12-20T02:00:00.000Z');
  assert.equal(again.length,1);
  assert.equal(again[0].createdAt,'2026-12-20T01:00:00.000Z');
});

test('the same booking sentence is not stored twice when the slot stays open',()=>{
  const first=appendOpeningBookingInbox([],poll,'2026-12-20T01:00:00.000Z');
  const grown={...poll,votes:{...poll.votes,g:'wed'},voterPlayers:{...poll.voterPlayers,g:'p6'}};
  const next=appendOpeningBookingInbox(first,grown,'2026-12-20T03:00:00.000Z');
  assert.equal(next.length,1);
  assert.equal(next[0].body,'老闆我要預約12月16日（三）、01:00-04:00 一面場地');
});

test('weekday short sessions update the booking sentence when the sixth player arrives',()=>{
  const weekday={
    createdAt:'2026-12-21T00:00:00.000Z',
    options:[{id:'wed',date:'2026-12-16',time:'01:00'}],
    votes:{a:'wed',b:'wed',c:'wed',d:'wed'},
    voterPlayers:{a:'p1',b:'p2',c:'p3',d:'p4'}
  };
  const first=appendOpeningBookingInbox([],weekday,'2026-12-21T01:00:00.000Z');
  assert.equal(first[0].body,'老闆我要預約12月16日（三）、01:00-03:00 一面場地');
  const grown={...weekday,votes:{...weekday.votes,e:'wed',f:'wed'},voterPlayers:{...weekday.voterPlayers,e:'p5',f:'p6'}};
  const next=appendOpeningBookingInbox(first,grown,'2026-12-21T02:00:00.000Z');
  assert.deepEqual(next.map(item=>item.body),[
    '老闆我要預約12月16日（三）、01:00-04:00 一面場地',
    '老闆我要預約12月16日（三）、01:00-03:00 一面場地'
  ]);
});

test('inbox merge keeps unique notices and unread counts ignore read ids',()=>{
  const left=[{id:'a',title:'可開團',body:'第一則',createdAt:'2026-12-20T01:00:00.000Z'}];
  const right=[{id:'a',title:'可開團',body:'第一則',createdAt:'2026-12-20T01:00:00.000Z'},{id:'b',title:'可開團',body:'第二則',createdAt:'2026-12-20T02:00:00.000Z'}];
  const merged=mergeSystemInbox(left,right);
  assert.deepEqual(merged.map(item=>item.id),['b','a']);
  assert.equal(unreadInboxCount(merged,['a']),1);
  assert.equal(unreadInboxCount(merged,['a','b']),0);
  assert.deepEqual(normalizeSystemInbox([{id:'',body:'略過'},{id:'ok',body:'保留'}]).map(item=>item.id),['ok']);
});

test('pending inbox notices skip ids that were already pushed',()=>{
  const rows=appendOpeningBookingInbox([],poll,'2026-12-20T01:00:00.000Z');
  assert.deepEqual(pendingOpeningInboxNotices(rows,[]).map(item=>item.id),[rows[0].id]);
  assert.deepEqual(pendingOpeningInboxNotices(rows,[rows[0].id]),[]);
});

test('the app stores opening booking notices in the inbox and shows them to the admin',()=>{
  const html=readFileSync(new URL('../index.html', import.meta.url),'utf8');
  const mainSource=readFileSync(new URL('../src/main.js', import.meta.url),'utf8');
  assert.match(html,/id="systemInboxBtn"/);
  assert.match(html,/id="eventPackingMemoBtn"[\s\S]*id="systemInboxBtn"/);
  assert.match(html,/id="systemInboxModal"/);
  assert.match(html,/id="inboxMoreBadge"/);
  assert.doesNotMatch(html,/id="openingBooking"/);
  assert.match(mainSource,/appendOpeningBookingInbox/);
  assert.match(mainSource,/systemInbox:visibleSystemInbox/);
  assert.match(mainSource,/appendOpeningBookingInbox\(src\.systemInbox/);
  assert.match(mainSource,/pendingOpeningInboxNotices/);
  assert.match(mainSource,/OPENING_NOTICE_PLAYER/);
});


test('inbox notice titles stay readable on the cream card',()=>{
  const css=readFileSync(new URL('../src/styles.css', import.meta.url),'utf8');
  assert.match(css,/body>\.modal \.modal-card \.system-inbox-item strong/);
  assert.match(css,/\.system-inbox-item strong,\.system-inbox-item p\{margin:0;color:#3d2a00\}/);
});

test('the club can send a test inbox notice to Jianyu devices',()=>{
  const pages=readFileSync(new URL('../functions/api/functions/[name].js', import.meta.url),'utf8');
  const handler=readFileSync(new URL('../netlify/functions/inbox-test.mjs', import.meta.url),'utf8');
  assert.match(pages,/'inbox-test': inboxTest/);
  assert.match(handler,/測試通知/);
  assert.match(handler,/openingNoticeTargets/);
  assert.match(handler,/page=inbox/);
  assert.match(handler,/hostToken/);
  assert.match(handler,/只有管理員可以送出測試通知/);
});

test('deleted inbox notices stay gone after merge and opening refresh',()=>{
  const first=appendOpeningBookingInbox([],poll,'2026-12-20T01:00:00.000Z');
  const deleted=[first[0].id];
  const remaining=visibleSystemInbox(first,deleted);
  assert.equal(remaining.length,0);
  const merged=visibleSystemInbox(mergeSystemInbox(first,remaining),mergeDeletedInboxIds(deleted,[]));
  assert.equal(merged.length,0);
  const refreshed=appendOpeningBookingInbox(remaining,poll,'2026-12-20T04:00:00.000Z',deleted);
  assert.equal(refreshed.length,0);
});

test('inbox cards include a delete button',()=>{
  const mainSource=readFileSync(new URL('../src/main.js', import.meta.url),'utf8');
  assert.match(mainSource,/data-delete-inbox/);
  assert.match(mainSource,/確定刪除這封通知？/);
  assert.match(mainSource,/deletedInboxIds/);
  assert.match(mainSource,/visibleSystemInbox/);
});
