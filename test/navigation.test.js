import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const mainSource=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const adminNoticesSource=readFileSync(new URL('../src/admin-notices.js',import.meta.url),'utf8');
const styles=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
const manifest=readFileSync(new URL('../public/manifest.webmanifest',import.meta.url),'utf8');
const installIcons=['icon-180.png','icon-192.png','icon-512.png'].map(name=>readFileSync(new URL(`../public/icons/${name}`,import.meta.url)));
const nav=html.match(/<nav class="tabs">([\s\S]*?)<\/nav>/)?.[1]||'';

test('startup uses only the imported event end-time helper',()=>{
  assert.match(mainSource,/import \{[^}]*suggestedEventEndTime[^}]*\} from '\.\/next-event\.js'/);
  assert.doesNotMatch(mainSource,/\bsuggestedEndTime\(/);
  assert.match(mainSource,/pollEndTime'\)\.value=suggestedEventEndTime\(\$\('pollTime'\)\.value,0\)/);
});

test('a refresh does not reload itself when the service worker takes control',()=>{
  const registration=mainSource.match(/if\('serviceWorker'in navigator&&location\.protocol\.startsWith\('http'\)\)\{[\s\S]*?\n\}/)?.[0]||'';
  assert.match(registration,/const swRevision=BCM_VERSION/);
  assert.match(registration,/serviceWorker\.register\(`\.\/sw\.js\?v=\$\{swRevision\}`/);
  assert.doesNotMatch(registration,/controllerchange/);
  assert.doesNotMatch(registration,/location\.reload\(\)/);
});

test('boot shell can repair stale cached app versions without the module bundle',()=>{
  assert.match(html,/function bcmRefreshStaleAppShell\(\)/);
  assert.match(html,/fetch\(`\/package\.json\?_\=\$\{Date\.now\(\)\}`,\{cache:'no-store'\}\)/);
  assert.match(html,/keys\.filter\(key=>key\.startsWith\('7b-bcm-'\)\)\.map\(key=>caches\.delete\(key\)\)/);
  assert.match(html,/registration\.unregister\(\)/);
  assert.match(html,/url\.searchParams\.set\('_app',latest\)/);
});

test('puts a live score board first on the dashboard and keeps support content compact',()=>{
  const dashboard=html.match(/<section id="page0"[\s\S]*?<section id="page1"/)?.[0]||'';
  assert.ok(dashboard.indexOf('id="homeLiveScore"')<dashboard.indexOf('id="adminAnnouncement"'));
  assert.match(dashboard,/class="dashboard-priority-grid"[\s\S]*id="nextEventAnnouncement"[\s\S]*id="pollDeadlineAnnouncement"/);
  assert.match(dashboard,/class="dashboard-support-grid"[\s\S]*id="clubMetrics"[\s\S]*id="homeShuttleSummary"/);
  assert.match(mainSource,/function renderDashboardLiveScore\(/);
  assert.match(mainSource,/home-live-numbers/);
  assert.match(mainSource,/dashboardServingPlayerId\(match\)/);
  assert.match(styles,/#app \.home-live-board\{display:grid;grid-template-columns:minmax\(0,1fr\) auto minmax\(0,1fr\)/);
  assert.match(mainSource,/home-live-score-empty"><strong>目前沒有進行中的比賽<\/strong>/);
  assert.doesNotMatch(mainSource,/比賽開始後，比分會即時顯示在這裡/);
  assert.match(mainSource,/hasLiveMatch=!!match\?\.active&&match\?\.winner===null&&teams\.flat\(\)\.filter\(Boolean\)\.length===needed;/);
  assert.match(mainSource,/status=winner!==null\?'本場結束':official\?'比賽進行中':'等待正式開始'/);
});

test('renders the 7B icon without a white frame',()=>{
  assert.match(styles,/\.splash-logo,#app \.top \.brand-logo,#landing \.landing-brand img\{border:0!important;outline:0!important\}/);
  assert.doesNotMatch(styles,/\.splash-logo\{box-shadow:[^}]*0 0 0 8px rgba\(255,255,255/);
  assert.match(styles,/\.splash-logo\{box-shadow:none!important;filter:drop-shadow\(/);
  assert.doesNotMatch(html,/20260820-icon-blue-black/);
  assert.doesNotMatch(manifest,/20260820-icon-blue-black/);
  assert.match(html,/manifest\.webmanifest\?v=20260910-opaque-install-icon/);
  assert.equal((manifest.match(/20260910-opaque-install-icon/g)||[]).length,3);
  assert.ok(installIcons.every(icon=>icon[25]===2),'install icons must be opaque RGB PNGs so iOS cannot add a white backing edge');
});

test('keeps exactly eight primary navigation tabs',()=>{
  assert.equal((nav.match(/class="tab/g)||[]).length,8);
});

test('phone layout keeps long tabs and poll controls inside narrow cards',()=>{
  assert.match(styles,/BCM 2\.4\.32 — keep dense phone layouts inside their cards/);
  assert.match(styles,/#app \.tab\[data-page="6"\]\{[\s\S]*?font-size:\.64rem/);
  assert.match(styles,/#app \.poll-deadline-controls\{[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(styles,/#app \.poll-deadline-controls \.btn\{[\s\S]*?white-space:nowrap/);
  assert.match(styles,/#app \.home-match-team\{[\s\S]*?white-space:normal/);
});

test('iPhone date and time controls stay inside poll cards',()=>{
  assert.match(styles,/BCM 2\.4\.33 — contain iOS native date controls inside poll cards/);
  assert.match(styles,/#app #page6 input:is\(\[type="date"\],\[type="time"\],\[type="datetime-local"\]\)\{[\s\S]*?max-inline-size:100%/);
  assert.match(styles,/-webkit-appearance:none/);
  assert.match(styles,/@supports\(-webkit-touch-callout:none\)\{[\s\S]*?width:-webkit-fill-available/);
  assert.match(styles,/::-webkit-date-and-time-value\{[\s\S]*?text-align:center/);
});

test('places the vote submit button after all poll choices',()=>{
  const votingPanel=html.match(/<div id="pollVotingPanel"[\s\S]*?<div id="confirmEventPanel"/)?.[0]||'';
  const voterIndex=votingPanel.indexOf('id="pollVoter"');
  const optionsIndex=votingPanel.indexOf('id="pollOptions"');
  const submitIndex=votingPanel.indexOf('id="submitVote"');
  assert.ok(voterIndex>=0&&optionsIndex>voterIndex&&submitIndex>optionsIndex);
  assert.match(styles,/\.poll-submit-row\{[^}]*justify-content:flex-end/);
  assert.match(styles,/@media\(max-width:700px\)\{\.poll-submit-row \.btn\{width:100%/);
});

test('groups independently selectable time slots under one date',()=>{
  assert.match(mainSource,/const groupedOptions=new Map\(\)/);
  assert.match(mainSource,/class="poll-date-group"/);
  assert.match(mainSource,/class="poll-time-options"/);
  assert.match(mainSource,/class="poll-option poll-time-option/);
  assert.match(mainSource,/class="poll-slot-venue"/);
  assert.match(mainSource,/googleMapsLink\(o\.note,'查看場地'\)/);
  assert.match(styles,/\.poll-time-options\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(styles,/@media\(max-width:700px\)[^\n]*\.poll-time-options\{grid-template-columns:1fr\}/);
});

test('shows the six-player opening note only on weekend poll choices',()=>{
  assert.match(mainSource,/function pollDurationRule\(date,time\)/);
  assert.match(mainSource,/if\(weekend&&time==='11:00'\)return '滿五-六人開團\/五人11:00-13:00、六人11:00-14:00'/);
  assert.match(mainSource,/if\(weekend\)return '滿五-六人開團\/五人01:00-03:00、六人01:00-04:00'/);
  assert.match(mainSource,/4 人 01:00–03:00｜5–6 人 01:00–04:00/);
  assert.match(mainSource,/4 人 11:00–13:00｜5–6 人 11:00–14:00/);
  assert.match(mainSource,/pollDurationRule\(o\.date,o\.time\)/);
  assert.match(mainSource,/class="poll-duration-rule"/);
  assert.match(styles,/\.poll-duration-rule\{/);
  assert.doesNotMatch(mainSource,/<strong>\$\{esc\(`\$\{o\.time\|\|'未設定'\}\$\{o\.endTime\?`–\$\{o\.endTime\}`:''\}`\}\)<\/strong>/);
});

test('keeps detailed poll statistics private to administrators',()=>{
  assert.match(mainSource,/pollSummary'\)\.classList\.toggle\('hidden',!isHost\)/);
  assert.match(mainSource,/voterDetail=isHost\?/);
  assert.match(mainSource,/unavailableVoters=isHost\?/);
  assert.match(mainSource,/\$\{isHost\?`<span class="poll-count">\$\{unavailableCount\} 人<\/span>`:''\}/);
  assert.match(mainSource,/<span class="poll-count">\$\{count\}\/\$\{POLL_SLOT_CAPACITY\} 人\$\{full\?' · 額滿':''\}<\/span>/);
});

test('keeps the unavailable summary visible to administrators after the deadline',()=>{
  assert.match(mainSource,/options\.length&&\(!closed\|\|isHost\)\?/);
  assert.match(mainSource,/poll-unavailable-choice.*\$\{closed\?'disabled':''\}/);
});

test('non-chat pages return to the top instead of preserving a stale scroll position',()=>{
  const pageFlow=mainSource.slice(mainSource.indexOf('function page(n)'),mainSource.indexOf('function renderRoster()'));
  assert.match(pageFlow,/requestAnimationFrame\(\(\)=>window\.scrollTo\(0,0\)\)/);
});

test('missing-vote reminders use the full roster',()=>{
  assert.match(mainSource,/state\.roster\.map\(player=>player\.id\)/);
  assert.doesNotMatch(mainSource,/!isGuestPlayer\(player\)/);
});

test('keeps recruiting messages manual instead of opening them automatically',()=>{
  assert.match(html,/id="recruitingMessageBtn"[^>]*>💬 揪人訊息<\/button>/);
  assert.match(mainSource,/recruitingMessageBtn'\)\.onclick=\(\)=>openRecruitingDialog\(\)/);
  assert.doesNotMatch(mainSource,/maybeOpenRecruitingDialog/);
  assert.doesNotMatch(mainSource,/automatic:true/);
  assert.doesNotMatch(mainSource,/bcmRecruitingDialogV2/);
});

test('lets the admin edit participant count before confirming the next event',()=>{
  assert.match(html,/id="confirmParticipants"[^>]*type="number"[^>]*min="1"/);
  assert.match(mainSource,/participantCount=wholeAmount\(\$\('confirmParticipants'\)\?\.value\)/);
  assert.match(mainSource,/finalEvent=cleanNextEvent\(\{[^}]*participantCount,perPersonFee:finalFee/);
});

test('lets the admin publish a transfer account and members copy it',()=>{
  assert.match(html,/id="confirmTransferBankCode"[^>]*maxlength="3"/);
  assert.match(html,/id="confirmTransferAccount"[^>]*maxlength="40"/);
  assert.match(html,/id="editNextEventTransferBankCode"[^>]*maxlength="3"/);
  assert.match(html,/id="editNextEventTransferAccount"[^>]*maxlength="40"/);
  assert.match(mainSource,/\.\.\.cleanTransferDetails\(event\)/);
  assert.match(mainSource,/data-copy-next-event/);
  assert.match(mainSource,/navigator\.clipboard\.writeText\(account\)/);
  assert.match(mainSource,/favoriteTransferDetails:mergedTransfer/);
  assert.match(mainSource,/applyFavoriteTransferDetails\('editNextEventTransferBankCode','editNextEventTransferAccount'\)/);
  assert.match(mainSource,/已複製帳號，不包含銀行代碼/);
  assert.match(html,/id="saveConfirmTransferDetails"[^>]*>＋ 常用</);
  assert.match(html,/id="saveEditTransferDetails"[^>]*>＋ 常用</);
  assert.match(mainSource,/function saveFavoriteTransferDetailsFromInputs\(bankCodeId,accountId\)/);
  assert.match(mainSource,/saveConfirmTransferDetails'\)\.onclick/);
  assert.match(html,/id="confirmTransferOptions" class="venue-options hidden"/);
  assert.match(html,/id="editTransferOptions" class="venue-options hidden"/);
  assert.match(mainSource,/function favoriteTransferAccounts\(\)/);
  assert.match(mainSource,/function renderTransferOptions\(bankCodeId,accountId,panelId,open=false\)/);
  assert.match(mainSource,/for\(const\[bankCodeId,accountId,panelId\]of TRANSFER_PICKERS\)bindTransferPicker/);
});

test('lets the admin add players after voting closes and edit them later',()=>{
  assert.doesNotMatch(html,/id="confirmEventPlayers"/);
  assert.doesNotMatch(html,/id="editNextEventPlayers"/);
  assert.match(mainSource,/function pollParticipantIds\(optionId,poll=state\.schedulePoll\)/);
  assert.match(mainSource,/participantIds:cleanEventParticipantIds\(event\.participantIds\)/);
  assert.match(mainSource,/const participantIds=pollParticipantIds\(remoteOption\.id,poll\)/);
  assert.match(mainSource,/finalEvent=cleanNextEvent\(\{[^}]*participantIds/);
  assert.match(styles,/\.event-player-choices\{[^}]*display:grid/);
  assert.match(mainSource,/deadlineExpired&&isHost\?`<div class="poll-manual-controls">/);
  assert.match(mainSource,/data-add-manual-player/);
  assert.match(mainSource,/function addManualPollParticipant\(optionId\)/);
  assert.match(mainSource,/state\.schedulePoll\.manualParticipants=rows;archiveCurrentPoll\(\);renderPoll\(\);saveSoon\(\)/);
  assert.match(mainSource,/manualParticipants:cleanManualPollParticipants/);
  assert.doesNotMatch(html,/id="editNextEventPlayerField"[^>]*hidden/);
  assert.match(html,/id="editNextEventPlayerChoices" class="event-player-choices"/);
  assert.match(html,/id="editNextEventPlayerCount"/);
  assert.doesNotMatch(mainSource,/editNextEventPlayerField'\)\.classList\.toggle/);
  assert.match(mainSource,/renderEditorPlayerChoices\(event\.participantIds,updateNextEventEditFeePreview\)/);
  assert.match(mainSource,/renderEditorPlayerChoices\(\[\],updateNextEventCreateDefaults\)/);
  assert.match(mainSource,/participantIds=eventPlayerChoiceIds\('editNextEventPlayerChoices'\)/);
  assert.match(mainSource,/group\('球員',\[\.\.\.state\.roster,\.\.\.retired\]\)/);
  assert.match(styles,/\.event-player-choice:has\(input:checked\)\{/);
});

test('selected event players only raise the planned participant count',()=>{
  const sync=mainSource.slice(mainSource.indexOf('function syncParticipantCountFromChoices('),mainSource.indexOf('function renderEditorPlayerChoices('));
  assert.match(sync,/input\.min=Math\.max\(1,ids\.length\)/);
  assert.match(sync,/if\(ids\.length>wholeAmount\(input\.value\)\)input\.value=ids\.length/);
  assert.doesNotMatch(sync,/input\.value=ids\.length\|\|''/);
  assert.match(mainSource,/editNextEventParticipants'\)\.addEventListener\('change',clampParticipantCountToChoices\)/);
  assert.match(mainSource,/if\(participantCount<participantIds\.length\)return alert/);
});

test('next-event editor uses 24-hour time pickers and a collapsible transfer panel',()=>{
  for(const id of ['editNextEventTime','editNextEventEndTime']){
    assert.match(html,new RegExp(`id="${id}" class="time24-picker"`));
    assert.match(mainSource,new RegExp(`initTime24Picker\\('${id}'\\)`));
  }
  assert.match(mainSource,/Array\.from\(\{length:24\},\(_,h\)=>\{const time=`\$\{String\(h\)\.padStart\(2,'0'\)\}:00`/);
  assert.doesNotMatch(mainSource.slice(mainSource.indexOf('function initTime24Picker('),mainSource.indexOf('function historicalPollChoices(')),/minute/);
  assert.match(mainSource,/Object\.defineProperty\(box,'value',\{/);
  assert.match(html,/<details id="editNextEventTransferPanel"[^>]*next-event-fold/);
  assert.match(html,/id="editNextEventTransferSummary"/);
  assert.match(mainSource,/syncNextEventTransferPanel\(!transferDetails\.transferAccount\)/);
  assert.match(mainSource,/account\.dispatchEvent\(new Event\('change'\)\)/);
});

test('upgrades the legacy noon venue name in current polls, history, and announcements',()=>{
  assert.match(mainSource,/function normalizeVenueName\(value\)/);
  assert.match(mainSource,/name\.trim\(\)==='飛颺'\?'飛颺羽球館':name/);
  assert.match(mainSource,/options:\(Array\.isArray\(d\.schedulePoll\?\.options\)\?d\.schedulePoll\.options:\[\]\)\.map\(o=>\(\{\.\.\.o,note:String\(o\.note\|\|''\)\.trim\(\)==='飛颺'\?'飛颺羽球館'/);
  assert.match(mainSource,/options:row\.options\.slice\(0,40\)\.map\(cleanPollOption\)/);
  assert.match(mainSource,/location:normalizeVenueName\(event\.location\)/);
});

test('keeps previous poll results inside the new-event dialog',()=>{
  assert.doesNotMatch(html,/id="confirmPollRound"/);
  assert.match(html,/id="editNextEventPollOption"/);
  assert.match(html,/從歷史投票帶入（選填）/);
  assert.match(mainSource,/pollHistory:cleanPollHistory\(src\.pollHistory\)/);
  assert.match(mainSource,/function archiveCurrentPoll\(\)/);
  assert.match(mainSource,/archiveCurrentPoll\(\);state\.schedulePoll=/);
  assert.match(mainSource,/function historicalPollChoices\(\)/);
  assert.match(mainSource,/function taipeiDateKey\(now=Date\.now\(\)\)/);
  assert.match(mainSource,/function cleanPollHistory\(rows,today=taipeiDateKey\(\)\)/);
  assert.match(mainSource,/prunePollHistoryRows\(normalized,today\)\.slice\(-8\)/);
  assert.match(mainSource,/function historicalPollChoices\(\)\{const today=taipeiDateKey\(\)/);
  assert.match(mainSource,/function applyHistoricalPollChoice\(\)/);
  assert.match(mainSource,/editNextEventPollOption'\)\.addEventListener\('change',applyHistoricalPollChoice\)/);
  assert.match(mainSource,/participantIds=eventPlayerChoiceIds\('editNextEventPlayerChoices'\)/);
  assert.match(mainSource,/optionId:historyChoice\?\.option\.id\|\|''/);
  assert.match(mainSource,/confirmEventPanel'\)\.style\.display=!options\.length\?'none':''/);
});

test('publishing an event does not close or clear the active poll',()=>{
  assert.match(html,/從投票建立球局/);
  assert.match(html,/id="confirmNextEvent"[^>]*>確認建立球局</);
  const publishFlow=mainSource.slice(mainSource.indexOf('async function confirmNextEvent()'),mainSource.indexOf('async function startNewPoll()'));
  assert.match(publishFlow,/投票仍會持續到原訂截止時間/);
  assert.match(publishFlow,/tx\.update\(roomRef,\{nextEvent:finalEvent,nextEvents,updatedAt:serverTimestamp\(\)\}\)/);
  assert.doesNotMatch(publishFlow,/archiveCurrentPoll\(\)/);
  assert.doesNotMatch(publishFlow,/schedulePoll:\{status:'closed'/);
  assert.doesNotMatch(publishFlow,/state\.schedulePoll=\{status:'closed'/);
});

test('labels historical poll choices by date, venue, and vote count and leaves the end time to the admin',()=>{
  assert.match(mainSource,/function historicalPollChoiceLabel\(choice\)/);
  assert.match(mainSource,/\(\$\{pollParticipantCount\(option\.id,poll\)\}\)`/);
  assert.doesNotMatch(mainSource.slice(mainSource.indexOf('function historicalPollChoiceLabel'),mainSource.indexOf('function renderHistoricalPollChoices')),/time|endTime/);
  assert.match(mainSource,/historicalPollChoiceLabel\(choice\)/);
  assert.match(mainSource,/if\(nextEventEditorMode!=='create'\|\|selectedHistoricalPollChoice\(\)\)return;/);
  assert.match(mainSource,/\$\('editNextEventEndTime'\)\.value='';\$\('editNextEventLocation'\)\.value=option\.note/);
  assert.match(mainSource,/function updateNextEventCreateEndTimeDefault\(\)/);
  assert.match(mainSource,/suggestedEventEndTime\(start,participants\)/);
  assert.doesNotMatch(mainSource,/option\.endTime\|\|suggestedEventEndTime/);
  assert.match(mainSource,/editNextEventParticipants'\)\.addEventListener\('input',updateNextEventCreateDefaults\)/);
  assert.match(mainSource,/editNextEventTime'\)\.addEventListener\('change',updateNextEventCreateEndTimeDefault\)/);
  assert.match(html,/id="editNextEventEndTime" class="time24-picker"/);
  assert.doesNotMatch(html,/id="editNextEventEndTime"[^>]*readonly/);
});

test('the player card scrolls its body while the close button stays outside that scroller',()=>{
  assert.match(html,/id="editModal"[\s\S]*class="player-modal-toolbar"[\s\S]*class="player-modal-body"/);
  assert.match(html,/class="player-modal-body"[\s\S]*id="closeEdit"/);
  const card=styles.match(/body>\.modal \.player-profile-modal-card\{[^}]+\}/)?.[0]||'';
  const toolbar=styles.match(/\.player-modal-toolbar\{[^}]+\}/)?.[0]||'';
  const body=styles.match(/\.player-modal-body\{[^}]+\}/)?.[0]||'';
  assert.match(card,/overflow:hidden/);
  assert.match(card,/touch-action:pan-y/);
  assert.doesNotMatch(toolbar,/position:\s*sticky/);
  assert.match(toolbar,/position:absolute/);
  assert.match(body,/overflow-x:hidden/);
  assert.match(body,/overflow-y:auto/);
  assert.match(body,/touch-action:pan-y/);
  assert.match(body,/overflow-anchor:none/);
  assert.match(styles,/#editModal\{overflow:hidden;overscroll-behavior:none;touch-action:pan-y\}/);
  assert.match(mainSource,/querySelector\('\.player-modal-body'\)/);
  assert.match(mainSource,/scroller\.scrollLeft=0/);
});

test('locks the page behind the next-event editor while the dialog remains scrollable',()=>{
  assert.match(mainSource,/function setNextEventEditorOpen\(open\)/);
  assert.match(mainSource,/body\.style\.top=`-\$\{nextEventEditorScrollY\}px`/);
  assert.match(mainSource,/body\.classList\.add\('next-event-modal-open'\)/);
  assert.match(mainSource,/body\.classList\.remove\('next-event-modal-open'\);body\.style\.top=''/);
  assert.match(mainSource,/window\.scrollTo\(0,nextEventEditorScrollY\)/);
  assert.match(styles,/body\.next-event-modal-open\{[^}]*position:fixed;[^}]*overflow:hidden/);
  assert.match(styles,/#nextEventEditModal\{overscroll-behavior:contain\}/);
});

test('the page stops at its bottom without exposing overscroll whitespace',()=>{
  assert.match(styles,/html\{overscroll-behavior:none\}/);
  assert.match(styles,/body\{min-height:100dvh;overscroll-behavior-y:none\}/);
});

test('keeps and renders multiple upcoming events without overwriting older announcements',()=>{
  assert.match(mainSource,/nextEvent:null,nextEvents:\[\]/);
  assert.match(mainSource,/function normalizeNextEvents\(source=\{\}\)/);
  assert.match(mainSource,/events\.map\(e=>/);
  assert.match(mainSource,/state\.nextEvents=upsertNextEvent\(previousEvents,updatedEvent\)/);
  assert.match(mainSource,/tx\.update\(roomRef,\{nextEvent:finalEvent,nextEvents/);
  assert.match(mainSource,/state\.nextEvents=events\.filter\(event=>event\.id!==target\.id\);state\.nextEvent=primaryNextEvent/);
  assert.match(mainSource,/events\.map\(e=>\{const participantIds=[\s\S]*?costs=sessionCombinedCosts\(e\)[\s\S]*?perPersonFee=costs\.editable&&costs\.share\?costs\.share:\(e\.sessionFee\?\.amount\|\|\(costs\.applies\?costs\.share:wholeAmount\(e\.perPersonFee\)\)\),\{transferBankCode,transferAccount\}=cleanTransferDetails\(e\)/);
  assert.match(mainSource,/shuttleEdit=costs\.editable&&isHost\?sessionShuttleEditState\(e\):null,shuttleUsage=!costs\.showShuttle\?'':shuttleEdit\?`<label class="next-event-shuttle-usage">🏸 本場使用 <input class="next-event-shuttle-used"[^>]*data-event-id="\$\{esc\(e\.id\)\}"[^>]*data-session-shuttle-used value="\$\{shuttleEdit\.used\}"> 顆<\/label>`:`<div class="next-event-shuttle-usage">🏸 本場使用 \$\{formatMoney\(costs\.used\)\} 顆<\/div>`/);
  assert.match(mainSource,/payment=perPersonFee\?`<div class="next-event-payment">場租及球費 <strong class="next-event-fee-amount">\$\{formatMoney\(perPersonFee\)\} 元<\/strong><\/div>`:''/);
  assert.match(mainSource,/data-copy-next-event="\$\{esc\(e\.id\)\}">複製帳號<\/button>/);
  assert.doesNotMatch(mainSource,/>只複製帳號<\/button>/);
});

test('lets a claimed participant report an event payment and an admin confirm it',()=>{
  assert.match(mainSource,/paymentOpen=canReportEventPayment\(e\.date,localDateKey\(\)\)/);
  assert.match(mainSource,/\$\{!paymentOpen\|\|myStatus==='confirmed'\?'disabled':''\}/);
  assert.match(mainSource,/if\(!event\|\|!canReportEventPayment\(event\.date,localDateKey\(\)\)\)return/);
  assert.match(mainSource,/data-event-payment-report/);
  assert.match(styles,/#app \.event-payment-report:disabled:not\(\.confirmed\)\{opacity:\.45\}/);
  assert.match(mainSource,/data-event-payment-confirm/);
  assert.match(mainSource,/data-event-payment-reject/);
  assert.match(mainSource,/async function writeNextEventPayment\(eventId,playerId,status\)/);
  assert.match(mainSource,/decoded\.roster\.find\(item=>item\.id===playerId&&playerOwnerHashes\(item\)\.includes\(selfHash\)\)/);
  assert.match(styles,/#app \.event-payment-report\.confirmed\{[^}]*color:#bff6dc/);
});

test('lets administrators claim their own player identity',()=>{
  assert.match(mainSource,/claimable=!!p&&!ownerHashes\.includes\(selfHash\)/);
  assert.doesNotMatch(mainSource,/claimable=!isHost&&p&&!editable/);
  assert.match(mainSource,/\$\('claimPlayer'\)\.onclick=claimEditedPlayer/);
});

test('ending the session notifies played players with a copyable account and payment report',()=>{
  assert.match(mainSource,/const feeNotice=snapshotSessionFee\(\);\s*await slimRoomHistoryIfNeeded\(\);\s*await saveNow\(\)/);
  assert.match(mainSource,/const event=currentSessionEvent\(\),playerIds=sessionPlayedParticipantIds\(\),costs=sessionCombinedCosts\(event\)/);
  assert.match(mainSource,/pushApi\('session-fee-notice',[\s\S]*?noticeId:notice\.noticeAt/);
  assert.match(mainSource,/const feeMessage=await sessionFeePushMessage\(feeNotice\)/);
  assert.match(mainSource,/const notificationEvent=notificationUrl\?\.searchParams\.get\('event'\)\|\|requestParams\.get\('event'\)\|\|'';/);
  assert.match(mainSource,/if\(notificationPage==='payment'&&notificationEvent\)openSessionFeeModal\(notificationEvent\)/);
  assert.match(mainSource,/function renderSessionFeeModal\(\)[\s\S]*?data-copy-next-event[\s\S]*?data-event-payment-report/);
  assert.match(html,/id="sessionFeeModal"[\s\S]*?id="sessionFeeBody"[\s\S]*?id="closeSessionFee"/);
  assert.match(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),/actions:Array\.isArray\(data\.actions\)\?data\.actions\.slice\(0,2\):\[\]/);
});

test('club announcements blend into the dashboard with a visible accent',()=>{
  assert.match(styles,/BCM 2\.4\.49 — unmistakable integrated club notice/);
  assert.match(styles,/#app \.admin-announcement\{[\s\S]*?border-left:6px solid #ffc84d[\s\S]*?rgba\(8,43,65,\.30\)/);
  assert.match(styles,/content:"CLUB NOTICE"/);
  assert.match(styles,/#app \.admin-announcement h3\{[\s\S]*?color:#ffdc82[\s\S]*?font-size:1\.27rem/);
});

test('keeps chat in primary navigation and removes backup from it',()=>{
  assert.match(nav,/data-page="8">聊天/);
  assert.doesNotMatch(nav,/data-page="7"/);
});

test('places chat second and marks court as hidden for viewers',()=>{
  const pages=[...nav.matchAll(/data-page="(\d+)"/g)].map(match=>match[1]);
  assert.deepEqual(pages.slice(0,2),['0','8']);
  assert.ok(pages.indexOf('4')<pages.indexOf('5'),'戰績 must appear before 紀錄');
  assert.match(nav,/class="tab viewer-hidden-tab" data-page="3">場上/);
});

test('removes the old score remote and test mode and offers practice matches that skip stats',()=>{
  const moreMenu=html.match(/id="roomMoreMenu"[\s\S]*?<\/details>\s*<\/div>/)?.[0]||'';
  assert.doesNotMatch(moreMenu,/id="scoreRemoteBtn"/);
  for(const id of ['testModeToggle','scoreTestModeToggle','testQuickWin','testWinA','testWinB','testModeBanner'])assert.doesNotMatch(html,new RegExp(`id="${id}"`));
  assert.doesNotMatch(mainSource,/testModeRevision|currentTestModeEnabled|toggleTestMode|finishTestMatch|randomTestLineup|testCompleted/);
  assert.doesNotMatch(styles,/test-mode-on|\.test-quick-win|test-record/);
  assert.match(styles,/immersive-mode \.score-head \.score-actions>button:not\(#fullscreenScore\):not\(#officialStartScore\):not\(#undo\):not\(#syncSessionScore\):not\(#scoreGenderGrouping\)/);
  assert.match(styles,/\.score-view\.immersive-mode #scoreGenderGrouping\{[^}]*position:fixed;[^}]*bottom:calc\(10px/);
  assert.match(styles,/\.score-view\.immersive-mode\.singles-match #scoreGenderGrouping,[\s\S]{0,90}display:none/);
  assert.match(html,/id="startPracticeMatch"[^>]*>練習賽<\/button><button id="startMatch" class="btn primary">開始比賽<\/button>/);
  assert.match(html,/id="startNextPractice"[^>]*>練習賽<\/button><button id="startNext" class="btn primary">下一場<\/button>/);
  assert.match(html,/id="practiceBadge" class="practice-badge hidden">練習賽<\/span>/);
  assert.match(mainSource,/\$\('startMatch'\)\.onclick=\(\)=>startMatch\(\);\$\('startPracticeMatch'\)\.onclick=\(\)=>startMatch\(\{practice:true\}\)/);
  assert.match(mainSource,/\$\('startNext'\)\.onclick=\(\)=>startNext\(\{practice:!!state\.match\.practice\}\);\$\('startNextPractice'\)\.onclick=\(\)=>startNext\(\{practice:true\}\)/);
  assert.match(mainSource,/startNext\(\{practice:!!state\.match\.practice\}\);return true/);
  assert.match(mainSource,/function scoredHistory\(\)\{return state\.history\.filter\(h=>!h\.practice\)\}/);
  assert.match(mainSource,/\}\)\.filter\(h=>!h\.testMode\):\[\]/);
  assert.match(mainSource,/practice:!!m\.practice\|\|!!m\.testMode/);
  assert.match(mainSource,/serveRuns:longestServeRuns\(\{format,players:m\.players,rallies:m\.rallies\}\),\.\.\.\(m\.practice\?\{practice:true\}:\{\}\)\}\)/);
  assert.match(mainSource,/renderAll\(\);\s*if\(isHost\)bumpLineupRevision\(\);\s*if\(isHost\)saveLiveScoreSoon\(\);[\s\S]{0,200}?if\(firstCompletion\)\{archiveUnsyncedHistory\(\)/);
  assert.match(mainSource,/function selectablePlayerIds\(\)\{return state\.attendance\}/);
  assert.match(mainSource,/function options\(selected=''\).*selectablePlayerIds\(\)\.map/);
  assert.match(mainSource,/attendance:selectablePlayerIds\(\)/);
  assert.match(mainSource,/shuffle\(selectablePlayerIds\(\)\)\.slice\(0,needed\)/);
  assert.match(mainSource,/if\(!winners\.every\(id=>vals\.includes\(id\)\)\)return alert/);
  assert.match(mainSource,/const recent = recordedGames\.slice\(-3\)\.reverse\(\)/);
  assert.match(mainSource,/function officialHistoryGroups\(\)\{[\s\S]*?filter\(\(\{match\}\)=>!match\.practice\)/);
  assert.match(mainSource,/if\(!match\?\.active\|\|!match\.startedAt\|\|match\.practice\)return null/);
  assert.doesNotMatch(mainSource,/scoreRemoteStartPressAt=0;markMatchOfficialStarted\(new Date\(\)\.toISOString\(\)\);return/);
  assert.match(mainSource,/function markMatchOfficialStarted\(requestedAt\)[\s\S]*?match\.startedAt=/);
  assert.match(mainSource,/function handleRemoteFullscreenCommand[\s\S]*?return markMatchOfficialStarted\(data\.fullscreenCommand\.clientCreatedAt\|\|data\.fullscreenCommand\.createdAt\)/);
});

test('keeps only the requested controls in normal score mode',()=>{
  const scoreActions=html.match(/<div class="score-actions">([\s\S]*?)<\/div>\s*<\/header>/)?.[1]||'';
  for(const id of ['randomThemeToggle','scoreGenderGrouping','fullscreenScore','refreshApp','syncSessionScore','undo','exitScore'])assert.match(scoreActions,new RegExp(`id="${id}"`));
  assert.match(scoreActions,/id="scoreTheme"/);
  for(const id of ['voiceToggle','speakerTest','scoreRemoteQuickBtn','audioHelp'])assert.doesNotMatch(scoreActions,new RegExp(`id="${id}"`));
});

test('enters fullscreen whenever a match starts',()=>{
  const startMatchSource=mainSource.match(/function startMatch\(\{practice=false\}=\{\}\)\{[\s\S]*?\nfunction finishMatch/)?.[0]||'';
  const startNextSource=mainSource.match(/function startNext\(\{practice=false\}=\{\}\)\{[\s\S]*?\n\}/)?.[0]||'';
  assert.match(startMatchSource,/renderDashboard\(\);void enterScoreFullscreen\(\)/);
  assert.match(startNextSource,/renderAll\(\);void enterScoreFullscreen\(\)/);
  assert.match(mainSource,/async function enterScoreFullscreen\(\)\{[\s\S]*?requestFullscreen/);
  assert.match(mainSource,/if\(enter\)\{try\{await enter\.call\(fullscreenScoreView\)/);
  assert.match(mainSource,/catch\{\}\}\s*fullscreenScoreView\?\.classList\.add\('immersive-mode'\)/);
});

test('removes the bottom server-selection bar from score mode',()=>{
  assert.match(styles,/\.score-view \.score-foot\s*\{display:none\}/);
});

test('turns a short touch into one immediate button click without breaking scroll gestures',()=>{
  const fastTapSource=readFileSync(new URL('../src/fast-tap.js',import.meta.url),'utf8');
  assert.match(mainSource,/createFastTapGuard\(/);
  assert.match(fastTapSource,/export function fastTapButton\(target\)/);
  assert.match(fastTapSource,/\['touch','pen'\]\.includes\(event\.pointerType\)/);
  assert.match(fastTapSource,/now-current\.at>650/);
  assert.match(fastTapSource,/Math\.hypot\(event\.clientX-current\.x,event\.clientY-current\.y\)>12/);
  assert.match(fastTapSource,/suppressNativeClick=true/);
  assert.doesNotMatch(fastTapSource,/performance\.now\(\)\+700/);
  assert.match(mainSource,/function handleScoreRemoteVirtualClick\(event\)\{\s*if\(fastTapGuard\.dispatching\)return;/);
  assert.match(mainSource,/event\.preventDefault\(\);event\.stopImmediatePropagation\(\)/);
});

test('provides a direct new event flow without changing the poll',()=>{
  assert.match(html,/id="directNewEventBtn"[^>]*>＋ 新增球局<\/button>/);
  const directFlow=mainSource.slice(mainSource.indexOf('function openDirectNextEventCreator()'),mainSource.indexOf('function closeNextEventEditor()'));
  assert.doesNotMatch(directFlow,/schedulePoll/);
  assert.match(mainSource,/投票內容未變更/);
});

test('keeps the Android remote session active after a match finishes so it can undo',()=>{
  assert.match(mainSource,/updateRemoteSession\?\.\(roomId,isHost,!!match\.active,/);
  assert.doesNotMatch(mainSource,/updateRemoteSession\?\.\(roomId,isHost,ready,/);
});

test('offers ending today session at the bottom right of the finished match page',()=>{
  assert.match(html,/class="result-footer"><button id="resultSyncSessionBtn"[^>]*>同步<\/button><button id="resultEndSessionBtn"[^>]*>結束球局<\/button>/);
  assert.match(mainSource,/resultEndSessionBtn'\)\.onclick=\(\)=>endTodaySession\(\$\('resultEndSessionBtn'\)\)/);
  assert.match(styles,/#resultModal \.result-footer\{[^}]*justify-content:flex-end/);
  assert.match(styles,/#resultModal #resultEndSessionBtn\{margin-left:0\}/);
});

test('lays out finished-match primary actions below teams and returns close to court',()=>{
  assert.match(html,/class="result-tools"><button id="resultGenderGrouping"[\s\S]*?id="shuffleNext"[\s\S]*?id="resultReturnShuttle"[\s\S]*?id="resultUseShuttle"[\s\S]*?id="closeResult"/);
  assert.match(html,/class="next-grid"[\s\S]*?class="result-main-actions host-only"><button id="undoFinishedMatch"[^>]*>撤銷上一分<\/button><button id="startNextPractice"[^>]*>練習賽<\/button><button id="startNext"[^>]*>下一場<\/button>/);
  assert.match(html,/id="endMatchBtn"[^>]*>結束比賽<\/button>/);
  assert.match(styles,/#resultModal \.result-main-actions \.btn\{[^}]*min-height:72px[^}]*font-size:1\.3rem/);
  assert.match(styles,/#resultModal \.result-end-match\{[^}]*width:100%/);
  assert.match(styles,/#resultModal \.result-tools \.btn\{[^}]*min-width:58px[^}]*min-height:54px/);
  assert.match(mainSource,/async function returnFromResultToCourt\(\)\{[\s\S]*?scoreViewRequested=false;[\s\S]*?await exitScoreFullscreen\(\);[\s\S]*?renderScore\(\);[\s\S]*?page\(3\)/);
  assert.match(mainSource,/\$\('closeResult'\)\.onclick=returnFromResultToCourt/);
  assert.match(mainSource,/\$\('endMatchBtn'\)\.onclick=endFinishedMatchAndReturnToCourt/);
  assert.match(mainSource,/async function endFinishedMatchAndReturnToCourt\(\)\{[\s\S]*?m\.winner!==null[\s\S]*?state\.match=\{\.\.\.initialState\(\)\.match,format:normalizeMatchFormat\(m\.format\),syncEpoch:nextMatchEpoch\(m\),scorerDevice:scoreDeviceId\}[\s\S]*?checkpointNewMatch\(\)[\s\S]*?page\(3\)/);
  assert.doesNotMatch(mainSource,/async function endFinishedMatchAndReturnToCourt\(\)\{[\s\S]*?state\.history/);
});

test('opens backup center from the more menu',()=>{
  assert.match(html,/id="backupCenterBtn"[^>]*>☁️ 備份中心<\/button>/);
});

test('opens admin shuttle tube management from the more menu',()=>{
  assert.match(html,/id="shuttleTubeManagerBtn"[^>]*host-only[^>]*>🏸 球桶管理<\/button>/);
  assert.match(html,/id="shuttleTubeModal"/);
});

test('keeps one unified roster while shuttle costs use completed-match participants',()=>{
  assert.match(html,/id="newPlayerBirthday"[^>]*type="date"/);
  assert.doesNotMatch(html,/id="newPlayerBirthMonth"|id="newPlayerBirthDay"/);
  assert.doesNotMatch(html,/id="newPlayerType"/);
  assert.doesNotMatch(html,/id="membershipAdminSection"/);
  assert.doesNotMatch(html,/id="editMemberType"/);
  assert.doesNotMatch(mainSource,/splitPlayersByMembership\(rows\)/);
  assert.match(mainSource,/function shuttleParticipantCount\(\)/);
  assert.match(mainSource,/function sessionPlayedParticipantIds\(dateKey=localDateKey\(\)\)/);
  assert.match(mainSource,/playedParticipantIds\(\(state\.history\|\|\[\]\)\.filter\(match=>historyDate\(match\)===dateKey\)\)/);
  assert.doesNotMatch(mainSource,/shuttleParticipantCount\(\)\|\|wholeAmount\(event\?\.participantCount\)/);
  assert.match(mainSource,/完成比賽即計入，退席後不扣除；購球者若參與也計入/);
  assert.match(mainSource,/sessionPlayers\.has\(claimedId\)/);
  assert.match(mainSource,/購球者若參與也計入/);
  assert.match(adminNoticesSource,/球費＝本場使用顆數 ×（球桶價格 ÷ 12）÷ 本場參與人數/);
  assert.doesNotMatch(mainSource,/「\$\{tube\.name\}」剩餘 \$\{tube\.remainingShuttles\} 顆/);
  assert.match(styles,/#app \.player-add-row\{grid-template-columns:minmax\(0,1\.2fr\)/);
});

test('shows refresh without a visible favorite control and keeps low-frequency actions collapsed',()=>{
  const favoriteIndex=html.indexOf('id="favoriteRoomBtn"'),refreshIndex=html.indexOf('id="refreshAppMenu"'),moreButtonIndex=html.indexOf('id="roomMoreBtn"'),moreIndex=html.indexOf('id="roomMoreMenu"'),advancedIndex=html.indexOf('id="roomMoreAdvanced"',moreIndex);
  const primary=html.match(/<div class="room-more-primary">([\s\S]*?)<\/div>\s*<\/div>/)?.[1]||'';
  assert.ok(favoriteIndex>=0&&refreshIndex>favoriteIndex&&moreButtonIndex>refreshIndex&&moreIndex>moreButtonIndex&&advancedIndex>moreIndex);
  assert.match(html,/id="favoriteRoomBtn" class="btn hidden"[^>]*aria-hidden="true"/);
  assert.match(html,/id="refreshAppMenu"[^>]*>↻ 重新整理<\/button>/);
  assert.doesNotMatch(primary,/id="refreshAppMenu"/);
  assert.ok((primary.match(/<button/g)||[]).length<=8);
  assert.match(primary,/id="systemInboxBtn"/);
  assert.match(html,/id="roomMoreAdvanced"[^>]*class="room-more-advanced"/);
  const otherSettings=html.match(/<details id="roomMoreAdvanced"[\s\S]*?<\/details>/)?.[0]||'';
  assert.doesNotMatch(html,/id="roomSettings"/);
  assert.match(primary,/id="shuttleTubeManagerBtn"/);
  assert.match(otherSettings,/<summary>⚙️ 其他設定<\/summary>/);
  assert.match(otherSettings,/id="leaveBtn"/);
  assert.doesNotMatch(otherSettings,/id="shuttleTubeManagerBtn"/);
  assert.doesNotMatch(primary,/id="leaveBtn"/);
});

test('automatically returns infrequent visitors to their last successful room',()=>{
  assert.doesNotMatch(html,/開啟 App 時自動回到上次球局/);
  assert.match(html,/id="autoReturnRoom" hidden aria-hidden="true"/);
  assert.match(mainSource,/if\(localStorage\.getItem\(ROOM_STAY_LOGGED_OUT_KEY\)!=='1'\)localStorage\.setItem\(ROOM_AUTO_KEY,'1'\)/);
  assert.match(mainSource,/rememberLastRoomId\(id\);localStorage\.setItem\(ROOM_AUTO_KEY,'1'\);localStorage\.removeItem\(ROOM_STAY_LOGGED_OUT_KEY\);navigator\.storage\?\.persist/);
  assert.match(mainSource,/document\.cookie=`\$\{LAST_ROOM_KEY\}=\$\{encodeURIComponent\(id\)\}; Max-Age=34560000/);
  assert.match(mainSource,/\$\('leaveBtn'\)\.addEventListener\('click',\(\)=>\{localStorage\.setItem\(ROOM_STAY_LOGGED_OUT_KEY,'1'\);localStorage\.setItem\(ROOM_AUTO_KEY,'0'\)/);
  assert.match(mainSource,/else if\(!skipAutoOnce&&localStorage\.getItem\(ROOM_AUTO_KEY\)==='1'\)\{const lastId=lastRoomId\(\);if\(lastId\)setTimeout\(\(\)=>openSavedRoom\(lastId\),180\)\}/);
});

test('chat identity is claimed and cannot be selected from a player list',()=>{
  assert.match(html,/id="chatIdentity"/);
  assert.match(html,/id="chatClaimHelp"/);
  assert.match(html,/class="chat-identity-row hidden" aria-hidden="true"/);
  assert.doesNotMatch(html,/id="chatPlayer"/);
});

test('chat uses a fixed conversation layout with a contained mention picker',()=>{
  assert.match(styles,/\.chat-page\{[\s\S]*display:flex;[\s\S]*height:calc\(100dvh - 152px\)/);
  assert.match(styles,/#app:has\(> \.chat-page:not\(\.hidden\)\)\{padding-bottom:0\}/);
  assert.match(styles,/\.chat-messages\{[\s\S]*flex:1 1 auto;[\s\S]*overscroll-behavior:contain/);
  assert.match(styles,/\.chat-autocomplete\{[\s\S]*position:absolute;[\s\S]*overflow-y:auto;[\s\S]*overscroll-behavior:contain/);
  assert.match(styles,/\.chat-composer\{padding:9px 9px max\(9px,env\(safe-area-inset-bottom\)\)\}/);
});

test('chat polls quickly only while the chat page is open',()=>{
  assert.doesNotMatch(mainSource,/setInterval\(load,1200\)/);
  assert.match(mainSource,/CHAT_POLL_VISIBLE_MS=4000,CHAT_POLL_BACKGROUND_MS=60000/);
  assert.match(mainSource,/if\(document\.hidden\)return;\s*const interval=chatPageVisible\(\)\?CHAT_POLL_VISIBLE_MS:CHAT_POLL_BACKGROUND_MS/);
  assert.match(mainSource,/document\.addEventListener\('visibilitychange',refresh\)/);
  assert.match(mainSource,/if\(!requestedAndroidRemote\)startChatSync\(\)/);
});

test('chat supports image, GIF and short-video attachments',()=>{
  assert.match(html,/<label id="chatAttach"[^>]*>[\s\S]*id="chatMediaFile"[^>]*accept="[^"]*image\/gif[^"]*video\/mp4/);
  assert.match(html,/id="chatMediaPreview"/);
  assert.match(mainSource,/uploadChatMedia/);
  assert.doesNotMatch(mainSource,/\$\('chatAttach'\)\.onclick=.*chatMediaFile.*click/);
  assert.match(styles,/\.chat-media-file\{[\s\S]*position:absolute/);
});

test('chat renders optimistic messages before the network request completes',()=>{
  const optimisticIndex=mainSource.indexOf('chatMessages=[...chatMessages,optimisticMessage]');
  const requestIndex=mainSource.indexOf("pushApi('chat-mention'",optimisticIndex);
  assert.ok(optimisticIndex>=0&&requestIndex>optimisticIndex);
});

test('chat keeps its composer visible above mobile keyboards',()=>{
  assert.match(mainSource,/visualViewport\?\.\addEventListener\('resize',syncChatKeyboardViewport\)/);
  assert.match(styles,/html\.chat-keyboard-open \.chat-composer/);
  assert.match(styles,/--chat-keyboard-offset/);
});

test('chat preserves unchanged media elements between sync polls',()=>{
  assert.match(mainSource,/const nextMessagesRenderKey=currentChatMessagesRenderKey\(\),messagesChanged=/);
  assert.match(mainSource,/if\(messagesChanged\)list\.innerHTML=chatMessages\.map/);
  assert.match(mainSource,/messagesChanged&&wasNearBottom/);
});

test('chat opens instantly at the latest message without jumping to the top',()=>{
  const pageFlow=mainSource.slice(mainSource.indexOf('function page(n)'),mainSource.indexOf('function renderRoster()'));
  assert.match(pageFlow,/if\(n===8\)\{[\s\S]*scrollChatToLatest\(\)/);
  assert.match(mainSource,/function scrollChatToLatest\(\)[\s\S]*list\.scrollTop=list\.scrollHeight/);
  assert.match(mainSource,/requestAnimationFrame\(\(\)=>requestAnimationFrame\(scroll\)\)/);
  assert.match(mainSource,/addEventListener\('load',scroll,\{once:true\}\)/);
  assert.match(styles,/\.chat-messages\{[\s\S]*scroll-behavior:auto;[\s\S]*overflow-anchor:none/);
});

test('uses the current upcoming event in the poll page instead of an expired legacy event',()=>{
  assert.match(mainSource,/function primaryNextEvent\(source=state\)/);
  assert.match(mainSource,/activeEvent=primaryNextEvent\(\)/);
  assert.match(mainSource,/editNextEventFromPoll'\)\.onclick=\(\)=>openNextEventEditor\(primaryNextEvent\(\)\?\.id\|\|''\)/);
  assert.match(mainSource,/fallback=primaryNextEvent\(\{nextEvents:events\}\)/);
});

test('chat restores cached messages before refreshing from the server',()=>{
  const syncFlow=mainSource.slice(mainSource.indexOf('function startChatSync()'),mainSource.indexOf('async function sendChatMessage()'));
  assert.match(mainSource,/const CHAT_CACHE_PREFIX='bcmChatMessagesV1:'/);
  assert.match(syncFlow,/chatMessages=readCachedChatMessages\(roomId\);\s*renderChat\(\);/);
  assert.doesNotMatch(syncFlow,/chatMessages=\[\]/);
  assert.match(syncFlow,/chatMessages=mergeServerChatMessages\(result\.messages\);\s*cacheChatMessages\(roomId\);/);
});

test('editing the next event updates the announcement without another push',()=>{
  const editFlow=mainSource.slice(mainSource.indexOf('async function saveNextEventEdits()'),mainSource.indexOf('async function confirmNextEvent()'));
  assert.match(html,/id="saveNextEventEdits"[^>]*>儲存公告<\/button>/);
  assert.match(editFlow,/publishedAt=creating\?new Date\(\)\.toISOString\(\):\(previous\?\.publishedAt\|\|new Date\(\)\.toISOString\(\)\)/);
  assert.match(editFlow,/creating\?await nextEventPushMessage\(publishedAt\):''/);
});

test('next-event venue fields stay separated and support reusable venue choices',()=>{
  assert.match(styles,/\.next-event-edit-grid\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(styles,/\.next-event-edit-grid \.next-event-edit-date,[^}]*grid-column:1\/-1/);
  assert.doesNotMatch(html,/<datalist|list="favoriteVenueOptions"/);
  for(const id of ['pollVenueOptions','confirmVenueOptions','editVenueOptions'])assert.match(html,new RegExp(`id="${id}" class="venue-options hidden"`));
  assert.match(styles,/\.venue-options\{[^}]*position:absolute[^}]*top:calc\(100% \+ 6px\)[^}]*left:0[^}]*right:0/);
  assert.match(styles,/#app \.venue-options,body>\.modal \.venue-options\{[^}]*background:#071f33[^}]*color:#eefaff/);
  assert.match(styles,/#app \.venue-option,body>\.modal \.venue-option\{[^}]*background:#0b2b43[^}]*color:#eefaff!important/);
  assert.match(styles,/#app \.venue-option:hover,[^}]*background:#164e70[^}]*color:#fff6a8!important/);
  assert.match(styles,/\.location-field\{[^}]*overflow:visible!important/);
  assert.match(styles,/\.poll-flow-section:has\(\.venue-options:not\(\.hidden\)\)[^}]*z-index:100[^}]*overflow:visible/);
  assert.match(styles,/\.field:not\(\.location-field\),[\s\S]*?\.next-event-edit-grid \.field\{overflow:hidden\}/);
  assert.match(styles,/@media\(min-width:701px\) and \(max-width:1367px\)[\s\S]*?\.confirm-event-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)[\s\S]*?\.confirm-event-grid \.location-field\{grid-column:1\/-1/);
  assert.match(styles,/#app #page6 :is\(input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\),select,textarea\),#app \.next-event-editor :is\(input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\),select,textarea\)\{[^}]*width:100%;min-width:0;max-width:100%;box-sizing:border-box/);
  assert.match(styles,/@media\(min-width:701px\) and \(max-width:1367px\)[\s\S]*?#app \.poll-deadline-controls\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\);align-items:stretch\}[\s\S]*?#app \.poll-deadline-controls \.field\{grid-column:1\/-1;overflow:hidden\}/);
  assert.match(styles,/#app #page6 input:is\(\[type="date"\],\[type="time"\],\[type="datetime-local"\]\),[\s\S]*?inline-size:100%;min-inline-size:0;max-inline-size:100%/);
  assert.match(mainSource,/function saveFavoriteVenue\(inputId\)/);
  assert.match(mainSource,/function bindVenuePicker\(inputId,panelId\)/);
  assert.match(mainSource,/localStorage\.setItem\(FAVORITE_VENUES_KEY/);
  assert.match(mainSource,/queueDeviceProfileSave\(\);alert\(`已加入常用球館/);
  assert.match(mainSource,/mergedVenues=mergeFavoriteVenues\(mergedVenues,profile\.favoriteVenues\)/);
  assert.match(mainSource,/favoriteVenues:mergedVenues/);
  assert.match(mainSource,/applyCloudFavoriteVenues\(profile\.favoriteVenues\)/);
  assert.match(mainSource,/favoriteModifiedAt=Number\(r\.favoriteModifiedAt\)\|\|\(favorite\?modifiedAt:0\)/);
  assert.match(mainSource,/favoriteSource=room\.favoriteModifiedAt>=old\.favoriteModifiedAt\?room:old/);
  assert.match(mainSource,/favoritePatch=Object\.prototype\.hasOwnProperty\.call\(patch,'favorite'\)\?\{favoriteModifiedAt:now\}:\{\}/);
});

test('removes the next-match announcement button and explanatory feature notes',()=>{
  assert.doesNotMatch(html,/<button[^>]*id="announceBtn"/);
  for(const note of [
    '聊天或標記球友；被標記的人會收到手機通知。',
    '查看歷史比分與比賽影片回放。',
    '可直接新增球局，或建立候選日期讓大家投票。',
    '截止前一天自動提醒已開啟通知的球友',
    '完整保護球員、比賽、歷史、投票、公告與房間設定。',
    '新球桶會先保留為待使用；按下開始使用後，才追蹤球友是否上場。',
    '臨打球友保留完整球員資料與戰績，但不列入球桶購買名單。'
  ]) assert.ok(!html.includes(note),`still shows explanatory note: ${note}`);
  assert.match(styles,/#resultModal>\.modal-card>\.sub\{display:none\}/);
});

test('stores a birthday month and day and marks the current month on the player card',()=>{
  assert.match(html,/id="newPlayerBirthday"[^>]*type="date"/);
  assert.match(html,/id="editBirthday"[^>]*type="date"/);
  assert.doesNotMatch(html,/id="editBirthMonth"|id="editBirthDay"/);
  assert.doesNotMatch(mainSource,/請選擇完整的生日月日/);
  assert.match(html,/id="profileBirthdayMark"[^>]*class="profile-birthday-banner hidden"/);
  assert.match(mainSource,/birthMonth:birthday\.birthMonth,birthDay:birthday\.birthDay/);
  assert.match(mainSource,/birthday-party-decor/);
  assert.match(mainSource,/birthday-profile-card/);
  assert.match(mainSource,/isBirthdayMonth\(p\)/);
  assert.match(mainSource,/\$\('profileBirthday'\)\.textContent=playerBirthdayLabel\(p\)/);
  assert.match(styles,/#app \.page \.person\.card2\.birthday-player-card/);
  assert.match(styles,/linear-gradient\(145deg,#ffd0e4/);
  assert.match(styles,/birthday-party-decor/);
  assert.match(styles,/\.profile-birthday-banner\{/);
  assert.match(html,/id="birthdayWishModal"/);
  assert.match(mainSource,/function checkBirthdayWish\(\)/);
  assert.match(mainSource,/isBirthdayDay\(record\)/);
});

test('lets players set gender for mixed-team rotation',()=>{
  assert.match(html,/id="newPlayerGender"[\s\S]*?<option value="male">男性<\/option>[\s\S]*?<option value="female">女性<\/option>/);
  assert.match(html,/id="editGender"[\s\S]*?<option value="male">男性<\/option>[\s\S]*?<option value="female">女性<\/option>/);
  assert.match(mainSource,/gender:normalizePlayerGender\(playerRecord\.gender\)/);
  assert.match(mainSource,/currentGender=normalizePlayerGender\(\$\(\'editGender\'\)\.value\)/);
  assert.match(mainSource,/if\(profileDirty\.gender\|\|currentGender!==profileOriginal\?\.gender\)updated\.gender=currentGender/);
  assert.match(mainSource,/lineupMaleCount=values\.filter/);
});

test('normalizes a manually edited next doubles lineup immediately',()=>{
  const updatePrioritySource=mainSource.match(/function updatePriority\(\)\{[\s\S]*?\n\}/)?.[0]||'';
  assert.match(updatePrioritySource,/teammateSafeLineup\(selected\)/);
  assert.match(updatePrioritySource,/nextSelectIndices\(format\)\.forEach/);
  assert.match(updatePrioritySource,/state\.nextCall=\{players:\[\.\.\.vals\]/);
});

test('waits for host player edits to sync before reporting success',()=>{
  const saveEditSource=mainSource.match(/async function saveEdit\(\)\{[\s\S]*?\n\}/)?.[0]||'';
  assert.match(saveEditSource,/if\(isHost\)\{Object\.assign\(p,updated\);renderAll\(\);await saveNow\(\)\}/);
});









