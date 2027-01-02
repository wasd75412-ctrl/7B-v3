import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OPENING_NOTICE_PLAYER, newestPlayerSubscription, openingBookingMessage, openingBookingMessages, openingNoticeClaimSettled, openingNoticeTargets, openingNoticeText, openingNoticeTextKey, playerSubscriptions, rosterIdsNamed } from '../src/opening-notice.js';
import { openingRoomFromDocument } from '../netlify/functions/opening-notice.mjs';

const handlerSource = readFileSync(new URL('../netlify/functions/opening-notice.mjs', import.meta.url), 'utf8');
const pagesSource = readFileSync(new URL('../functions/api/functions/[name].js', import.meta.url), 'utf8');

test('opening notice names the slot and only the newest admin device',()=>{
  assert.equal(OPENING_NOTICE_PLAYER,'建昱');
  assert.deepEqual(openingNoticeText({date:'2026-12-16',time:'01:00'},5),{title:'可開團',body:'老闆我要預約12月16日（三）、01:00-04:00 一面場地'});
  assert.deepEqual(openingNoticeText({date:'2026-12-13',time:'11:00'},5),{title:'可開團',body:'老闆我要預約12月13日（日）、11:00-13:00 一面場地'});
  assert.equal(openingNoticeTextKey('老闆我要預約12月16日（三）、01:00-04:00 一面場地'),openingNoticeTextKey('老闆我要預約12月16日（三）、01:00-04:00 一面場地'));
  assert.notEqual(openingNoticeTextKey('一面場地'),openingNoticeTextKey('兩面場地'));
  const roster=[{id:'other',name:'小球員'},{id:'admin',name:'建昱'},{id:'same',name:'建昱'}];
  assert.deepEqual(rosterIdsNamed(roster,'建昱'),['admin','same']);
  assert.deepEqual(rosterIdsNamed(roster,'建昱 '),['admin','same']);
  assert.deepEqual(rosterIdsNamed(roster,'建昱2'),[]);
  const early={playerId:'admin',updatedAt:'2026-12-01T00:00:00.000Z',subscription:{endpoint:'https://push.example/early'}};
  const latest={playerId:'same',updatedAt:'2026-12-13T00:00:00.000Z',subscription:{endpoint:'https://push.example/latest'}};
  const stranger={playerId:'other',updatedAt:'2026-12-14T00:00:00.000Z',subscription:{endpoint:'https://push.example/other'}};
  assert.equal(newestPlayerSubscription([early,stranger,latest],['admin','same']),latest);
  assert.deepEqual(playerSubscriptions([early,stranger,latest],['admin','same']),[latest,early]);
  const claimed={playerId:'',clientHash:'hash-admin',updatedAt:'2026-12-15T00:00:00.000Z',subscription:{endpoint:'https://push.example/claimed'}};
  const namedRoster=[{id:'admin',name:'建昱',ownerHashes:['hash-admin']},{id:'other',name:'小球員',ownerHash:'hash-other'}];
  assert.deepEqual(openingNoticeTargets([early,stranger,claimed],namedRoster),[claimed,early]);
  assert.equal(openingNoticeClaimSettled({sent:2,sentAt:'2026-12-19T00:00:00.000Z'}),true);
  assert.equal(openingNoticeClaimSettled({claimedAt:'2026-12-19T00:00:00.000Z'},Date.parse('2026-12-19T00:01:00.000Z')),true);
  assert.equal(openingNoticeClaimSettled({claimedAt:'2026-12-19T00:00:00.000Z'},Date.parse('2026-12-19T00:03:00.000Z')),false);
});

test('opening booking sentence follows the slot headcount',()=>{
  assert.equal(openingBookingMessage({date:'2026-12-16',time:'01:00'},5),'老闆我要預約12月16日（三）、01:00-04:00 一面場地');
  assert.equal(openingBookingMessage({date:'2026-12-16',time:'01:00'},4),'老闆我要預約12月16日（三）、01:00-03:00 一面場地');
  assert.equal(openingBookingMessage({date:'2026-12-16',time:'11:00'},4),'老闆我要預約12月16日（三）、11:00-13:00 一面場地');
  assert.equal(openingBookingMessage({date:'2026-12-16',time:'11:00'},6),'老闆我要預約12月16日（三）、11:00-14:00 一面場地');
  assert.equal(openingBookingMessage({date:'2026-12-19',time:'01:00'},5),'老闆我要預約12月19日（六）、01:00-03:00 一面場地');
  assert.equal(openingBookingMessage({date:'2026-12-19',time:'01:00'},6),'老闆我要預約12月19日（六）、01:00-04:00 一面場地');
  assert.equal(openingBookingMessage({date:'2026-12-20',time:'11:00'},5),'老闆我要預約12月20日（日）、11:00-13:00 一面場地');
  assert.equal(openingBookingMessage({date:'2026-12-20',time:'11:00'},6),'老闆我要預約12月20日（日）、11:00-14:00 一面場地');
  const poll={options:[{id:'wed',date:'2026-12-16',time:'01:00'},{id:'short',date:'2026-12-17',time:'01:00'}],votes:{a:'wed',b:'wed',c:'wed',d:'wed',e:'wed',f:'short'},voterPlayers:{a:'p1',b:'p2',c:'p3',d:'p4',e:'p5',f:'p1'}};
  assert.deepEqual(openingBookingMessages(poll),[{id:'wed',text:'老闆我要預約12月16日（三）、01:00-04:00 一面場地'}]);
  const mainSource=readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const html=readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(mainSource,/openingBookingMessages\(state\.schedulePoll/);
  assert.match(mainSource,/OPENING_NOTICE_PLAYER/);
  assert.doesNotMatch(html,/id="openingBooking"/);
  assert.doesNotMatch(mainSource,/renderOpeningBooking/);
});

test('opening notice is claimed once and sent only after the server recounts the slot',()=>{
  assert.match(pagesSource,/import openingNotice from '\.\.\/\.\.\/\.\.\/netlify\/functions\/opening-notice\.mjs'/);
  assert.match(pagesSource,/'opening-notice': openingNotice/);
  assert.match(handlerSource,/onlyIfNew:true/);
  assert.match(handlerSource,/openingNoticeTargets/);
  assert.match(handlerSource,/opening-notice\/v6/);
  assert.match(handlerSource,/7b-opening-v6-/);
  assert.match(handlerSource,/await blobStore\.delete\(claimKey\)/);
  assert.match(handlerSource,/page=inbox/);
  assert.match(handlerSource,/mask\.fieldPaths=schedulePoll/);
  assert.match(handlerSource,/request\.method!=='POST'/);
  const reminderSource=readFileSync(new URL('../netlify/functions/poll-deadline-reminder.mjs', import.meta.url), 'utf8');
  const mainSource=readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(handlerSource,/scanOpeningNotices/);
  assert.doesNotMatch(reminderSource,/scanOpeningNotices/);
  assert.match(mainSource,/renderPoll\(\);setSync\('已同步','online'\);queueOpeningNoticeSync\(true\)/);
  assert.match(mainSource,/pendingOpeningInboxNotices\(state\.systemInbox,readOpeningNotified\(\)\)/);
  assert.match(mainSource,/queueOpeningNoticeSync\(true\);\r?\n  announceSyncedScore\(before\)/);
  assert.match(mainSource,/notificationPage==='inbox'/);
  assert.match(handlerSource,/page=inbox/);
  assert.match(handlerSource,/bookingText/);
  const room=openingRoomFromDocument({fields:{
    roster:{arrayValue:{values:[{mapValue:{fields:{id:{stringValue:'admin'},name:{stringValue:'建昱'}}}}]}},
    schedulePoll:{mapValue:{fields:{options:{arrayValue:{values:[{mapValue:{fields:{id:{stringValue:'wed'},date:{stringValue:'2026-12-16'}}}}]}}}}}
  }});
  assert.equal(room.roster[0].name,'建昱');
  assert.equal(room.schedulePoll.options[0].id,'wed');
});














