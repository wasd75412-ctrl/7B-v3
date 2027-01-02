import { initializeApp } from 'firebase/app';
import { initializeFirestore, memoryLocalCache, persistentLocalCache, persistentMultipleTabManager, disableNetwork, enableNetwork, waitForPendingWrites, doc, getDoc, getDocFromServer, onSnapshot, setDoc, writeBatch, serverTimestamp, runTransaction, collection, getDocs, deleteDoc, query, orderBy, limit, where, documentId } from 'firebase/firestore';
import appPackage from '../package.json';
import { calculateCombinedPerPersonFee, calculatePerPersonFee, shouldShowNextEventAnnouncement, suggestedEventEndTime } from './next-event.js';
import { shouldAskToClaimPlayer, shouldShowNotificationPrompt, storedDeviceToken } from './notifications.js';
import { normalizeMatchReplayTitle, normalizeYouTubePlaylistUrl } from './youtube.js';
import { DEFAULT_SCORE_REMOTE_BINDINGS, VIRTUAL_REMOTE_CLICK_CODE, advanceRemotePressState, assignRemoteBinding, isEditableRemoteTarget, normalizeRemoteBindings, remoteActionForCode, remoteEventCode, shouldHandleRemoteInput } from './score-remote.js';
import { SCORER_TAB_CHANNEL, SCORER_TAB_SUPERSEDED_KEY, claimSupersedes, scorerTabClaim } from './scorer-tab.js';
import { checkpointMissedOfficialStart, createLiveScoreData, createMatchCheckpointData, decodeLiveMatch, generalRoomStateWithoutMatch, keepOfficialStart, liveMatchKey, nextMatchEpoch, ownsScoring, scorerIdFor, shouldApplyIncomingLiveMatch, shouldShowScoreView, shouldTakeOverOwnBrowserScoring } from './live-score.js';
import { journaledMatchToRestore, matchInProgress, matchJournalEntry, matchJournalKey } from './match-journal.js';
import { startLocalLinkHost } from './local-link.js';
import { MAIN_THREAD_TICK_MS, createMainThreadLagMonitor } from './main-thread-lag.js';
import { REMOTE_COMMAND_MAX_AGE_MS, earlierRecordingStart, isQueuedRepeatPress, isStaleMatchPressForCurrentMatch, officialStartArrivedAfterAttach, recordingStartMillis, shouldAcceptOfficialStart, shouldAcceptRecordingStart, shouldAcceptRemoteCommand, timestampMillis } from './remote-command.js';
import { canAutoSyncPlayerIdentity } from './device-sync.js';
import { shouldRequestNativeWakeLock, wakeLockButtonIntent, wakeLockControlIsActive } from './wake-lock.js';
import { FIRESTORE_LINK_COOLDOWN_MS, FIRESTORE_LINK_TIMEOUT_MS, firestoreLinkProbeVerdict, shouldProbeFirestoreLink } from './firestore-link.js';
import { chooseScoreTheme } from './score-theme-preference.js';
import { applyGenderRemoteToggle, arrangeTeamsWithTeammateLimit, balanceLineupSides, genderGroupingActive, keepGenderGroupingDuringMatch, lineupExceedsTeammateLimit } from './team-rotation.js';
import { CHAT_MEDIA_MAX_BYTES, CHAT_MEDIA_TYPES, CHAT_MENTION_ALL_ID, CHAT_MESSAGE_MAX_LENGTH, addPlayerOwnerHash, chatMediaLabel, chatMentionSearch, claimedChatPlayerId, cleanChatText, hasChatAllMention, mentionIdsFromText, normalizeChatMedia, normalizeChatMentionIds, playerOwnerHashes, removeChatAllMention, removeChatMention } from './chat.js';
import { adminRoleButtonState, claimedAdminPlayerId, resolveAdminSessionToken } from './admin-role.js';
import { updateAttendanceState } from './attendance.js';
import { playedParticipantIds } from './session-participants.js';
import { POLL_SLOT_CAPACITY, activePollDraftSelection, createPollDraft, pollHasWeeklyCycle, pollNeedsWeeklyOpen, pollSlotParticipantCount, pollWasFinalized, weeklyPollCycleKey } from './poll.js';
import { OPENING_NOTICE_PLAYER } from './opening-notice.js';
import { appendOpeningBookingInbox, inboxSignature, mergeDeletedInboxIds, mergeSystemInbox, normalizeDeletedInboxIds, normalizeSystemInbox, pendingOpeningInboxNotices, unreadInboxCount, visibleSystemInbox } from './inbox.js';
import { nonVoterPlayerIds, recruitingMessage, recruitingSlots } from './poll-recruiting.js';
import { activateShuttleTube, adjustSessionShuttleUsage, createShuttleClickGuard, createShuttleTube, enforceLegacyActiveShuttleTube, finishShuttleTube, forgetShuttlePreset, keepNewerShuttleUsage, normalizeShuttleTubes, rememberShuttlePreset, restoreShuttleTube, seedShuttlePresets, sessionShuttleTotals, sessionShuttleUsage, setSessionShuttleRemaining, setSessionShuttleUsage, setShuttleRemaining, shuttleSessionKeys, shuttleUnitPrice, softDeleteShuttleTube, updateShuttleTube } from './shuttle-tube.js';
import { addFeats, careerAchievementBadges, longestServeRuns, maxDeficit, normalizeServeRuns, partnerRanking, playerFeats, rivalLists, unseenAchievements } from './player-achievements.js';
import { normalizePlayerType } from './player-membership.js';
import { PLAYER_GENDER_MALE, normalizePlayerGender, playerGenderLabel } from './player-gender.js';
import { birthdayFromInputValue, birthdayInputValue, isBirthdayDay, isBirthdayMonth, normalizePlayerBirthday, playerBirthdayLabel } from './player-birthday.js';
import { MAX_PLAYER_RACKETS, RACKET_BRAND_OTHER, RACKET_BRANDS, RACKET_TENSION_UNIT, applyPlayerRackets, emptyPlayerRacket, formatPlayerRacket, normalizePlayerRacket, normalizePlayerRackets, playerRacketFilled, playerRacketSearchText, playerRacketSummary } from './player-rackets.js';
import { createFinishedMatchRollback, createPreviousMatchSnapshot, normalizeFinishedMatchRollback, previousMatchToRestore, reopenFinishedMatchState } from './match-correction.js';
import { rotateAfterMatch } from './match-rotation.js';
import { MATCH_FORMAT_SINGLES, formatSwitchDisposition, matchPlayerCount, normalizeMatchFormat, rotateSinglesAfterMatch, teamsForLineup } from './match-format.js';
import { deletePlayerFromState, normalizeRetiredPlayers } from './player-deletion.js';
import { normalizeScoreFont, randomScoreFont } from './score-font.js';
import { EVENT_PACKING_MEMO_ITEMS, eventPackingMemoProgress, mergePackingMemos, normalizeEventPackingMemo, remainingPackingItems } from './event-packing-memo.js';
import { ensureShuttleCostNotice, moveAdminNotice, normalizeAdminNotices } from './admin-notices.js';
import { canReportEventPayment, eventPaymentStatus, normalizeEventPayments, normalizeSessionFee, updateEventPayment } from './event-payment.js';
import { groupHistoryDatesByMonth, groupMatchHistoryByDate, withLiveTimelineDate } from './match-history.js';
import { ROOM_HISTORY_KEEP, archiveCacheNeedsFullRefresh, archiveDocId, archiveSyncCursor, decodeArchivedMatch, mergeArchiveRows, readArchiveCache, writeArchiveCache, encodeArchivedMatch, mergeDeletedMatchIds, mergeMatchHistory, normalizeSyncMode, overflowHistory, readPendingArchives, recentHistory, shouldSkipFullRoomSync, writePendingArchives } from './match-archive.js';
import { POLL_UNAVAILABLE, prunePollHistoryRows } from './poll-history.js';
import { decodeStatsLedger, emptyStatsLedger, encodeStatsLedger, isSettledMonth, ledgerFeats, ledgerMonthGames, ledgerMonthRecord, ledgerPlayerRecord, ledgerRelations, ledgerStreak, ledgerTotalGames, newerStatsLedger, settleMatches, unsettledRows } from './stats-ledger.js';
import { APP_UPDATE_ATTEMPT_KEY, APP_UPDATE_CHECK_MS, APP_UPDATE_RETRY_MS, canReloadForUpdate, shouldAdoptVersion, versionSortKey } from './app-update.js';
import { ERROR_LOG_KEY, ERROR_LOG_UPLOAD_GAP_MS, canUploadErrorLog, describeLoggedArgs, emptyErrorLog, errorLogPayload, markErrorLogUploaded, matchInPlay, normalizeErrorLog, reachedDailyUploads, recordErrorEntry } from './error-log.js';
import { FIRESTORE_RECOVERY_DELAY_MS, FIRESTORE_RECOVERY_KEY, isFatalFirestoreError, nextFirestoreRecovery, readFirestoreRecovery, usesWebKitStorage } from './firestore-recovery.js';
import { cloudMatchIsAhead, hostSnapshotEntry, hostSnapshotKey, hostSnapshotToRestore, readHostSnapshot } from './host-snapshot.js';
import { createFastTapGuard } from './fast-tap.js';

const firebaseConfig={apiKey:'AIzaSyBrakbTPK7UqEChPBI6pM8-i03IcLq0IvM',authDomain:'badminton-7a1c3.firebaseapp.com',projectId:'badminton-7a1c3',storageBucket:'badminton-7a1c3.firebasestorage.app',messagingSenderId:'883534015507',appId:'1:883534015507:web:a7f6fb318151b6d07563e6',measurementId:'G-C97B98H7YW'};
const fbApp=initializeApp(firebaseConfig);
const firestoreRecovery=readFirestoreRecovery(globalThis.sessionStorage);
const db=initializeFirestore(fbApp,{localCache:new URLSearchParams(location.search).get('androidRemote')==='1'||firestoreRecovery.memory||usesWebKitStorage(navigator)?memoryLocalCache():persistentLocalCache({tabManager:persistentMultipleTabManager()})});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const BCM_VERSION=appPackage.version;
let errorLog=readErrorLog(),errorLogSaveTimer=null,errorLogUploadTimer=null;
function readErrorLog(){try{return normalizeErrorLog(JSON.parse(localStorage.getItem(ERROR_LOG_KEY)||'null'))}catch{return emptyErrorLog()}}
function persistErrorLogSoon(){
  if(errorLogSaveTimer)return;
  errorLogSaveTimer=setTimeout(()=>{errorLogSaveTimer=null;try{localStorage.setItem(ERROR_LOG_KEY,JSON.stringify(errorLog))}catch{}},2000);
}
function noteClientError(kind,message,source=''){
  try{errorLog=recordErrorEntry(errorLog,{kind,message,source});persistErrorLogSoon();scheduleErrorLogUpload()}catch{}
  if(isFatalFirestoreError(message))recoverFromFatalFirestore();
}
let firestoreRecoveryStarted=false;
function recoverFromFatalFirestore(){
  if(firestoreRecoveryStarted)return;firestoreRecoveryStarted=true;
  try{persistMatchJournal();persistHostSnapshot();if(isHost&&roomId)rememberFailedArchives(state.history.filter(row=>row?.matchId&&!archivedHistory.some(item=>item.matchId===row.matchId)))}catch{}
  try{localStorage.setItem(ERROR_LOG_KEY,JSON.stringify(errorLog))}catch{}
  const next=nextFirestoreRecovery(firestoreRecovery,Date.now());
  if(!next){try{setSync('同步中斷，請重新整理','error')}catch{}return}
  try{sessionStorage.setItem(FIRESTORE_RECOVERY_KEY,JSON.stringify(next))}catch{}
  try{setSync('重新連線中','error')}catch{}
  setTimeout(()=>location.reload(),FIRESTORE_RECOVERY_DELAY_MS);
}
function scheduleErrorLogUpload(delay=ERROR_LOG_UPLOAD_GAP_MS){
  if(errorLogUploadTimer||!errorLog.dirty||reachedDailyUploads(errorLog,localDateKey()))return;
  errorLogUploadTimer=setTimeout(uploadErrorLog,delay);
}
function uploadErrorLog(){
  errorLogUploadTimer=null;
  const now=Date.now(),day=localDateKey();
  if(!roomId||!isHost||!canUploadErrorLog(errorLog,{matchInProgress:matchInPlay(state.match),online:navigator.onLine,now,day})){scheduleErrorLogUpload();return}
  const entries=errorLogPayload(errorLog);
  errorLog=markErrorLogUploaded(errorLog,now,day);persistErrorLogSoon();
  setDoc(doc(db,'badmintonRooms',roomId,'remoteControl',`errors-${browserDeviceId}`),{platform:'web',device:browserDeviceId,version:BCM_VERSION,agent:navigator.userAgent.slice(0,120),entries,updatedAt:serverTimestamp()}).catch(()=>{});
}
for(const level of ['warn','error']){
  const original=console[level].bind(console);
  console[level]=(...args)=>{original(...args);noteClientError(level,describeLoggedArgs(args))};
}
window.addEventListener('error',event=>noteClientError('error',event.message||describeLoggedArgs([event.error]),`${String(event.filename||'').split('/').pop()}:${event.lineno||0}`));
window.addEventListener('unhandledrejection',event=>noteClientError('reject',describeLoggedArgs([event.reason])||String(event.reason??'')));
const brandFontRequest=document.fonts?Promise.all([
  document.fonts.load('400 1em "JasonHandwriting9"','7B 羽球社'),
  document.fonts.load('400 1em "BCMBrandYu"','羽')
]).then(results=>results.every(faces=>faces.length>0)).catch(()=>false):Promise.resolve(false);
const brandFontGate=Promise.race([brandFontRequest,wait(2500).then(()=>false)]);
brandFontGate.then(loaded=>document.documentElement.classList.add(loaded?'brand-font-ready':'brand-font-fallback'));
Promise.all([brandFontGate,wait(900)]).then(()=>{
  document.getElementById('splash')?.classList.add('hide');
});
const $=id=>document.getElementById(id), all=q=>[...document.querySelectorAll(q)];
const EVENT_PACKING_MEMO_KEY='bcmEventPackingMemoV1';
const PACKING_REMINDER_PREFIX='bcmPackingReminderV1:';
function packingReminderKey(){return `${PACKING_REMINDER_PREFIX}${roomId||'none'}`}
function packingReminderSettings(){try{const value=JSON.parse(localStorage.getItem(packingReminderKey())||'{}');return{enabled:value.enabled===true,minutes:[30,60,90,120].includes(Number(value.minutes))?Number(value.minutes):60}}catch{return{enabled:false,minutes:60}}}
function savePackingReminderSettings(value){localStorage.setItem(packingReminderKey(),JSON.stringify({enabled:value.enabled===true,minutes:[30,60,90,120].includes(Number(value.minutes))?Number(value.minutes):60}))}
function loadEventPackingMemo(){try{return normalizeEventPackingMemo(JSON.parse(localStorage.getItem(EVENT_PACKING_MEMO_KEY)||'{}'))}catch{return normalizeEventPackingMemo({})}}
function saveEventPackingMemo(memo,{cloud=true}={}){const clean=normalizeEventPackingMemo({...memo,updatedAt:cloud?Date.now():memo?.updatedAt});localStorage.setItem(EVENT_PACKING_MEMO_KEY,JSON.stringify(clean));if(cloud)queueDeviceProfileSave();return clean}
async function syncPackingReminderItems(memo=loadEventPackingMemo()){
  if(!packingReminderSettings().enabled||!pushNotificationEnabled())return;
  try{const registration=await navigator.serviceWorker.ready,subscription=await registration.pushManager.getSubscription();if(!subscription)return;const playerId=preferredNotificationPlayerId(),playerName=playerId?pname(playerId):'';await pushApi('push-subscription',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({enabled:true,roomId,clientHash:selfHash,playerId,playerName,subscription:subscription.toJSON(),packingItems:remainingPackingItems(memo)})})}catch(error){console.warn('Packing reminder items sync failed',error)}
}
function renderEventPackingMemo(){
  const memo=loadEventPackingMemo(),checked=new Set(memo.checked),progress=eventPackingMemoProgress(memo);
  const reminder=packingReminderSettings();$('packingReminderToggle').checked=reminder.enabled;$('packingReminderMinutes').value=String(reminder.minutes);$('packingReminderMinutes').disabled=!reminder.enabled;$('packingReminderStatus').textContent=reminder.enabled?`只有這台裝置會在開始前 ${reminder.minutes} 分鐘收到推播。`:'目前不會自動提醒。';
  $('eventPackingMemoProgress').textContent=progress.remaining?`還有 ${progress.remaining} 項未確認`:'已全部帶齊';
  $('eventPackingMemoList').innerHTML=memo.items.map((item,index)=>`<div class="event-packing-memo-item"><label><input type="checkbox" data-packing-index="${index}" ${checked.has(item)?'checked':''}><span>${esc(item)}</span></label><span class="event-packing-item-actions"><button class="btn" type="button" data-edit-packing-index="${index}" aria-label="編輯 ${esc(item)}">編輯</button><button class="btn danger-outline" type="button" data-delete-packing-index="${index}" aria-label="移除 ${esc(item)}">移除</button></span></div>`).join('');
  $('eventPackingMemoBtn').textContent=progress.remaining?`🎒 開團備忘錄（${progress.remaining}）`:'✅ 開團備忘錄';
}
function openEventPackingMemo(){renderEventPackingMemo();$('eventPackingMemoModal').classList.remove('hidden')}
async function updatePackingReminder(enabled,minutes=Number($('packingReminderMinutes').value)||60){
  if(!isHost)return alert('只有管理員可以設定開團提醒。');
  const toggle=$('packingReminderToggle');toggle.disabled=true;
  try{
    if(enabled&&!pushNotificationEnabled()){await setPushNotificationEnabled();if(!pushNotificationEnabled())throw new Error('請先允許這台裝置接收通知。')}
    const registration=await navigator.serviceWorker.ready,subscription=await registration.pushManager.getSubscription();
    if(!subscription)throw new Error('這台裝置尚未完成通知訂閱。');
    const playerId=preferredNotificationPlayerId(),playerName=playerId?pname(playerId):'';
    await pushApi('push-subscription',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({enabled:true,roomId,clientHash:selfHash,playerId,playerName,subscription:subscription.toJSON(),packingReminderEnabled:enabled,packingReminderMinutes:minutes,packingItems:remainingPackingItems(loadEventPackingMemo())})});
    savePackingReminderSettings({enabled,minutes});renderEventPackingMemo();
  }catch(error){toggle.checked=!enabled;alert(error.message||'無法設定開團提醒。')}finally{toggle.disabled=false}
}
document.title=`7B 羽球社 ${BCM_VERSION}`;
all('[data-bcm-version]').forEach(element=>{element.textContent=BCM_VERSION});
const esc=s=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const randomCode=()=>{const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let x='';crypto.getRandomValues(new Uint32Array(6)).forEach(n=>x+=chars[n%chars.length]);return x};
const randomToken=()=>crypto.randomUUID?.()||([...crypto.getRandomValues(new Uint32Array(4))].map(n=>n.toString(36)).join(''));
const shuffle=a=>{a=[...a];const r=new Uint32Array(Math.max(1,a.length));crypto.getRandomValues(r);for(let i=a.length-1;i>0;i--){const j=r[i]% (i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
function teammateSafeLineup(ids,{randomize=false,regroup=false}={}){const values=ids.filter(Boolean);if(values.length!==4||new Set(values).size!==4)return values;const todayHistory=state.history.filter(h=>historyDate(h)===localDateKey()),genderGroupingEnabled=genderGroupingActive(state.rules,localDateKey()),genderByPlayer=Object.fromEntries(state.roster.map(p=>[p.id,normalizePlayerGender(p.gender)])),lineupMaleCount=values.filter(id=>genderByPlayer[id]===PLAYER_GENDER_MALE).length,hasMalePair=[values.slice(0,2),values.slice(2,4)].some(team=>team.every(id=>genderByPlayer[id]===PLAYER_GENDER_MALE)),genderViolation=genderGroupingEnabled&&lineupMaleCount===2&&hasMalePair;if(!randomize&&!genderViolation&&!lineupExceedsTeammateLimit(values,todayHistory))return values;const random=crypto.getRandomValues(new Uint32Array(1))[0];return balanceLineupSides(arrangeTeamsWithTeammateLimit(randomize?shuffle(values):values,todayHistory,random,2,{genderGroupingEnabled,genderByPlayer,keepLineup:!randomize,avoidLineup:regroup?values:null}),values,todayHistory)}
function wholeAmount(value){const n=Number(value);return Number.isFinite(n)&&n>0?Math.round(n):0}
function setAdminNotices(rows){state.adminNotices=normalizeAdminNotices({adminNotices:rows});state.adminNotice=state.adminNotices[0]||null}
const initialState=()=>({version:9.8,matchFormat:'doubles',roster:[],retiredPlayers:[],adminPlayerIds:[],attendance:[],lineupRevision:0,court:[],waitingQueue:[],queueDraftChosen:[],priority:null,lastLoserReplayPlayerId:null,match:{active:false,format:'doubles',players:[[],[]],scores:[0,0],rallies:[],serving:0,positions:[[0,1],[0,1]],winner:null,startedAt:''},matchRollback:null,rules:{target:11,cap:15,deuce:true,genderGroupingEnabled:true},history:[],statsLedger:emptyStatsLedger(),deletedMatchIds:[],matchTimelineStarts:{},hiddenTimelineDates:[],matchReplayPlaylistTitle:'',matchReplayPlaylistUrl:'',nextCall:null,schedulePoll:{status:'open',createdAt:'',deadlineAt:'',autoCycle:'',options:[],votes:{},voterPlayers:{},manualParticipants:{}},pollHistory:[],nextEvent:null,nextEvents:[],adminNotice:null,adminNotices:[],systemInbox:[],deletedInboxIds:[],shuttleTubes:[],shuttlePresets:[],shuttleLegacyActiveTubeId:'',shuttleNoTrackingTubeIds:[],updatedAt:null});
const DEVICE_SYNC_CODE_KEY='bcmDeviceSyncCodeV1',DEVICE_SYNC_TOKEN_KEY='bcmDeviceSyncTokenV1',DEVICE_SYNC_NAME_KEY='bcmDeviceSyncNameV1',DEVICE_SYNC_PLAYER_KEY='bcmDeviceSyncPlayerV1';
let state=initialState(), roomId='', roomRef=null, liveScoreRef=null, remoteControlRef=null, chatCollectionRef=null, isHost=false, hostToken='', adminPinHash='', unsubscribe=null, liveScoreUnsubscribe=null, remoteControlUnsubscribe=null, remoteActionUnsubscribe=null, chatUnsubscribe=null, applying=false, saveTimer=null, liveScoreSaveTimer=null, matchAutoBackupTimer=null, editId=null;const expandedPlayerNotes=new Set();let profileOriginal=null,profileDirty={name:false,gender:false,birthday:false,rackets:false,note:false};let dismissedResultKey='';let selfToken=storedDeviceToken(localStorage.getItem(DEVICE_SYNC_TOKEN_KEY),localStorage.getItem('bdV73SelfToken'));const SCORE_DEVICE_KEY='bcmScoreDeviceIdV1',browserDeviceId=localStorage.getItem(SCORE_DEVICE_KEY)||randomToken();localStorage.setItem(SCORE_DEVICE_KEY,browserDeviceId);const scoreDeviceId=scorerIdFor(browserDeviceId,BCM_VERSION);let selfHash='',scoreViewRequested=false,expandedShuttleTubeId='';
let deviceProfileUnsubscribe=null,deviceProfileApplying=false,deviceProfileSaveTimer=null,identitySyncing=false,roomConnectInProgress=false;
let roomSnapshotFromCache=false,snapshotHasPendingWrites=false,pendingRoomWrites=0,roomWriteScheduled=false,archivedHistory=[],removedMatchIds=new Set();
const SYNC_MODE_KEY='bcmRoomSyncModeV1',SNAPSHOT_RETRY_BASE_MS=5000,SNAPSHOT_RETRY_MAX_MS=60000,ROOM_MATCH_FALLBACK_MS=60000;
let roomMatchFallbackTimer=null,roomMatchFallbackKey='';
let liveScoreSnapshotFromCache=false,liveScoreHasPendingWrites=false,pendingLiveScoreWrites=0,liveScoreWriteScheduled=false,liveScoreConnecting=false,liveScoreAvailable=true,liveScoreReady=false,liveScoreInitialSnapshot=true,remoteControlInitialSnapshot=true,remoteActionInitialSnapshot=true,liveScoreMigrationStarted=false,latestLiveMatch=null,lastRoomSnapshotData=null,lastRemoteRecordingStartCommandId='',lastRemoteFullscreenCommandId='',lastRemoteOfficialStartCommandId='',lastRemoteNextMatchCommandId='',lastRemoteUndoFinishedCommandId='',lastRemoteStartMatchCommandId='',lastRemoteActionCommandId='',seenRemoteActionIds=new Set(),androidOfficialStartPending=null,replacedRemoteMatchId='',replacedRemoteMatchAt=0,currentMatchShownId='',currentMatchShownAt=0;
let latestOfficialStartCommand=null;
const RESULT_NEXT_MATCH_GUARD_MS=500;
let resultShownAt=0,remoteFinishPressAt=0,remotePressTrail={matchId:'',presses:{}};
let localLinkHost=null,localLinkOpen=false,remoteDiagnostics=[],remoteDiagnosticsDirty=false,remoteDiagnosticsTimer=null,lastFirebaseOfficialStartId='';
const REMOTE_SEEN_ACTION_PREFIX='bcmSeenRemoteActionsV1:',REMOTE_SEEN_ACTION_LIMIT=240;
let firestoreLinkRecovering=false,firestoreLinkRecoverInFlight=false,firestoreLinkProbeInFlight=false,firestoreLinkLastProbeAt=0,firestoreLinkCooldownUntil=0,firestoreLinkProbeGeneration=0,firestoreLinkServerActivityAt=0,firestoreLinkPendingWritesSince=0;
const CHAT_POLL_VISIBLE_MS=4000,CHAT_POLL_BACKGROUND_MS=60000;
let chatRefreshNow=null;
let chatMessages=[],chatMentionIds=new Set(),chatFirstRender=true,chatMessagesRenderKey='',chatLastSentAt=0,chatRequestRunning=false,chatSendRunning=false,chatPendingMedia=null,chatClaimCheckedOnServer=false,queuedNotificationUrl='';
const requestParams=new URLSearchParams(location.search),requestedPage=requestParams.get('page'),requestedAndroidRemote=requestParams.get('androidRemote')==='1';
if(requestedAndroidRemote){
  document.documentElement.classList.add('android-remote-mode');
  document.title=`7B 控制台 ${BCM_VERSION}`;
  $('landingTitle').textContent='7B 控制台';
  for(const image of [document.querySelector('.splash-logo'),document.querySelector('#landing .landing-brand img'),document.querySelector('.android-remote-brand img')]){if(!image)continue;image.src='icons/console-icon.svg';image.alt='7B 控制台'}
  const splashHeading=document.querySelector('#splash h1');if(splashHeading)splashHeading.textContent='7B 控制台';
  document.querySelector('#splash p')?.remove();
  $('landingProduct').innerHTML=`Android 快門接收器 · BCM <span data-bcm-version>${esc(BCM_VERSION)}</span>`;
  $('landingDescription').textContent='輸入 iPad 正在使用的球局房號，讓藍牙快門控制比分。';
  $('landingJoinDivider').textContent='連接目前球局';
  $('joinRoom').textContent='連接球局';
}
const SCORE_REMOTE_ENABLED_KEY='bcmScoreRemoteEnabledV1',SCORE_REMOTE_BINDINGS_KEY='bcmScoreRemoteBindingsV1';
const SCORE_REMOTE_ACTION_LABELS={teamAPlus:'A隊 ＋1',teamBPlus:'B隊 ＋1',undo:'撤銷上一分',teamAMinus:'A隊 −1',teamBMinus:'B隊 −1'};
const SCORE_REMOTE_BINDING_IDS={teamAPlus:'remoteBindingTeamAPlus',teamBPlus:'remoteBindingTeamBPlus',undo:'remoteBindingUndo',teamAMinus:'remoteBindingTeamAMinus',teamBMinus:'remoteBindingTeamBMinus'};
let scoreRemoteEnabled=localStorage.getItem(SCORE_REMOTE_ENABLED_KEY)==='1',scoreRemoteBindings=loadScoreRemoteBindings(),scoreRemoteLearningAction='',scoreRemoteLastInputAt=0,scoreRemoteIndicatorTimer=null,scoreRemoteIndicatorFrame=0,scoreRemoteLearningTimer=null,scoreRemoteStatusMessage='',scoreRemoteStatusKind='',scoreRemotePressedCodes=new Set();

function loadScoreRemoteBindings(){
  try{return normalizeRemoteBindings(JSON.parse(localStorage.getItem(SCORE_REMOTE_BINDINGS_KEY)||'{}'))}catch{return normalizeRemoteBindings()}
}
function saveScoreRemoteBindings(){localStorage.setItem(SCORE_REMOTE_BINDINGS_KEY,JSON.stringify(scoreRemoteBindings))}
function scoreRemoteKeyLabel(code){return({ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',PageUp:'Page Up',PageDown:'Page Down',Space:'空白鍵',Enter:'Enter',Escape:'Esc',Backspace:'Backspace',[VIRTUAL_REMOTE_CLICK_CODE]:'遙控點擊'}[code]||String(code||'尚未設定').replace(/^Key/,'').replace(/^Digit/,''))}
function updateScoreRemoteUi(){
  const status=$('scoreRemoteStatus'),toggle=$('scoreRemoteToggle'),menuButton=$('scoreRemoteBtn'),quickButton=$('scoreRemoteQuickBtn');
  const pressed=scoreRemoteEnabled?'true':'false';
  [menuButton,quickButton,toggle].forEach(button=>button?.setAttribute('aria-pressed',pressed));
  if(menuButton)menuButton.textContent=scoreRemoteEnabled?'🎮 遙控器已開啟':'🎮 比分遙控器';
  if(toggle){toggle.textContent=scoreRemoteEnabled?'關閉':'開啟';toggle.classList.toggle('primary',!scoreRemoteEnabled);toggle.classList.toggle('score-remote-on',scoreRemoteEnabled)}
  if(status)status.textContent=scoreRemoteLearningAction?`請按下「${SCORE_REMOTE_ACTION_LABELS[scoreRemoteLearningAction]}」要使用的遙控器按鍵…`:scoreRemoteStatusMessage||(scoreRemoteEnabled?'已開啟，等待遙控器按鍵':'目前未啟用');
  status?.closest('.score-remote-enable')?.classList.toggle('detection-error',scoreRemoteStatusKind==='error');
  for(const [action,id] of Object.entries(SCORE_REMOTE_BINDING_IDS)){const element=$(id);if(element)element.textContent=scoreRemoteKeyLabel(scoreRemoteBindings[action])}
  all('[data-remote-learn]').forEach(button=>{const learning=button.dataset.remoteLearn===scoreRemoteLearningAction;button.classList.toggle('learning',learning);button.textContent=learning?'等待按鍵…':'學習按鍵'});
}
function clearScoreRemoteLearningTimer(){clearTimeout(scoreRemoteLearningTimer);scoreRemoteLearningTimer=null}
function openScoreRemoteSettings(){clearScoreRemoteLearningTimer();scoreRemoteStatusMessage='';scoreRemoteStatusKind='';scoreRemoteLearningAction='';updateScoreRemoteUi();$('scoreRemoteModal').classList.remove('hidden')}
function closeScoreRemoteSettings(){clearScoreRemoteLearningTimer();scoreRemoteLearningAction='';$('scoreRemoteModal').classList.add('hidden');updateScoreRemoteUi()}
function startScoreRemoteLearning(action){
  clearScoreRemoteLearningTimer();scoreRemoteLearningAction=action;scoreRemoteStatusMessage='';scoreRemoteStatusKind='';updateScoreRemoteUi();
  scoreRemoteLearningTimer=setTimeout(()=>{if(scoreRemoteLearningAction!==action)return;scoreRemoteLearningAction='';scoreRemoteStatusKind='error';scoreRemoteStatusMessage='沒有收到按鍵訊號。請確認已先在 iPad 藍牙設定完成配對；音量／快門型遙控器無法傳給網頁。';updateScoreRemoteUi()},7000);
}
function completeScoreRemoteLearning(action,code,event){
  event?.preventDefault();event?.stopPropagation();clearScoreRemoteLearningTimer();
  scoreRemoteBindings=assignRemoteBinding(scoreRemoteBindings,action,code);saveScoreRemoteBindings();scoreRemoteLearningAction='';scoreRemoteLastInputAt=performance.now();scoreRemoteStatusKind='';scoreRemoteStatusMessage=`已設定「${SCORE_REMOTE_ACTION_LABELS[action]}」為 ${scoreRemoteKeyLabel(code)}`;updateScoreRemoteUi();
}
function showScoreRemoteIndicator(message,{duration=900,icon='🎮',emphasis=''}={}){
  const indicator=$('scoreRemoteIndicator');if(!indicator)return;
  const resultModal=$('resultModal'),overlayHost=resultModal&&!resultModal.classList.contains('hidden')?resultModal:(currentFullscreenElement()||$('scoreView'));
  if(overlayHost&&indicator.parentElement!==overlayHost)overlayHost.append(indicator);
  clearTimeout(scoreRemoteIndicatorTimer);cancelAnimationFrame(scoreRemoteIndicatorFrame);indicator.textContent=`${icon} ${message}`;indicator.classList.toggle('official-start',emphasis==='official');indicator.classList.remove('hidden');
  // The countdown starts after the first paint; heavy renders can delay that paint past the whole duration.
  scoreRemoteIndicatorFrame=requestAnimationFrame(()=>{scoreRemoteIndicatorFrame=requestAnimationFrame(()=>{scoreRemoteIndicatorFrame=0;scoreRemoteIndicatorTimer=setTimeout(hideScoreRemoteIndicator,duration)})});
}
function hideScoreRemoteIndicator(){
  const indicator=$('scoreRemoteIndicator');if(!indicator)return;
  clearTimeout(scoreRemoteIndicatorTimer);cancelAnimationFrame(scoreRemoteIndicatorFrame);scoreRemoteIndicatorFrame=0;indicator.classList.add('hidden');if($('scoreView')&&indicator.parentElement!==$('scoreView'))$('scoreView').append(indicator);
}
function officialStartIndicatorVisible(){
  const indicator=$('scoreRemoteIndicator');
  return Boolean(indicator?.classList.contains('official-start')&&!indicator.classList.contains('hidden'));
}
function dismissOfficialStartIndicator(){if(officialStartIndicatorVisible())hideScoreRemoteIndicator()}
function matchHasOfficiallyStarted(match=state.match){return Boolean(match?.startedAt)}
function noteDisplayedMatch(){
  const id=String(state.match?.matchId||'');
  if(id===currentMatchShownId)return;
  currentMatchShownId=id;currentMatchShownAt=Date.now();
}
function markMatchOfficialStarted(requestedAt){
  const match=state.match;
  if(!isHost||!match.active||match.winner!==null)return false;
  if(matchHasOfficiallyStarted(match)){if(!officialStartIndicatorVisible())showScoreRemoteIndicator('比賽正式開始',{duration:2500,icon:'✅',emphasis:'official'});return true}
  androidOfficialStartPending=null;
  const now=Date.now(),requestedMillis=timestampMillis(requestedAt);
  match.startedAt=new Date(Number.isFinite(requestedMillis)?Math.min(requestedMillis,now):now).toISOString();
  saveLiveScoreSoon();renderDashboard();renderHistory();renderScore();
  showScoreRemoteIndicator('比賽正式開始',{duration:2500,icon:'✅',emphasis:'official'});
  return true;
}
function performScoreRemoteAction(action){
  const match=state.match;
  if(action==='teamAPlus'||action==='teamBPlus'){
    if(match.winner!==null)return false;
    match.rallies.push(action==='teamAPlus'?0:1);replay();return true;
  }
  if(action==='undo'){
    if(!match.rallies.length)return false;match.rallies.pop();replay();return true;
  }
  const team=action==='teamAMinus'?0:action==='teamBMinus'?1:-1,index=match.rallies.lastIndexOf(team);
  if(index<0)return false;match.rallies.splice(index,1);replay();return true;
}
let androidRemoteFeedbackTimer=null,scoreSnapshotReady=false;
function hasAndroidRemoteKeyAccessBridge(){
  return requestedAndroidRemote&&typeof window.BcmAndroid?.isRemoteKeyAccessEnabled==='function';
}
function isAndroidRemoteKeyAccessEnabled(){
  if(!hasAndroidRemoteKeyAccessBridge())return true;
  try{return Boolean(window.BcmAndroid.isRemoteKeyAccessEnabled())}catch{return false}
}
function hasAndroidRecordingModeBridge(){
  return requestedAndroidRemote&&typeof window.BcmAndroid?.isRecordingModeEnabled==='function';
}
function isAndroidRecordingModeEnabled(){
  if(!hasAndroidRecordingModeBridge())return false;
  try{return Boolean(window.BcmAndroid.isRecordingModeEnabled())}catch{return false}
}
function setAndroidRemoteFeedback(message,kind=''){
  const feedback=$('androidRemoteFeedback');if(!feedback)return;
  clearTimeout(androidRemoteFeedbackTimer);feedback.textContent=message;feedback.className=`android-remote-feedback ${kind}`.trim();
  androidRemoteFeedbackTimer=setTimeout(()=>{feedback.textContent='等待快門遙控器按鍵';feedback.className='android-remote-feedback'},1800);
}
function renderAndroidRemote(){
  const view=$('androidRemoteView');if(!view)return;
  if(!requestedAndroidRemote||!roomId){view.classList.add('hidden');return}
  $('landing').classList.add('hidden');$('app').classList.add('hidden');$('scoreView').classList.add('hidden');view.classList.remove('hidden');
  const match=state.match,ready=isHost&&match.active&&match.winner===null,canUndo=isHost&&match.active&&match.rallies.length>0;
  try{window.BcmAndroid?.updateRemoteSession?.(roomId,isHost,!!match.active,Math.max(1,Number(state.rules?.target)||11),Math.max(1,Number(state.rules?.cap)||15),!!state.rules?.deuce)}catch{}
  const hasKeyAccessBridge=hasAndroidRemoteKeyAccessBridge(),keyAccessEnabled=isAndroidRemoteKeyAccessEnabled();
  const hasRecordingBridge=hasAndroidRecordingModeBridge();
  $('androidRemoteRoom').textContent=roomId;
  $('androidRemoteConnection').textContent=!navigator.onLine?'離線中':hasKeyAccessBridge&&!keyAccessEnabled?'待開啟按鍵權限':'已連線';
  $('androidRemoteConnection').classList.toggle('offline',!navigator.onLine);
  $('androidRemoteConnection').classList.toggle('pending',navigator.onLine&&hasKeyAccessBridge&&!keyAccessEnabled);
  $('androidRemoteKeyAccess').classList.toggle('hidden',!hasKeyAccessBridge||keyAccessEnabled);
  $('androidRemoteRecording').classList.toggle('hidden',!hasRecordingBridge);
  $('androidRemoteOpenBroadcast').disabled=!keyAccessEnabled||!isHost;
  $('androidRemoteOpenRecordings').classList.toggle('hidden',typeof window.BcmAndroid?.openRecordings!=='function');
  $('androidRemotePermission').classList.toggle('hidden',isHost);
  $('androidRemoteIdle').classList.toggle('hidden',isHost&&match.active&&match.winner===null);
  $('androidRemoteIdle').querySelector('strong').textContent=!isHost?'🔒 尚未取得管理員權限':match.winner!==null?'🏁 本場比賽結束':'🏸 等待比賽開始';
  $('androidRemoteMatch').classList.toggle('hidden',!isHost||!match.active);
  $('androidRemoteScoreA').textContent=match.scores?.[0]??0;$('androidRemoteScoreB').textContent=match.scores?.[1]??0;
  $('androidRemoteNamesA').textContent=(match.players?.[0]||[]).map(pname).join('／')||'—';$('androidRemoteNamesB').textContent=(match.players?.[1]||[]).map(pname).join('／')||'—';
  $('androidRemoteAPlus').disabled=!ready;$('androidRemoteBPlus').disabled=!ready;$('androidRemoteUndo').disabled=!canUndo;
}
function handleAndroidRemoteAction(action){
  if(!requestedAndroidRemote)return false;
  if(!isHost){setAndroidRemoteFeedback('請先完成管理員登入','error');return false}
  if(!remoteControlRef){setAndroidRemoteFeedback('尚未連接遙控通道','error');return false}
  const id=randomToken(),command={id,action,matchId:state.match.matchId||'',clientCreatedAt:Date.now()};
  setDoc(doc(db,'badmintonRooms',roomId,'remoteControl',`score-${id}`),command).then(()=>setAndroidRemoteFeedback('已送出遙控器指令','success')).catch(()=>setAndroidRemoteFeedback('遙控器指令傳送失敗','error'));
  return true;
}
function sendRemoteStartMatchCommand(){
  if(!remoteControlRef||!isHost){setAndroidRemoteFeedback('目前無法開始比賽','error');return false}
  const startMatchCommand={id:randomToken(),matchId:state.match.matchId||'',createdAt:new Date().toISOString()};
  setDoc(remoteControlRef,{startMatchCommand,updatedAt:serverTimestamp()},{merge:true}).then(()=>setAndroidRemoteFeedback('已送出開始比賽','success')).catch(()=>setAndroidRemoteFeedback('開始比賽指令傳送失敗','error'));
  return true;
}
function sendRemoteNextMatchCommand(){
  if(!remoteControlRef||!isHost||state.match.winner===null){setAndroidRemoteFeedback('目前無法開始下一場','error');return false}
  const nextMatchCommand={id:randomToken(),matchId:state.match.matchId||'',createdAt:new Date().toISOString()};
  setDoc(remoteControlRef,{nextMatchCommand,updatedAt:serverTimestamp()},{merge:true}).then(()=>setAndroidRemoteFeedback('已送出開始下一場','success')).catch(()=>setAndroidRemoteFeedback('開始下一場指令傳送失敗','error'));
  return true;
}
window.bcmAndroidRemoteInput=action=>handleAndroidRemoteAction(String(action||''));
window.bcmAndroidRemoteUseShuttle=()=>handleAndroidRemoteAction('useShuttle');
window.bcmAndroidRemoteReturnShuttle=()=>handleAndroidRemoteAction('returnShuttle');
window.bcmAndroidRemoteOfficialStart=()=>{
  if(!requestedAndroidRemote||!isHost||!state.match.active||state.match.winner!==null||!remoteControlRef){setAndroidRemoteFeedback('目前無法正式開始比賽','error');return false}
  const command={id:randomToken(),matchId:state.match.matchId||'',createdAt:new Date().toISOString()};
  setDoc(remoteControlRef,{officialStartCommand:command,updatedAt:serverTimestamp()},{merge:true}).then(()=>setAndroidRemoteFeedback('已送出正式開始比賽','success')).catch(()=>setAndroidRemoteFeedback('正式開始指令傳送失敗','error'));
  return true;
};
window.bcmAndroidRemoteFullscreen=window.bcmAndroidRemoteOfficialStart;
window.bcmAndroidKeyAccessChanged=()=>{renderAndroidRemote();return true};
window.bcmAndroidRecordingModeChanged=()=>{renderAndroidRemote();return true};
window.bcmAndroidRemoteKeyDetected=label=>{
  if(!requestedAndroidRemote)return false;
  setAndroidRemoteFeedback(`已收到 ${String(label||'遙控器按鍵')}，處理中…`,'detected');
  return true;
};
function handleScoreRemoteCode(event,code){
  if(scoreRemoteLearningAction){
    if(!code||['ShiftLeft','ShiftRight','ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight'].includes(code))return;
    if(code==='Escape'){event.preventDefault();clearScoreRemoteLearningTimer();scoreRemoteLearningAction='';scoreRemoteStatusMessage='已取消按鍵學習';updateScoreRemoteUi();return}
    const action=scoreRemoteLearningAction;
    completeScoreRemoteLearning(action,code,event);return;
  }
  const action=remoteActionForCode(scoreRemoteBindings,code);
  const correctingFinishedMatch=state.match.winner!==null&&['undo','teamAMinus','teamBMinus'].includes(action);
  if(!action||(!correctingFinishedMatch&&!shouldHandleRemoteInput({enabled:scoreRemoteEnabled,isHost,scoreVisible:!$('scoreView').classList.contains('hidden'),matchActive:state.match.active,matchFinished:state.match.winner!==null,repeat:event.repeat,editable:isEditableRemoteTarget(event.target)})))return;
  if(correctingFinishedMatch&&(!scoreRemoteEnabled||!isHost||$('scoreView').classList.contains('hidden')||event.repeat||isEditableRemoteTarget(event.target)))return;
  const now=performance.now();
  if(now-scoreRemoteLastInputAt<120)return;scoreRemoteLastInputAt=now;
  event.preventDefault();
  if(performScoreRemoteAction(action)){showScoreRemoteIndicator(SCORE_REMOTE_ACTION_LABELS[action]);updateScoreRemoteUi()}
}
function handleScoreRemoteKeyboard(event){
  const code=remoteEventCode(event),phase=event.type;
  const decision=advanceRemotePressState(scoreRemotePressedCodes,code,phase,event.repeat);scoreRemotePressedCodes=decision.pressedCodes;
  if(phase==='keypress'&&code)setTimeout(()=>scoreRemotePressedCodes.delete(code),650);
  if(decision.shouldHandle)handleScoreRemoteCode(event,code);
}
function handleScoreRemoteVirtualClick(event){
  if(fastTapGuard.dispatching)return;
  if(event.detail!==0)return;
  if(scoreRemoteLearningAction){completeScoreRemoteLearning(scoreRemoteLearningAction,VIRTUAL_REMOTE_CLICK_CODE,event);return}
  handleScoreRemoteCode(event,VIRTUAL_REMOTE_CLICK_CODE);
}

async function sha256(text){const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('')}
function encodeState(src){
  const m=src.match||{};
  const notices=ensureShuttleCostNotice(normalizeAdminNotices(src));
  const legacyActiveTubeId=String(src.shuttleLegacyActiveTubeId||'').trim().slice(0,128);
  const noTrackingTubeIds=[...new Set((Array.isArray(src.shuttleNoTrackingTubeIds)?src.shuttleNoTrackingTubeIds:[]).map(id=>String(id||'').trim()).filter(Boolean))].slice(0,20);
  return {
    version:9.8,
    matchFormat:src.matchFormat==='singles'?'singles':'doubles',
    roster:Array.isArray(src.roster)?src.roster.map(playerRecord=>{const rackets=normalizePlayerRackets(playerRecord);return{...applyPlayerRackets(playerRecord,rackets),gender:normalizePlayerGender(playerRecord.gender),memberType:normalizePlayerType(playerRecord.memberType),ownerHashes:playerOwnerHashes(playerRecord).join('|')}}):[],
    retiredPlayers:normalizeRetiredPlayers(src.retiredPlayers),
    adminPlayerIds:[...new Set((Array.isArray(src.adminPlayerIds)?src.adminPlayerIds:[]).map(id=>String(id||'').trim()).filter(Boolean))].slice(0,20),
    attendance:Array.isArray(src.attendance)?src.attendance:[],
    lineupRevision:Math.max(0,Number(src.lineupRevision)||0),
    court:Array.isArray(src.court)?src.court:[],
    waitingQueue:Array.isArray(src.waitingQueue)?src.waitingQueue:[],
    queueDraftChosen:Array.isArray(src.queueDraftChosen)?src.queueDraftChosen:[],
    priority:src.priority||null,
    lastLoserReplayPlayerId:src.lastLoserReplayPlayerId||null,
    match:{
      active:!!m.active,
      format:(m.format||src.matchFormat)==='singles'?'singles':'doubles',
      teamA:Array.isArray(m.players?.[0])?m.players[0]:[],
      teamB:Array.isArray(m.players?.[1])?m.players[1]:[],
      scores:Array.isArray(m.scores)?m.scores:[0,0],
      rallies:Array.isArray(m.rallies)?m.rallies:[],
      serving:Number.isInteger(m.serving)?m.serving:0,
      posA:Array.isArray(m.positions?.[0])?m.positions[0]:[0,1],
      posB:Array.isArray(m.positions?.[1])?m.positions[1]:[0,1],
      winner:m.winner===0||m.winner===1?m.winner:null,
      matchId:m.matchId||null,
      ...(Number(m.syncEpoch)>0?{syncEpoch:Number(m.syncEpoch)}:{}),
      practice:!!m.practice,
      startedAt:m.startedAt||''
    },
    matchRollback:normalizeFinishedMatchRollback(src.matchRollback),
    rules:{...src.rules},
    matchReplayPlaylistTitle:normalizeMatchReplayTitle(src.matchReplayPlaylistTitle),
    matchReplayPlaylistUrl:normalizeYouTubePlaylistUrl(src.matchReplayPlaylistUrl),
    nextCall:src.nextCall&&Array.isArray(src.nextCall.players)?{
      players:src.nextCall.players.filter(Boolean).slice(0,4),
      createdAt:src.nextCall.createdAt||''
    }:null,
    schedulePoll:{
      status:src.schedulePoll?.status==='closed'?'closed':'open',
      createdAt:src.schedulePoll?.createdAt||'',
      deadlineAt:src.schedulePoll?.deadlineAt||'',
      autoCycle:src.schedulePoll?.autoCycle||'',
      options:(Array.isArray(src.schedulePoll?.options)?src.schedulePoll.options:[]).map(o=>({id:o.id||randomToken(),date:o.date||'',time:o.time||'',endTime:o.endTime||'',note:String(o.note||'').trim()==='飛颺'?'飛颺羽球館':o.note||''})),
      votes:src.schedulePoll?.votes&&typeof src.schedulePoll.votes==='object'?src.schedulePoll.votes:{},
      voterPlayers:src.schedulePoll?.voterPlayers&&typeof src.schedulePoll.voterPlayers==='object'?src.schedulePoll.voterPlayers:{},manualParticipants:cleanManualPollParticipants(src.schedulePoll?.manualParticipants)
    },
    pollHistory:cleanPollHistory(src.pollHistory),
    nextEvent:cleanNextEvent(src.nextEvent),
    nextEvents:normalizeNextEvents(src),
    adminNotice:notices[0]||null,
    adminNotices:notices,
    deletedInboxIds:normalizeDeletedInboxIds(src.deletedInboxIds),
    systemInbox:visibleSystemInbox(mergeSystemInbox(src.systemInbox,appendOpeningBookingInbox(src.systemInbox,src.schedulePoll,new Date().toISOString(),src.deletedInboxIds)),src.deletedInboxIds),
    shuttleTubes:enforceLegacyActiveShuttleTube(src.shuttleTubes,legacyActiveTubeId),
    shuttlePresets:seedShuttlePresets(src.shuttlePresets,src.shuttleTubes),
    shuttleLegacyActiveTubeId:legacyActiveTubeId,
    shuttleNoTrackingTubeIds:noTrackingTubeIds,
    matchTimelineStarts:src.matchTimelineStarts&&typeof src.matchTimelineStarts==='object'?src.matchTimelineStarts:{},
    hiddenTimelineDates:cleanTimelineDates(src.hiddenTimelineDates),
    deletedMatchIds:mergeDeletedMatchIds(src.deletedMatchIds),
    statsLedger:encodeStatsLedger(src.statsLedger),
    history:(Array.isArray(src.history)?src.history:[]).map(h=>({
      matchId:h.matchId||randomToken(),
      time:h.time||'',
      teamA1:h.teams?.[0]?.[0]||'',
      teamA2:h.teams?.[0]?.[1]||'',
      teamB1:h.teams?.[1]?.[0]||'',
      teamB2:h.teams?.[1]?.[1]||'',
      scoreA:h.scores?.[0]??0,
      scoreB:h.scores?.[1]??0,
      winner:h.winner===0||h.winner===1?h.winner:null,
      deficit:Math.max(0,Math.floor(Number(h.deficit)||0)),
      serveRuns:normalizeServeRuns(h.serveRuns),
      format:h.format==='singles'?'singles':'doubles',
      practice:!!h.practice,
      endedAt:h.endedAt||'',
      startedAt:h.startedAt||'',
      dateKey:h.dateKey||'',
      monthKey:h.monthKey||''
    }))
  }
}

const DEFAULT_VOICE_NAMES={'緁':'潔','Yoyo':'優又','建昱':'見育','郁荏':'玉刃'};
function defaultVoiceName(name){return DEFAULT_VOICE_NAMES[String(name||'')]||''}
function decodeState(d){
  const base=initialState(), m=d.match||{};
  const legacyActiveTubeId=String(d.shuttleLegacyActiveTubeId||'').trim().slice(0,128);
  const noTrackingTubeIds=[...new Set((Array.isArray(d.shuttleNoTrackingTubeIds)?d.shuttleNoTrackingTubeIds:[]).map(id=>String(id||'').trim()).filter(Boolean))].slice(0,20);
  const history=Array.isArray(d.history)?d.history.map(h=>{
    if(Array.isArray(h.teams)) return {...h,format:h.format==='singles'?'singles':'doubles'};
    return {
      matchId:h.matchId||randomToken(),
      time:h.time||'',
      teams:[[h.teamA1||'',h.teamA2||''].filter(Boolean),[h.teamB1||'',h.teamB2||''].filter(Boolean)],
      scores:[h.scoreA??0,h.scoreB??0],
      winner:h.winner===0||h.winner===1?h.winner:null,
      deficit:Math.max(0,Math.floor(Number(h.deficit)||0)),
      serveRuns:normalizeServeRuns(h.serveRuns),
      format:h.format==='singles'?'singles':'doubles',
      testMode:!!h.testMode,
      practice:!!h.practice,
      endedAt:h.endedAt||'',
      startedAt:h.startedAt||'',
      dateKey:h.dateKey||'',
      monthKey:h.monthKey||''
    }
  }).filter(h=>!h.testMode):[];
  const statsLedger=decodeStatsLedger(d.statsLedger);
  return {
    ...base,...d,
    matchFormat:d.matchFormat==='singles'?'singles':'doubles',
    rules:{...base.rules,...(d.rules||{})},
    match:{
      ...base.match,...m,
      format:(m.format||d.matchFormat)==='singles'?'singles':'doubles',
      practice:!!m.practice||!!m.testMode,
      players:Array.isArray(m.players)?m.players:[Array.isArray(m.teamA)?m.teamA:[],Array.isArray(m.teamB)?m.teamB:[]],
      positions:Array.isArray(m.positions)?m.positions:[Array.isArray(m.posA)?m.posA:[0,1],Array.isArray(m.posB)?m.posB:[0,1]]
    },
    matchRollback:normalizeFinishedMatchRollback(d.matchRollback),
    roster:Array.isArray(d.roster)?d.roster.map(p=>{const rackets=normalizePlayerRackets(p);return{...applyPlayerRackets(p,rackets),gender:normalizePlayerGender(p.gender),memberType:normalizePlayerType(p.memberType),ownerHashes:playerOwnerHashes(p),voiceName:p.voiceName||defaultVoiceName(p.name),favorite:!!p.favorite}}):[],
    retiredPlayers:normalizeRetiredPlayers(d.retiredPlayers),
    adminPlayerIds:[...new Set((Array.isArray(d.adminPlayerIds)?d.adminPlayerIds:[]).map(id=>String(id||'').trim()).filter(Boolean))].slice(0,20),
    attendance:Array.isArray(d.attendance)?d.attendance:[],
    lineupRevision:Math.max(0,Number(d.lineupRevision)||0),
    court:Array.isArray(d.court)?d.court:[],
    waitingQueue:Array.isArray(d.waitingQueue)?d.waitingQueue:[],
    queueDraftChosen:Array.isArray(d.queueDraftChosen)?d.queueDraftChosen:[],
    lastLoserReplayPlayerId:d.lastLoserReplayPlayerId||null,
    matchReplayPlaylistTitle:normalizeMatchReplayTitle(d.matchReplayPlaylistTitle),
    matchReplayPlaylistUrl:normalizeYouTubePlaylistUrl(d.matchReplayPlaylistUrl),
    nextCall:d.nextCall&&Array.isArray(d.nextCall.players)?{
      players:d.nextCall.players.filter(Boolean).slice(0,4),
      createdAt:d.nextCall.createdAt||''
    }:null,
    schedulePoll:{
      status:d.schedulePoll?.status==='closed'?'closed':'open',
      createdAt:d.schedulePoll?.createdAt||'',
      deadlineAt:d.schedulePoll?.deadlineAt||'',
      autoCycle:d.schedulePoll?.autoCycle||'',
      options:(Array.isArray(d.schedulePoll?.options)?d.schedulePoll.options:[]).map(o=>({...o,note:String(o.note||'').trim()==='飛颺'?'飛颺羽球館':o.note||''})),
      votes:d.schedulePoll?.votes&&typeof d.schedulePoll.votes==='object'?d.schedulePoll.votes:{},
      voterPlayers:d.schedulePoll?.voterPlayers&&typeof d.schedulePoll.voterPlayers==='object'?d.schedulePoll.voterPlayers:{},manualParticipants:cleanManualPollParticipants(d.schedulePoll?.manualParticipants)
    },
    pollHistory:cleanPollHistory(d.pollHistory),
    nextEvent:cleanNextEvent(d.nextEvent),
    nextEvents:normalizeNextEvents(d),
    adminNotice:normalizeAdminNotices(d)[0]||null,
    adminNotices:normalizeAdminNotices(d),
    deletedInboxIds:normalizeDeletedInboxIds(d.deletedInboxIds),
    systemInbox:visibleSystemInbox(d.systemInbox,d.deletedInboxIds),
    shuttleTubes:enforceLegacyActiveShuttleTube(d.shuttleTubes,legacyActiveTubeId),
    shuttlePresets:seedShuttlePresets(d.shuttlePresets,d.shuttleTubes),
    shuttleLegacyActiveTubeId:legacyActiveTubeId,
    shuttleNoTrackingTubeIds:noTrackingTubeIds,
    history:unsettledRows(history,statsLedger,historyMonth),
    statsLedger,
    deletedMatchIds:mergeDeletedMatchIds(d.deletedMatchIds),
    matchTimelineStarts:d.matchTimelineStarts&&typeof d.matchTimelineStarts==='object'?d.matchTimelineStarts:{},
    hiddenTimelineDates:cleanTimelineDates(d.hiddenTimelineDates)
  }
}


function historyFormat(h){return normalizeMatchFormat(h?.format)}
function scoredHistory(){return state.history.filter(h=>!h.practice)}
function scoredHistoryForFormat(format='all'){return scoredHistory().filter(h=>format==='all'||historyFormat(h)===format)}
function player(id){return state.roster.find(p=>p.id===id)}function retiredPlayer(id){return state.retiredPlayers?.find(p=>p.id===id)}function playerDisplay(id){return player(id)||retiredPlayer(id)}function pname(id){return playerDisplay(id)?.name||'未知球員'}function initials(n){return [...String(n||'?')].slice(0,2).join('').toUpperCase()}function avatar(id,size=''){const p=playerDisplay(id);return `<span class="avatar ${size}">${p?.avatar?`<img src="${p.avatar}" alt="">`:esc(initials(p?.name))}</span>`}function playerStats(id){let {games,wins}=ledgerPlayerRecord(state.statsLedger,id);for(const h of scoredHistory()){const teams=h.teams||[];for(let t=0;t<2;t++){if((teams[t]||[]).includes(id)){games++;if(h.winner===t)wins++}}}return{games,wins,losses:games-wins,rate:games?Math.round(wins/games*100):0}}
function localDateKey(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}function localMonthKey(d=new Date()){return localDateKey(d).slice(0,7)}
function historyMonth(h){return historyDate(h).slice(0,7)}
function historyDate(h){if(/^\d{4}-\d{2}-\d{2}$/.test(h.dateKey||''))return h.dateKey;if(h.endedAt){const d=new Date(h.endedAt);if(!isNaN(d.getTime()))return localDateKey(d)}const text=String(h.time||'');const m=text.match(/(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/);if(m)return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;const d=new Date(text);return isNaN(d.getTime())?'':localDateKey(d)}
function scopedStats(id,scope='career',month=localMonthKey(),format='all'){if(scope==='month'&&isSettledMonth(state.statsLedger,month)){const {games,wins}=ledgerMonthRecord(state.statsLedger,month,id,format);return{games,wins,losses:games-wins,rate:games?Math.round(wins/games*100):0,streak:0,kind:'',list:[]}}let {games,wins}=scope==='career'?ledgerPlayerRecord(state.statsLedger,id,format):{games:0,wins:0};const list=[];for(const h of scoredHistoryForFormat(format)){const dk=historyDate(h);if(scope==='today'&&dk!==localDateKey())continue;if(scope==='month'&&!dk.startsWith(month))continue;for(let t=0;t<2;t++){if((h.teams?.[t]||[]).includes(id)){games++;if(h.winner===t)wins++;list.push({h,won:h.winner===t})}}}let streak=0,kind='';for(const x of list.slice().reverse()){const k=x.won?'W':'L';if(!kind)kind=k;if(k!==kind)break;streak++}return{games,wins,losses:games-wins,rate:games?Math.round(wins/games*100):0,streak,kind,list}}
function relationshipStats(id){const settled=ledgerRelations(state.statsLedger,id),partners=new Map(settled.partners.map(x=>[x.id,x])),opponents=new Map(settled.opponents.map(x=>[x.id,x]));for(const h of scoredHistory()){const teams=h.teams||[];let team=-1;for(let t=0;t<2;t++)if((teams[t]||[]).includes(id)){team=t;break}if(team<0)continue;for(const pid of teams[team]||[]){if(pid===id)continue;const x=partners.get(pid)||{id:pid,games:0,wins:0};x.games++;if(h.winner===team)x.wins++;partners.set(pid,x)}for(const oid of teams[1-team]||[]){const x=opponents.get(oid)||{id:oid,games:0,wins:0};x.games++;if(h.winner===team)x.wins++;opponents.set(oid,x)}}const finish=m=>[...m.values()].map(x=>({...x,rate:x.games?Math.round(x.wins/x.games*100):0}));return{partners:finish(partners).sort((a,b)=>b.rate-a.rate||b.games-a.games||pname(a.id).localeCompare(pname(b.id))),opponents:finish(opponents).sort((a,b)=>b.games-a.games||b.rate-a.rate)}}
function playerStatus(id){const td=scopedStats(id,'today');if(!td.games)return{label:'🌱 今日尚未出賽',kind:'idle',hot:''};const label=`🏸 今日 ${td.wins} 勝 ${td.losses} 敗`;if(td.kind==='W'&&td.streak>=2)return{label,kind:'hot',hot:`🔥 手感火熱 · ${td.streak} 連勝`};return{label,kind:'normal',hot:''}}
function careerBadges(id){const c=scopedStats(id,'career'),rel=relationshipStats(id);return careerAchievementBadges({games:c.games,wins:c.wins,results:c.list,settledStreak:ledgerStreak(state.statsLedger,id),bestPartnerWins:Math.max(0,...rel.partners.map(x=>x.wins)),partnerCount:rel.partners.filter(x=>x.games>0).length,bestOpponentGames:Math.max(0,...rel.opponents.map(x=>x.games)),feats:addFeats(ledgerFeats(state.statsLedger,id),playerFeats(scoredHistory(),id,historyDate))})}
const ACHIEVEMENT_SEEN_KEY='bcmSeenAchievementsV1';
const BIRTHDAY_WISH_KEY='bcmBirthdayWishV1';
let achievementArchiveReady=false,achievementQueue=[],profileBadgeList=[];
function achievementSeenStorageKey(id){return `${ACHIEVEMENT_SEEN_KEY}:${roomId}:${id}`}
function readSeenAchievements(id){try{const value=JSON.parse(localStorage.getItem(achievementSeenStorageKey(id))||'null');return Array.isArray(value)?value.map(String):null}catch{return null}}
function rememberSeenAchievements(id,labels){try{localStorage.setItem(achievementSeenStorageKey(id),JSON.stringify([...new Set([...(readSeenAchievements(id)||[]),...labels])]))}catch{}}
// Only compare once the room snapshot and the full match archive are loaded, so partial data never looks like a new unlock.
function checkAchievementUnlocks(){
  if(!achievementArchiveReady||!roomId||!lastRoomSnapshotData||roomSnapshotFromCache||requestedAndroidRemote)return;
  if(achievementQueue.length||!$('achievementModal').classList.contains('hidden')||!$('birthdayWishModal')?.classList.contains('hidden')||!$('scoreView').classList.contains('hidden'))return;
  const id=ownedPlayerId();if(!id||!player(id))return;
  const earned=careerBadges(id).filter(([,,on])=>on),seen=readSeenAchievements(id);
  if(!seen){rememberSeenAchievements(id,earned.map(([,label])=>label));return}
  achievementQueue=unseenAchievements(earned,seen).map(badge=>({id,badge}));
  showNextAchievement();
}
function showAchievementCard({icon,title,note,button}){
  $('achievementIcon').textContent=icon;
  $('achievementTitle').textContent=title;
  $('achievementCondition').textContent=note||'';
  $('closeAchievement').textContent=button;
  $('achievementModal').classList.remove('hidden');
}
function showNextAchievement(){
  const next=achievementQueue[0];
  if(!next){$('achievementModal').classList.add('hidden');return}
  const [icon,label,,note]=next.badge;
  showAchievementCard({icon,title:`恭喜您已解鎖「${label}」成就`,note,button:'太棒了'});
}
function showAchievementDetail(index){
  const badge=profileBadgeList[index];
  if(!badge?.[2]||achievementQueue.length)return;
  const [icon,label,,note]=badge;
  showAchievementCard({icon,title:label,note,button:'關閉'});
}
function birthdayWishStorageKey(playerId,dateKey=localDateKey()){return `${BIRTHDAY_WISH_KEY}:${roomId}:${playerId}:${dateKey}`}
function hasSeenBirthdayWish(playerId,dateKey=localDateKey()){try{return localStorage.getItem(birthdayWishStorageKey(playerId,dateKey))==='1'}catch{return false}}
function rememberBirthdayWish(playerId,dateKey=localDateKey()){try{localStorage.setItem(birthdayWishStorageKey(playerId,dateKey),'1')}catch{}}
function checkBirthdayWish(){
  if(!roomId||!lastRoomSnapshotData||roomSnapshotFromCache||requestedAndroidRemote)return;
  if(!$('birthdayWishModal')?.classList.contains('hidden')||!$('achievementModal').classList.contains('hidden')||achievementQueue.length||!$('scoreView').classList.contains('hidden'))return;
  const id=ownedPlayerId(),record=player(id);
  if(!record||!isBirthdayDay(record)||hasSeenBirthdayWish(id))return;
  $('birthdayWishName').textContent=record.name;
  $('birthdayWishModal').classList.remove('hidden');
}
function closeBirthdayWish(){
  const id=ownedPlayerId();
  if(id)rememberBirthdayWish(id);
  $('birthdayWishModal')?.classList.add('hidden');
  checkAchievementUnlocks();
}
function closeAchievement(){const done=achievementQueue.shift();if(done)rememberSeenAchievements(done.id,[done.badge[1]]);showNextAchievement()}
function relationRows(list,emptyText,gamesLabel='共同'){if(!list.length)return `<div class="sub">${emptyText}</div>`;return list.slice(0,3).map((x,i)=>`<div class="duo-row"><span class="duo-rank">${i+1}</span><span>${avatar(x.id,'tiny')} <strong>${esc(pname(x.id))}</strong><div class="duo-meta">${gamesLabel} ${x.games} 場 · ${x.wins} 勝</div></span><strong>${x.rate}%</strong></div>`).join('')}
function todayLeaders(format='all'){const rows=state.roster.map(p=>({p,s:scopedStats(p.id,'today',localMonthKey(),format)})).filter(x=>x.s.kind==='W'&&x.s.streak>=2);const hot=rows.sort((a,b)=>b.s.streak-a.s.streak||b.s.wins-a.s.wins)[0];return{hot}}
function formatEventDate(date,time,endTime=''){if(!date)return'';const d=new Date(`${date}T${time||'00:00'}`);if(isNaN(d.getTime()))return `${date}${time?' '+time:''}${endTime?`-${endTime}`:''}`;const dateText=d.toLocaleDateString('zh-TW',{month:'long',day:'numeric',weekday:'short'});return `${dateText}${time?` ${time}${endTime?`-${endTime}`:''}`:''}`}
function formatMoney(value){return new Intl.NumberFormat('zh-TW',{maximumFractionDigits:0}).format(wholeAmount(value))}
function cleanTransferAccount(value){return String(value||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,40)}
function cleanTransferBankCode(value){return String(value||'').replace(/\D/g,'').slice(0,3)}
function cleanTransferDetails(source={}){let transferBankCode=cleanTransferBankCode(source.transferBankCode),transferAccount=cleanTransferAccount(source.transferAccount);if(!transferBankCode&&/銀行代碼\s*\d{3}/.test(transferAccount)){transferBankCode=cleanTransferBankCode(transferAccount.match(/銀行代碼\s*(\d{3})/)?.[1]);transferAccount=cleanTransferAccount(transferAccount.replace(/.*?帳號\s*/,'').replace(/[｜|]\s*$/,''))}return{transferBankCode,transferAccount}}
function cleanEventParticipantIds(ids){return[...new Set((Array.isArray(ids)?ids:[]).map(id=>String(id||'').trim()).filter(Boolean))].slice(0,60)}
function normalizeVenueName(value){const name=String(value||'');return name.trim()==='飛颺'?'飛颺羽球館':name}
function cleanPollOption(option={}){return{...option,id:option.id||randomToken(),date:option.date||'',time:option.time||'',endTime:option.endTime||'',note:normalizeVenueName(option.note)}}
function nextEventIdentity(event={}){const explicit=String(event.id||event.optionId||event.publishedAt||'').trim();return(explicit||`${event.date||''}_${event.time||''}_${event.endTime||''}_${event.location||''}`).slice(0,180)}
function cleanNextEvent(event){if(!event||typeof event!=='object'||!event.date)return null;return{...event,id:nextEventIdentity(event),optionId:String(event.optionId||''),date:String(event.date||''),time:String(event.time||''),endTime:String(event.endTime||''),location:normalizeVenueName(event.location),note:String(event.note||''),participantIds:cleanEventParticipantIds(event.participantIds),payments:normalizeEventPayments(event.payments),sessionFee:normalizeSessionFee(event.sessionFee),...cleanTransferDetails(event),rentalTotal:wholeAmount(event.rentalTotal),participantCount:wholeAmount(event.participantCount),perPersonFee:wholeAmount(event.perPersonFee),publishedAt:String(event.publishedAt||'')}}
function normalizeNextEvents(source={}){const rows=[...(Array.isArray(source.nextEvents)?source.nextEvents:[]),source.nextEvent].map(cleanNextEvent).filter(Boolean),seen=new Set();return rows.filter(event=>{const key=nextEventIdentity(event);if(seen.has(key))return false;seen.add(key);return true}).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,30)}
function upsertNextEvent(rows,event){const clean=cleanNextEvent(event);if(!clean)return normalizeNextEvents({nextEvents:rows});return normalizeNextEvents({nextEvents:[...(Array.isArray(rows)?rows:[]).filter(row=>nextEventIdentity(row)!==clean.id),clean]})}
function primaryNextEvent(source=state){const events=normalizeNextEvents(source);return events.find(event=>shouldShowNextEventAnnouncement(event.date,localDateKey()))||events.at(-1)||null}
function cleanManualPollParticipants(rows){if(!rows||typeof rows!=='object'||Array.isArray(rows))return{};return Object.fromEntries(Object.entries(rows).map(([optionId,ids])=>[String(optionId||'').trim(),cleanEventParticipantIds(ids)]).filter(([optionId,ids])=>optionId&&ids.length).slice(0,80))}
function taipeiDateKey(now=Date.now()){return new Date(now+8*60*60*1000).toISOString().slice(0,10)}
function cleanPollHistory(rows,today=taipeiDateKey()){const normalized=(Array.isArray(rows)?rows:[]).filter(row=>row&&Array.isArray(row.options)&&row.options.length).map(row=>({id:String(row.id||row.autoCycle||row.createdAt||randomToken()),archivedAt:row.archivedAt||'',status:'closed',createdAt:row.createdAt||'',deadlineAt:row.deadlineAt||'',autoCycle:row.autoCycle||'',options:row.options.slice(0,40).map(cleanPollOption),votes:row.votes&&typeof row.votes==='object'?row.votes:{},voterPlayers:row.voterPlayers&&typeof row.voterPlayers==='object'?row.voterPlayers:{},manualParticipants:cleanManualPollParticipants(row.manualParticipants)}));return prunePollHistoryRows(normalized,today).slice(-8)}
function archiveCurrentPoll(){const poll=state.schedulePoll;if(!poll?.options?.length)return;const snapshot={...poll,id:poll.autoCycle||poll.createdAt||randomToken(),archivedAt:new Date().toISOString(),status:'closed'};state.pollHistory=cleanPollHistory([...state.pollHistory.filter(row=>row.id!==snapshot.id),snapshot])}
function confirmationPoll(){return state.schedulePoll}
const TRANSFER_DETAILS_KEY='bdVFavoriteTransferDetails';
const TRANSFER_PICKERS=[['confirmTransferBankCode','confirmTransferAccount','confirmTransferOptions'],['editNextEventTransferBankCode','editNextEventTransferAccount','editTransferOptions']];
function cleanFavoriteTransferAccounts(rows){const source=Array.isArray(rows)?rows:rows&&typeof rows==='object'?[rows]:[];const seen=new Set();return source.map(cleanTransferDetails).filter(row=>{const key=`${row.transferBankCode}|${row.transferAccount}`;if(!row.transferAccount||seen.has(key))return false;seen.add(key);return true}).slice(0,12)}
function favoriteTransferAccounts(){try{return cleanFavoriteTransferAccounts(JSON.parse(localStorage.getItem(TRANSFER_DETAILS_KEY)||'[]'))}catch{return[]}}
function favoriteTransferDetails(){return favoriteTransferAccounts()[0]||{transferBankCode:'',transferAccount:''}}
function saveFavoriteTransferDetails(transferBankCode,transferAccount,{cloud=true}={}){const details=cleanTransferDetails({transferBankCode,transferAccount});if(!details.transferAccount)return details;const rows=cleanFavoriteTransferAccounts([details,...favoriteTransferAccounts()]);localStorage.setItem(TRANSFER_DETAILS_KEY,JSON.stringify(rows));renderFavoriteTransferOptions();if(cloud)queueDeviceProfileSave();return details}
function saveFavoriteTransferDetailsFromInputs(bankCodeId,accountId){const transferBankCode=cleanTransferBankCode($(bankCodeId)?.value),transferAccount=cleanTransferAccount($(accountId)?.value);if(!transferAccount)return alert('請先輸入轉帳帳號。');if(transferBankCode.length!==3)return alert('銀行代碼請輸入 3 碼。');saveFavoriteTransferDetails(transferBankCode,transferAccount);alert(`已加入常用轉帳資料：${transferBankCode}｜${transferAccount}`)}
function applyFavoriteTransferDetails(bankCodeId,accountId){const bankCode=$(bankCodeId),account=$(accountId),details=favoriteTransferDetails();if(bankCode&&!bankCode.value)bankCode.value=details.transferBankCode;if(account&&!account.value)account.value=details.transferAccount}
function closeTransferOptions(exceptId=''){for(const[,,panelId]of TRANSFER_PICKERS)if(panelId!==exceptId)$(panelId)?.classList.add('hidden')}
function renderTransferOptions(bankCodeId,accountId,panelId,open=false){const account=$(accountId),panel=$(panelId);if(!account||!panel)return;const query=account.value.trim(),rows=favoriteTransferAccounts().filter(row=>!query||row.transferAccount.includes(query));panel.innerHTML=rows.map(row=>`<button class="venue-option transfer-option" type="button" role="option" data-bank-code="${esc(row.transferBankCode)}" data-transfer-account="${esc(row.transferAccount)}"><strong>${esc(row.transferBankCode)}</strong><span>${esc(row.transferAccount)}</span></button>`).join('');panel.classList.toggle('hidden',!open||!rows.length);panel.querySelectorAll('[data-transfer-account]').forEach(button=>button.onclick=()=>{$(bankCodeId).value=button.dataset.bankCode;account.value=button.dataset.transferAccount;account.dispatchEvent(new Event('change'));panel.classList.add('hidden')})}
function renderFavoriteTransferOptions(){for(const[bankCodeId,accountId,panelId]of TRANSFER_PICKERS)renderTransferOptions(bankCodeId,accountId,panelId,false)}
function bindTransferPicker(bankCodeId,accountId,panelId){const input=$(accountId);if(!input)return;const open=()=>{closeTransferOptions(panelId);renderTransferOptions(bankCodeId,accountId,panelId,true)};input.addEventListener('focus',open);input.addEventListener('click',open);input.addEventListener('input',open)}
function googleMapsUrl(place){const query=String(place||'').trim();return query?`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`:''}
function googleMapsLink(place,label='Google Maps'){const href=googleMapsUrl(place);return href?`<a class="map-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="在 Google Maps 查看 ${esc(place)}">📍 ${esc(label)}</a>`:''}
const FAVORITE_VENUES_KEY='bdVFavoriteVenues';
const VENUE_PICKERS=[['pollNote','pollVenueOptions'],['confirmLocation','confirmVenueOptions'],['editNextEventLocation','editVenueOptions']];
function cleanFavoriteVenues(rows){return[...new Set((Array.isArray(rows)?rows:[]).map(name=>String(name||'').trim()).filter(Boolean))].slice(0,20)}
function mergeFavoriteVenues(localRows,cloudRows){return cleanFavoriteVenues(['立羽',...cleanFavoriteVenues(cloudRows),...cleanFavoriteVenues(localRows)])}
function favoriteVenues(){try{return mergeFavoriteVenues(JSON.parse(localStorage.getItem(FAVORITE_VENUES_KEY)||'[]'),[])}catch{return['立羽']}}
function closeVenueOptions(exceptId=''){for(const[,panelId]of VENUE_PICKERS)if(panelId!==exceptId)$(panelId)?.classList.add('hidden')}
function renderVenueOptions(inputId,panelId,open=false){const input=$(inputId),panel=$(panelId);if(!input||!panel)return;const query=input.value.trim().toLowerCase(),venues=favoriteVenues().filter(name=>!query||name.toLowerCase().includes(query));panel.innerHTML=venues.map(name=>`<button class="venue-option" type="button" role="option" data-venue-name="${esc(name)}">${esc(name)}</button>`).join('');panel.classList.toggle('hidden',!open||!venues.length);panel.querySelectorAll('[data-venue-name]').forEach(button=>button.onclick=()=>{input.value=button.dataset.venueName;input.dispatchEvent(new Event('input',{bubbles:true}));panel.classList.add('hidden')})}
function renderFavoriteVenues(){for(const[inputId,panelId]of VENUE_PICKERS)renderVenueOptions(inputId,panelId,false)}
function bindVenuePicker(inputId,panelId){const input=$(inputId);if(!input)return;const open=()=>{closeVenueOptions(panelId);renderVenueOptions(inputId,panelId,true)};input.addEventListener('focus',open);input.addEventListener('click',open);input.addEventListener('input',open)}
function saveFavoriteVenue(inputId){const input=$(inputId),name=String(input?.value||'').trim();if(!name)return alert('請先輸入球館名稱。');const venues=mergeFavoriteVenues(favoriteVenues(),[name]);localStorage.setItem(FAVORITE_VENUES_KEY,JSON.stringify(venues));renderFavoriteVenues();queueDeviceProfileSave();alert(`已加入常用球館：${name}`)}
function updateMapPreview(inputId,linkId){const input=$(inputId),link=$(linkId),href=googleMapsUrl(input?.value);if(!link)return;link.classList.toggle('hidden',!href);if(href){link.href=href;link.setAttribute('aria-label',`在 Google Maps 查看 ${input.value.trim()}`)}}
function updateVenueMapPreviews(){updateMapPreview('pollNote','pollLocationMap');updateMapPreview('confirmLocation','confirmLocationMap');updateMapPreview('editNextEventLocation','editNextEventLocationMap')}
function renderNextEventAnnouncement(){
  const today=localDateKey(),box=$('nextEventAnnouncement'),events=normalizeNextEvents(state).filter(event=>shouldShowNextEventAnnouncement(event.date,today)||sessionCombinedCosts(event).editable);
  if(!box)return;
  const visible=events.length>0;
  box.classList.toggle('hidden',!visible);
  if(!visible){box.innerHTML='';return}
  const claimedId=ownedPlayerId(),sessionPlayers=new Set(sessionPlayedParticipantIds());
  const cards=events.map(e=>{const participantIds=cleanEventParticipantIds(e.participantIds),plannedCount=wholeAmount(e.participantCount),costs=sessionCombinedCosts(e),participantCount=costs.applies?costs.players:plannedCount,perPersonFee=costs.editable&&costs.share?costs.share:(e.sessionFee?.amount||(costs.applies?costs.share:wholeAmount(e.perPersonFee))),{transferBankCode,transferAccount}=cleanTransferDetails(e),participantText=participantCount?`${costs.applies?'實際出賽':'預計參與'} ${formatMoney(participantCount)} 人`:costs.applies?'尚無完成比賽的球員':'預計參與人數待確認',playerNames=participantIds.map(pname).filter(name=>name!=='未知球員'),players=playerNames.length?`<div class="next-event-player-list"><strong>參與球員</strong>${esc(playerNames.join('、'))}</div>`:'',payment=perPersonFee?`<div class="next-event-payment">場租及球費 <strong class="next-event-fee-amount">${formatMoney(perPersonFee)} 元</strong></div>`:'',shuttleEdit=costs.editable&&isHost?sessionShuttleEditState(e):null,shuttleUsage=!costs.showShuttle?'':shuttleEdit?`<label class="next-event-shuttle-usage">🏸 本場使用 <input class="next-event-shuttle-used" type="number" min="${shuttleEdit.min}" max="${shuttleEdit.max}" step="1" inputmode="numeric" data-event-id="${esc(e.id)}" data-session-shuttle-used value="${shuttleEdit.used}"> 顆</label>`:`<div class="next-event-shuttle-usage">🏸 本場使用 ${formatMoney(costs.used)} 顆</div>`,transfer=transferAccount?`<div class="next-event-transfer"><span>${transferBankCode?`<span><strong>銀行代碼</strong>${esc(transferBankCode)}</span>`:''}<span><strong>轉帳帳號</strong>${esc(transferAccount)}</span></span><button class="btn" type="button" data-copy-next-event="${esc(e.id)}">複製帳號</button></div>`:'',actions=isHost?`<div class="next-event-entry-actions"><button class="btn next-event-edit-btn" type="button" data-edit-next-event="${esc(e.id)}">✏️ 編輯</button><button class="btn danger-outline" type="button" data-delete-next-event="${esc(e.id)}">刪除</button></div>`:'',paymentOpen=canReportEventPayment(e.date,localDateKey()),eligible=claimedId&&(participantIds.includes(claimedId)||sessionPlayers.has(claimedId)||e.sessionFee?.playerIds.includes(claimedId)||(e.date===localDateKey()&&state.attendance.includes(claimedId))),myStatus=eligible?eventPaymentStatus(e,claimedId):'unpaid',reportButton=eligible&&perPersonFee?`<button class="btn event-payment-report ${myStatus}" type="button" data-event-payment-report="${esc(e.id)}" ${!paymentOpen||myStatus==='confirmed'?'disabled':''}>${myStatus==='confirmed'?'✓ 已繳費':myStatus==='pending'?'⌛ 待確認':'回報已繳費'}</button>`:'',paymentRows=isHost?Object.entries(normalizeEventPayments(e.payments)):[],adminPayments=paymentRows.length?`<div class="event-payment-admin"><strong>繳費確認</strong>${paymentRows.map(([id,row])=>`<span><b>${esc(pname(id))}</b><em class="${row.status}">${row.status==='confirmed'?'已繳費':'待確認'}</em>${row.status==='pending'?`<button class="btn primary" type="button" data-event-payment-confirm="${esc(e.id)}" data-player-id="${esc(id)}">確認</button><button class="btn danger-outline" type="button" data-event-payment-reject="${esc(e.id)}" data-player-id="${esc(id)}">駁回</button>`:`<button class="btn danger-outline" type="button" data-event-payment-reject="${esc(e.id)}" data-player-id="${esc(id)}">取消</button>`}</span>`).join('')}</div>`:'';return`<article class="next-event-entry"><div class="next-event-entry-head"><div class="next-event-main">${esc(formatEventDate(e.date,e.time,e.endTime))}</div>${actions}</div><div class="next-event-place"><span>📍 ${esc(e.location||'場地待公告')}</span>${e.location?googleMapsLink(e.location,'開啟地圖'):''}</div>${e.note?`<div class="next-event-note"><strong>🏸 場地備註：</strong>${esc(e.note)}</div>`:''}<div class="next-event-facts"><div class="next-event-participants">👥 ${participantText}</div>${payment}${shuttleUsage}</div>${players}${transfer}${reportButton?`<div class="event-payment-member">${reportButton}</div>`:''}${adminPayments}</article>`}).join('');
  const activeShuttleInput=document.activeElement?.matches?.('[data-session-shuttle-used]')?document.activeElement:null;
  const shuttleDraft=activeShuttleInput?.dataset.shuttleEdited==='1'&&activeShuttleInput.value!==activeShuttleInput.dataset.shuttleRendered?{value:activeShuttleInput.value,start:activeShuttleInput.selectionStart,end:activeShuttleInput.selectionEnd}:null;
  shuttleInputRenderLock++;
  try{
  box.innerHTML=`<div class="next-event-card-head"><h3>📣 下次打球時間</h3></div><div class="next-event-list">${cards}</div>`;
  box.querySelectorAll('[data-edit-next-event]').forEach(button=>button.onclick=()=>openNextEventEditor(button.dataset.editNextEvent));
  box.querySelectorAll('[data-delete-next-event]').forEach(button=>button.onclick=()=>clearNextEvent(button.dataset.deleteNextEvent));
  box.querySelectorAll('[data-copy-next-event]').forEach(button=>button.onclick=()=>copyNextEventTransferAccount(button.dataset.copyNextEvent));
  box.querySelectorAll('[data-event-payment-report]').forEach(button=>button.onclick=()=>reportNextEventPayment(button.dataset.eventPaymentReport));
  box.querySelectorAll('[data-event-payment-confirm]').forEach(button=>button.onclick=()=>moderateNextEventPayment(button.dataset.eventPaymentConfirm,button.dataset.playerId,'confirmed'));
  box.querySelectorAll('[data-event-payment-reject]').forEach(button=>button.onclick=()=>moderateNextEventPayment(button.dataset.eventPaymentReject,button.dataset.playerId,'unpaid'));
  box.querySelectorAll('[data-session-shuttle-used]').forEach(input=>{
    input.dataset.shuttleRendered=input.value;
    input.addEventListener('input',()=>{input.dataset.shuttleEdited='1'});
    input.addEventListener('change',()=>applySessionShuttleUsed(input));
    input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();input.blur()}});
  });
  if(shuttleDraft){const input=box.querySelector('[data-session-shuttle-used]');if(input){input.value=shuttleDraft.value;input.dataset.shuttleEdited='1';input.focus({preventScroll:true});try{input.setSelectionRange(shuttleDraft.start,shuttleDraft.end)}catch{}}}
  }finally{shuttleInputRenderLock--}
  renderSessionFeeModal();
}
let sessionFeeModalEventId='';
function openSessionFeeModal(eventId){sessionFeeModalEventId=String(eventId||'');renderSessionFeeModal();$('sessionFeeModal')?.classList.toggle('hidden',!sessionFeeModalEventId)}
function closeSessionFeeModal(){sessionFeeModalEventId='';$('sessionFeeModal')?.classList.add('hidden')}
function renderSessionFeeModal(){
  const box=$('sessionFeeBody');if(!box||!sessionFeeModalEventId)return;
  const event=normalizeNextEvents(state).find(row=>row.id===sessionFeeModalEventId),fee=event?.sessionFee;
  if(!event||!fee){box.innerHTML='<p class="sub">找不到這場球局的繳費資料。</p>';return}
  const claimedId=ownedPlayerId(),{transferBankCode,transferAccount}=cleanTransferDetails(event),status=claimedId?eventPaymentStatus(event,claimedId):'unpaid',eligible=!!claimedId&&fee.playerIds.includes(claimedId);
  const transfer=transferAccount?`<div class="next-event-transfer"><span>${transferBankCode?`<span><strong>銀行代碼</strong>${esc(transferBankCode)}</span>`:''}<span><strong>轉帳帳號</strong>${esc(transferAccount)}</span></span><button class="btn" type="button" data-copy-next-event="${esc(event.id)}">複製帳號</button></div>`:'';
  const report=!claimedId?'<p class="sub">請先認領自己的球員資料。</p>':eligible?`<div class="event-payment-member"><button class="btn event-payment-report ${status}" type="button" data-event-payment-report="${esc(event.id)}" ${status==='confirmed'?'disabled':''}>${status==='confirmed'?'✓ 已繳費':status==='pending'?'⌛ 待確認':'回報已繳費'}</button></div>`:'<p class="sub">你不在這場球局的繳費名單中。</p>';
  box.innerHTML=`<div class="next-event-main">${esc(formatEventDate(event.date,event.time,event.endTime))}</div><div class="next-event-payment">今日繳費 <strong class="next-event-fee-amount">${formatMoney(fee.amount)} 元</strong></div>${transfer}${report}`;
  box.querySelectorAll('[data-copy-next-event]').forEach(button=>button.onclick=()=>copyNextEventTransferAccount(button.dataset.copyNextEvent));
  box.querySelectorAll('[data-event-payment-report]').forEach(button=>button.onclick=()=>reportNextEventPayment(button.dataset.eventPaymentReport));
}
async function writeNextEventPayment(eventId,playerId,status){
  if(!roomRef)return;
  const updatedEvents=await runTransaction(db,async tx=>{
    const snap=await tx.get(roomRef);if(!snap.exists())throw new Error('房間不存在');
    const decoded=decodeState(snap.data()),claimed=decoded.roster.find(item=>item.id===playerId&&playerOwnerHashes(item).includes(selfHash));
    if(!isHost&&!claimed)throw new Error('請先認領自己的球員資料。');
    const events=normalizeNextEvents(decoded),index=events.findIndex(event=>event.id===eventId);if(index<0)throw new Error('找不到這場球局。');
    events[index]=updateEventPayment(events[index],playerId,status,new Date().toISOString());
    const nextEvent=decoded.nextEvent&&nextEventIdentity(decoded.nextEvent)===eventId?events[index]:decoded.nextEvent;
    tx.update(roomRef,{nextEvents:events,nextEvent,updatedAt:serverTimestamp()});return events;
  });
  state.nextEvents=updatedEvents;const primary=primaryNextEvent({nextEvents:updatedEvents});if(primary)state.nextEvent=primary;renderNextEventAnnouncement();
}
async function reportNextEventPayment(eventId){
  const playerId=ownedPlayerId();if(!playerId)return alert('請先認領自己的球員資料。');
  const event=normalizeNextEvents(state).find(row=>row.id===eventId);if(!event||!canReportEventPayment(event.date,localDateKey()))return;
  const status=eventPaymentStatus(event,playerId)==='pending'?'unpaid':'pending';
  try{await writeNextEventPayment(eventId,playerId,status)}catch(error){alert(formatError(error))}
}
async function moderateNextEventPayment(eventId,playerId,status){
  if(!isHost)return;
  try{await writeNextEventPayment(eventId,playerId,status)}catch(error){alert(formatError(error))}
}
async function copyNextEventTransferAccount(eventId=''){const event=normalizeNextEvents(state).find(row=>row.id===eventId)||state.nextEvent,account=cleanTransferDetails(event).transferAccount;if(!account)return;try{await navigator.clipboard.writeText(account);alert('已複製帳號，不包含銀行代碼。')}catch{prompt('請複製帳號（不包含銀行代碼）：',account)}}
function updateNextEventEditFeePreview(){
  const rentalTotal=wholeAmount($('editNextEventRentalTotal')?.value),participantCount=wholeAmount($('editNextEventParticipants')?.value),perPersonFee=calculatePerPersonFee(rentalTotal,participantCount);
  if($('editNextEventPerPersonFee'))$('editNextEventPerPersonFee').value=perPersonFee?`${formatMoney(perPersonFee)} 元`:'—';
  if($('editNextEventFeeHint'))$('editNextEventFeeHint').textContent=!rentalTotal?'輸入場租總額後自動計算。':!participantCount?'請輸入預計參與總人數。':`場租 ${formatMoney(rentalTotal)} 元 ÷ ${formatMoney(participantCount)} 人＝每人 ${formatMoney(perPersonFee)} 元`;
  return{rentalTotal,participantCount,perPersonFee};
}
function renderEventPlayerChoices(containerId,selectedIds=[],onChange){
  const box=$(containerId);if(!box)return;
  const selected=new Set(cleanEventParticipantIds(selectedIds)),rosterIds=new Set(state.roster.map(p=>p.id)),retired=[...selected].filter(id=>!rosterIds.has(id)).map(playerDisplay).filter(Boolean);
  const grouped=state.roster.length&&retired.length;
  const chip=p=>`<label class="event-player-choice"><input type="checkbox" value="${esc(p.id)}" ${selected.has(p.id)?'checked':''}>${avatar(p.id,'tiny')}<span class="event-player-name">${esc(p.name)}</span></label>`;
  const group=(title,rows)=>rows.length?`<div class="event-player-group">${grouped?`<div class="event-player-group-title">${title}</div>`:''}<div class="event-player-grid">${rows.map(chip).join('')}</div></div>`:'';
  box.innerHTML=group('球員',[...state.roster,...retired])||'<span class="sub">尚無球員名單</span>';
  box.querySelectorAll('input').forEach(input=>input.addEventListener('change',()=>onChange?.(eventPlayerChoiceIds(containerId))));
}
function eventPlayerChoiceIds(containerId){return cleanEventParticipantIds([...($(containerId)?.querySelectorAll('input:checked')||[])].map(input=>input.value))}
function syncParticipantCountFromChoices(containerId,inputId,preview){
  const ids=eventPlayerChoiceIds(containerId),input=$(inputId);
  input.min=Math.max(1,ids.length);
  if(ids.length>wholeAmount(input.value))input.value=ids.length;
  if($('editNextEventPlayerCount'))$('editNextEventPlayerCount').textContent=ids.length?`已選 ${ids.length} 人`:'未選擇';
  preview();return ids;
}
function renderEditorPlayerChoices(selectedIds,preview){
  const sync=()=>syncParticipantCountFromChoices('editNextEventPlayerChoices','editNextEventParticipants',preview);
  renderEventPlayerChoices('editNextEventPlayerChoices',selectedIds,sync);sync();
}
function clampParticipantCountToChoices(){
  const input=$('editNextEventParticipants'),selected=eventPlayerChoiceIds('editNextEventPlayerChoices').length;
  if(selected&&wholeAmount(input.value)<selected){input.value=selected;updateNextEventCreateDefaults()}
}
function syncNextEventTransferPanel(open){
  const {transferBankCode,transferAccount}=cleanTransferDetails({transferBankCode:$('editNextEventTransferBankCode').value,transferAccount:$('editNextEventTransferAccount').value});
  $('editNextEventTransferSummary').textContent=transferAccount?`${transferBankCode?`${transferBankCode}｜`:''}${transferAccount}`:'未設定';
  if(open!==undefined)$('editNextEventTransferPanel').open=open;
  return transferAccount;
}
function initTime24Picker(id){
  const box=$(id);if(!box||box.dataset.ready)return;box.dataset.ready='1';
  const select=document.createElement('select');
  select.className='input';select.setAttribute('aria-label',box.dataset.label||'');
  select.innerHTML='<option value="">--:--</option>'+Array.from({length:24},(_,h)=>{const time=`${String(h).padStart(2,'0')}:00`;return`<option value="${time}">${time}</option>`}).join('');
  box.replaceChildren(select);
  Object.defineProperty(box,'value',{
    get:()=>select.value,
    set:value=>{
      const match=String(value||'').match(/^(\d{2}):(\d{2})/),time=match?`${match[1]}:${match[2]}`:'';
      if(!match||Number(match[1])>23||Number(match[2])>59){select.value='';return}
      if(![...select.options].some(option=>option.value===time))select.add(new Option(time,time),[...select.options].find(option=>option.value>time)||null);
      select.value=time;
    }
  });
}
let nextEventEditorMode='edit',nextEventEditorId='';
function setNextEventEditorMode(mode='edit'){
  nextEventEditorMode=mode==='create'?'create':'edit';
  $('nextEventEditorTitle').textContent=nextEventEditorMode==='create'?'新增球局':'編輯下一次打球公告';
  $('saveNextEventEdits').textContent=nextEventEditorMode==='create'?'新增並發布球局':'儲存公告';
  $('editNextEventHistoryField').classList.toggle('hidden',nextEventEditorMode!=='create');
}
function historicalPollChoices(){const today=taipeiDateKey();return state.pollHistory.slice().reverse().flatMap(poll=>(poll.options||[]).filter(option=>option.date>=today).map(option=>({value:`${poll.id}::${option.id}`,poll,option})))}
function selectedHistoricalPollChoice(){const value=$('editNextEventPollOption')?.value||'';return historicalPollChoices().find(choice=>choice.value===value)||null}
function historicalPollChoiceLabel(choice){const {option,poll}=choice,date=option.date?pollDateLabel(option.date):'未設定日期';return `${date}${option.note?` · ${option.note}`:''} (${pollParticipantCount(option.id,poll)})`}
function renderHistoricalPollChoices(){const select=$('editNextEventPollOption'),choices=historicalPollChoices();if(!select)return;select.innerHTML='<option value="">手動輸入</option>'+choices.map(choice=>`<option value="${esc(choice.value)}">${esc(historicalPollChoiceLabel(choice))}</option>`).join('');select.value=''}
function updateNextEventCreateEndTimeDefault(){
  if(nextEventEditorMode!=='create'||selectedHistoricalPollChoice())return;
  const start=$('editNextEventTime')?.value,participants=$('editNextEventParticipants')?.value;
  if(start)$('editNextEventEndTime').value=suggestedEventEndTime(start,participants);
}
function updateNextEventCreateDefaults(){updateNextEventCreateEndTimeDefault();updateNextEventEditFeePreview()}
function applyHistoricalPollChoice(){const choice=selectedHistoricalPollChoice();if(!choice)return;const {poll,option}=choice,participantIds=pollParticipantIds(option.id,poll);$('editNextEventDate').value=option.date||'';$('editNextEventTime').value=option.time||'';$('editNextEventEndTime').value='';$('editNextEventLocation').value=option.note||'';$('editNextEventParticipants').value=participantIds.length||'';renderEditorPlayerChoices(participantIds,updateNextEventCreateDefaults);updateVenueMapPreviews()}
function openNextEventEditor(eventId=''){
  const event=normalizeNextEvents(state).find(row=>row.id===eventId)||cleanNextEvent(state.nextEvent);
  if(!isHost||!event?.date)return;
  setNextEventEditorMode('edit');
  nextEventEditorId=event.id;
  $('editNextEventDate').value=event.date||'';
  $('editNextEventTime').value=event.time||'';
  $('editNextEventEndTime').value=event.endTime||'';
  $('editNextEventLocation').value=event.location||'';
  $('editNextEventRentalTotal').value=wholeAmount(event.rentalTotal)||'';
  $('editNextEventParticipants').value=wholeAmount(event.participantCount)||'';
  renderEditorPlayerChoices(event.participantIds,updateNextEventEditFeePreview);
  const transferDetails=cleanTransferDetails(event);$('editNextEventTransferBankCode').value=transferDetails.transferBankCode;$('editNextEventTransferAccount').value=transferDetails.transferAccount;
  syncNextEventTransferPanel(!transferDetails.transferAccount);
  $('editNextEventNote').value=event.note||'';
  updateVenueMapPreviews();
  setNextEventEditorOpen(true);
}
function openDirectNextEventCreator(){
  if(!isHost)return;
  setNextEventEditorMode('create');
  nextEventEditorId='';
  renderHistoricalPollChoices();
  const start='01:00';
  $('editNextEventDate').value='';$('editNextEventTime').value=start;$('editNextEventEndTime').value=suggestedEventEndTime(start,0);
  $('editNextEventLocation').value='';$('editNextEventRentalTotal').value='';$('editNextEventParticipants').value='';$('editNextEventTransferBankCode').value='';$('editNextEventTransferAccount').value='';$('editNextEventNote').value='';applyFavoriteTransferDetails('editNextEventTransferBankCode','editNextEventTransferAccount');
  syncNextEventTransferPanel(!$('editNextEventTransferAccount').value);
  renderEditorPlayerChoices([],updateNextEventCreateDefaults);
  updateVenueMapPreviews();setNextEventEditorOpen(true);
}
let nextEventEditorScrollY=0;
function setNextEventEditorOpen(open){
  const modal=$('nextEventEditModal'),body=document.body;
  if(open){
    nextEventEditorScrollY=window.scrollY||document.documentElement.scrollTop||0;
    body.style.top=`-${nextEventEditorScrollY}px`;
    body.classList.add('next-event-modal-open');
    modal.classList.remove('hidden');
    modal.querySelector('.modal-card').scrollTop=0;
    return;
  }
  modal.classList.add('hidden');
  if(!body.classList.contains('next-event-modal-open'))return;
  body.classList.remove('next-event-modal-open');body.style.top='';
  window.scrollTo(0,nextEventEditorScrollY);
}
function closeNextEventEditor(){setNextEventEditorOpen(false)}
function renderAdminAnnouncement(){
  const box=$('adminAnnouncement'),notices=ensureShuttleCostNotice(normalizeAdminNotices(state));
  if(!box)return;
  state.adminNotices=notices;state.adminNotice=notices[0]||null;
  box.classList.toggle('hidden',!notices.length);
  if(!notices.length){box.innerHTML='';if(!$('adminNoticeModal').classList.contains('hidden'))renderAdminNoticeManager();return}
  box.innerHTML=notices.map(notice=>{
    const date=new Date(notice.publishedAt||''),time=!isNaN(date)?date.toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
    return `<article class="admin-notice-entry"><div class="admin-notice-entry-head"><h3>📣 ${esc(notice.title)}</h3></div><p>${esc(notice.body)}</p>${time?`<time>發布於 ${esc(time)}</time>`:''}</article>`;
  }).join('');
  if(!$('adminNoticeModal').classList.contains('hidden'))renderAdminNoticeManager();
}
function renderPollDeadlineAnnouncement(){const box=$('pollDeadlineAnnouncement'),poll=state.schedulePoll||{},hasOptions=(poll.options||[]).length>0,created=!!poll.createdAt,closed=isPollClosed(poll),deadline=poll.deadlineAt||'';if(!box)return;const visible=(hasOptions||created)&&!closed;box.classList.toggle('hidden',!visible);if(!visible){box.innerHTML='';return}const detail=!hasOptions?'候選日期準備中':deadline?`截止時間：${esc(formatPollDeadline(deadline))}`:'截止時間尚未設定';box.className='poll-deadline-card';box.innerHTML=`<div><strong>🗳️ ${hasOptions?'下次球局投票中':'新投票已建立'}</strong><p>${detail}</p></div><button id="dashboardPollBtn" class="btn primary" type="button">前往投票</button>`;const button=$('dashboardPollBtn');if(button)button.onclick=()=>page(6)}
function dashboardServingPlayerId(match){
  if(!match?.active||match.winner!==null)return'';
  const team=match.serving===1?1:0,players=match.players?.[team]||[];
  if(normalizeMatchFormat(match.format)===MATCH_FORMAT_SINGLES)return players[0]||'';
  const side=(match.scores?.[team]||0)%2===0?1:0,index=match.positions?.[team]?.[side]??0;
  return players[index]||'';
}
function renderDashboardLiveScore(match=state.match){
  const box=$('homeLiveScore');if(!box)return;
  const needed=matchPlayerCount(match?.format),teams=match?.players||[[],[]],hasLiveMatch=!!match?.active&&match?.winner===null&&teams.flat().filter(Boolean).length===needed;
  if(!hasLiveMatch){
    box.className='home-live-score idle';
    box.innerHTML='<div class="home-live-score-empty"><strong>目前沒有進行中的比賽</strong></div>';
    return;
  }
  const scores=match.scores||[0,0],winner=match.winner===0||match.winner===1?match.winner:null,serverId=dashboardServingPlayerId(match),official=matchHasOfficiallyStarted(match),status=winner!==null?'本場結束':official?'比賽進行中':'等待正式開始';
  const teamHtml=team=>{const names=(teams[team]||[]).map(id=>esc(pname(id))).join('／')||`${team===0?'A':'B'} 隊`,serving=winner===null&&match.serving===team;return `<div class="home-live-team ${winner===team?'winner':''} ${serving?'serving':''}"><span>${serving?'發球方':team===0?'A 隊':'B 隊'}</span><strong>${names}</strong></div>`};
  box.className=`home-live-score ${winner!==null?'finished':'active'}`;
  box.innerHTML=`<div class="home-live-head"><span class="club-kicker">LIVE SCORE · ${normalizeMatchFormat(match.format)===MATCH_FORMAT_SINGLES?'單打':'雙打'}</span><span class="home-live-status"><i></i>${status}</span></div><div class="home-live-board">${teamHtml(0)}<div class="home-live-numbers"><strong>${scores[0]??0}</strong><span>:</span><strong>${scores[1]??0}</strong></div>${teamHtml(1)}</div><div class="home-live-foot"><span>${serverId?`🏸 ${esc(pname(serverId))} 發球`:'比分即時同步中'}</span>${isHost?'<button id="homeLiveScoreOpen" class="btn" type="button">'+(winner!==null?'查看結果':'進入計分')+'</button>':'<span>即時同步</span>'}</div>`;
  $('homeLiveScoreOpen')?.addEventListener('click',claimScoring);
}
function renderDashboard() {
    if (!$('clubMetrics')) return;

    renderAdminAnnouncement();
    renderNextEventAnnouncement();
    renderPollDeadlineAnnouncement();

    $('dashboardDate').textContent = new Date().toLocaleDateString('zh-TW', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'short'
    });

    const m = state.match,
        teams = m.players || [[], []],
        hasCurrentMatch = !!m.startedAt && teams.flat().filter(Boolean).length === matchPlayerCount(m.format),
        month = localMonthKey(),
        recordedGames=scoredHistory(),
        monthGames = recordedGames.filter(h => historyDate(h).startsWith(month)),
        monthPlayers = new Set(monthGames.flatMap(h => (h.teams || []).flat()).filter(Boolean));
    for(const id of['endSessionBtn','resultEndSessionBtn'])if($(id))$(id).disabled=!hasCurrentMatch&&!state.nextCall&&!state.attendance.length;
    renderDashboardLiveScore(m);

    $('clubMetrics').innerHTML = `
        <div class="club-metric"><span class="club-metric-icon">🏸</span><span><strong>${monthGames.length}</strong><small>本月比賽</small></span></div>
        <div class="club-metric"><span class="club-metric-icon">🎯</span><span><strong>${ledgerTotalGames(state.statsLedger)+recordedGames.length}</strong><small>累積比賽</small></span></div>
        <div class="club-metric"><span class="club-metric-icon">🙌</span><span><strong>${monthPlayers.size}</strong><small>本月出賽球友</small></span></div>
        <div class="club-metric"><span class="club-metric-icon">👥</span><span><strong>${state.roster.length}</strong><small>球友人數</small></span></div>
    `;
    const activeTube=activeShuttleTube(),shuttleSummary=$('homeShuttleSummary');
    if(activeTube){
      const {used,cost}=currentSessionShuttleTotals(),players=shuttleParticipantCount(),share=players?cost/players:0;
      shuttleSummary.className='home-shuttle-summary';
      shuttleSummary.innerHTML=`<span><strong>🏸 ${esc(activeTube.name)}</strong><small>已使用 ${used} 顆 · 剩餘 ${activeTube.remainingShuttles} 顆</small></span><div class="home-shuttle-summary-actions"><strong class="home-shuttle-fee-amount">${players?`每人 ${formatMoney(share)} 元`:'等待完成比賽'}</strong>${isHost?'<button id="homeShuttleManagerBtn" class="btn" type="button">球桶管理</button>':''}</div>`;
    }else{
      shuttleSummary.className='home-shuttle-summary empty';shuttleSummary.innerHTML=`<span>🏸 目前沒有正在使用的球桶</span>${isHost?'<button id="homeShuttleManagerBtn" class="btn" type="button">球桶管理</button>':''}`;
    }
    $('homeShuttleManagerBtn')?.addEventListener('click',openShuttleTubeManager);

    const recent = recordedGames.slice(-3).reverse();
    $('homeRecentMatches').innerHTML = recent.map(h => {
        const scoreA = h.scores?.[0] ?? 0, scoreB = h.scores?.[1] ?? 0;
        const teamA = esc((h.teams?.[0] || []).map(pname).join('／') || 'A 隊');
        const teamB = esc((h.teams?.[1] || []).map(pname).join('／') || 'B 隊');
        const dateKey = historyDate(h), date = dateKey ? new Date(`${dateKey}T12:00:00`) : null;
        const dateLabel = date && !isNaN(date) ? date.toLocaleDateString('zh-TW',{month:'numeric',day:'numeric',weekday:'short'}) : (h.time || '');
        return `<article class="home-match-row">
          <div class="home-match-date"><span class="match-format-badge">${historyFormat(h)===MATCH_FORMAT_SINGLES?'單打':'雙打'}</span>${esc(dateLabel)}</div>
          <div class="home-match-result">
            <span class="home-match-team ${h.winner===0?'winner':''}">${teamA}</span>
            <strong class="home-match-score">${scoreA}<em>：</em>${scoreB}</strong>
            <span class="home-match-team ${h.winner===1?'winner':''}">${teamB}</span>
          </div>
        </article>`;
    }).join('') || '<div class="club-empty">完成第一場比賽後，最新結果會出現在這裡。</div>';

    const leaders = state.roster.map(p => ({p,s:scopedStats(p.id,'month',month)}))
        .filter(x => x.s.games)
        .sort((a,b) => b.s.wins-a.s.wins || b.s.rate-a.s.rate || b.s.games-a.s.games || a.p.name.localeCompare(b.p.name,'zh-Hant'))
        .slice(0,3);
    const medals = ['🥇','🥈','🥉'];
    $('homeMonthlyLeaders').innerHTML = leaders.map((x,index) => `
      <div class="home-leader-row">
        <span class="home-leader-rank">${medals[index]}</span>
        <span class="home-leader-player">${avatar(x.p.id,'tiny')}<span><strong>${esc(x.p.name)}</strong><small>${x.s.wins} 勝 ${x.s.losses} 敗</small></span></span>
        <strong class="home-leader-rate">${x.s.rate}%</strong>
      </div>
    `).join('') || '<div class="club-empty">本月完成比賽後，球友亮點會出現在這裡。</div>';

    const replayUrl = normalizeYouTubePlaylistUrl(state.matchReplayPlaylistUrl),
        replayTitle = normalizeMatchReplayTitle(state.matchReplayPlaylistTitle),
        replayCard = $('homeReplayCard');
    replayCard.classList.toggle('hidden',!replayUrl);
    replayCard.href = replayUrl || '#';
    $('homeReplayTitle').textContent = replayTitle || '比賽影片回放';
    $('homeHistoryBtn').onclick = () => page(5);
    $('homeStatsBtn').onclick = () => page(4);
}
function renderStats(){
  const month=$('monthPick').value||localMonthKey(),format=$('statsFormat')?.value||'all',sortKey=$('statsSort')?.value||'career-record',order=$('statsOrder')?.value||'desc';
  $('monthPick').value=month;
  const recordedGames=scoredHistoryForFormat(format),todayGames=recordedGames.filter(h=>historyDate(h)===localDateKey()).length,monthGames=isSettledMonth(state.statsLedger,month)?ledgerMonthGames(state.statsLedger,month,format):recordedGames.filter(h=>historyDate(h).startsWith(month)).length;
  $('statsSummary').innerHTML=`<div class="metric"><strong>${ledgerTotalGames(state.statsLedger,format)+recordedGames.length}</strong><span class="sub">生涯總場次</span></div><div class="metric"><strong>${todayGames}</strong><span class="sub">今日場次</span></div><div class="metric"><strong>${monthGames}</strong><span class="sub">選定月份場次</span></div><div class="metric"><strong>${state.roster.length}</strong><span class="sub">球員人數</span></div>`;
  const {hot}=todayLeaders(format);
  const hotStats=$('hotColdStats');hotStats.classList.toggle('hidden',!hot);hotStats.innerHTML=hot?`<div class="leader-card hot"><strong>🔥 手感火熱</strong><div>${esc(hot.p.name)} · ${hot.s.streak} 連勝 · 今日 ${hot.s.wins} 勝</div></div>`:'';
  const rows=state.roster.map(p=>({p,t:scopedStats(p.id,'today',month,format),mo:scopedStats(p.id,'month',month,format),c:scopedStats(p.id,'career',month,format)})),scope=sortKey.startsWith('career')?'c':sortKey.startsWith('today')?'t':'mo',metric=sortKey.endsWith('rate')?'rate':'record',direction=order==='asc'?1:-1;
  const compareStat=(a,b)=>metric==='rate'?a.rate-b.rate||a.games-b.games||a.wins-b.wins:a.wins-b.wins||b.losses-a.losses||a.rate-b.rate||a.games-b.games;
  rows.sort((a,b)=>direction*compareStat(a[scope],b[scope])||a.p.name.localeCompare(b.p.name,'zh-Hant'));
  $('statsBody').innerHTML=rows.map(({p,t,mo,c})=>{const st=t.kind==='W'&&t.streak>=2?`🔥 ${t.streak}連勝`:'—';return `<tr data-profile="${p.id}" style="cursor:pointer"><td>${avatar(p.id,'tiny')} <strong>${esc(p.name)}</strong></td><td>${c.games}場${c.wins}勝(${c.rate}%)</td><td>${t.games}場${t.wins}勝(${t.rate}%)</td><td>${mo.games}場${mo.wins}勝(${mo.rate}%)</td><td>${st}</td></tr>`}).join('');
  all('[data-profile]').forEach(x=>x.onclick=()=>openEdit(x.dataset.profile));
}


let pollDeadlineTimer=null,pollDraft=null;
function pollDeadlineMs(poll=state.schedulePoll){const ms=Date.parse(poll?.deadlineAt||'');return Number.isFinite(ms)?ms:0}
function isPollDeadlinePassed(poll=state.schedulePoll,now=Date.now()){const ms=pollDeadlineMs(poll);return !!ms&&ms<=now}
function isPollClosed(poll=state.schedulePoll,now=Date.now()){return poll?.status==='closed'||isPollDeadlinePassed(poll,now)}
let recruitingDialogScrollY=0;
function recruitingOwnOptionIds(poll=state.schedulePoll){
  const own=ownedPlayerId(),values=[];
  if(own){for(const [deviceHash,playerId] of Object.entries(poll.voterPlayers||{}))if(playerId===own)values.push(poll.votes?.[deviceHash])}
  else values.push(poll.votes?.[selfHash]);
  return new Set(values.flatMap(pollSelectionList));
}
function renderRecruitingDialog(){
  const ownOptions=recruitingOwnOptionIds(),message=recruitingMessage(state.schedulePoll,ownOptions),slots=recruitingSlots(state.schedulePoll,ownOptions),textarea=$('recruitingMessageText'),summary=$('recruitingMessageSummary');
  const rosterIds=state.roster.map(player=>player.id),missingIds=nonVoterPlayerIds(state.schedulePoll,rosterIds),missingNames=missingIds.map(pname),missing=$('recruitingMissingVoters');
  if(textarea)textarea.value=message;
  if(summary)summary.textContent=slots.length?`已鎖定你有投票的 ${slots.length} 個 3–4 人時段，可編輯後複製傳送。`:'你投票的日期中，目前沒有恰好 3–4 人的時段。';
  if(missing)missing.innerHTML=missingNames.length?`<strong>尚未投票（${missingNames.length} 人）</strong><span>${esc(missingNames.join('、'))}</span>`:'<strong>所有球員都已投票</strong>';
  if($('copyRecruitingMessage'))$('copyRecruitingMessage').disabled=!message;
  return message;
}
function openRecruitingDialog(){
  if(!isHost)return alert('只有管理員可以查看揪人訊息。');
  if(!isPollClosed(state.schedulePoll))return alert('投票截止後才會鎖定 3–4 人球局並產生訊息。');
  recruitingDialogScrollY=window.scrollY||document.documentElement.scrollTop||0;
  renderRecruitingDialog();$('recruitingMessageModal').classList.remove('hidden');
  requestAnimationFrame(()=>window.scrollTo(0,recruitingDialogScrollY));
}
function closeRecruitingDialog(){$('recruitingMessageModal').classList.add('hidden');requestAnimationFrame(()=>window.scrollTo(0,recruitingDialogScrollY))}
async function copyRecruitingMessage(){
  const text=$('recruitingMessageText').value.trim();if(!text)return;
  try{await navigator.clipboard.writeText(text);$('recruitingMessageFeedback').textContent='訊息已複製，可以貼到聊天室傳送。'}
  catch{prompt('複製這篇揪人訊息：',text)}
}
function formatPollDeadline(value){const d=new Date(value);if(isNaN(d.getTime()))return String(value||'');return d.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'long',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}
function pollDeadlineInputValue(value){const d=new Date(value);if(isNaN(d.getTime()))return'';return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function schedulePollDeadlineTimer(poll=state.schedulePoll){clearTimeout(pollDeadlineTimer);pollDeadlineTimer=null;const ms=pollDeadlineMs(poll),remaining=ms-Date.now();if(!ms||remaining<=0)return;pollDeadlineTimer=setTimeout(()=>{if(isPollDeadlinePassed(state.schedulePoll)){if(state.schedulePoll.status!=='closed')state.schedulePoll.status='closed';archiveCurrentPoll();renderDashboard();renderPoll();if(isHost&&roomRef)saveSoon()}else schedulePollDeadlineTimer()},Math.min(remaining+250,2147483000))}
function pollSelectionList(value){return String(value||'').split('|').filter(Boolean)}
function rememberPollDraft(){const poll=state.schedulePoll||{},selected=all('.poll-choice:checked').map(x=>x.value),saved=pollSelectionList(poll.votes?.[selfHash]);pollDraft=selected.length===saved.length&&selected.every(id=>saved.includes(id))?null:createPollDraft(poll,roomId,selected)}
function pollSignature(){return `${state.schedulePoll?.createdAt||''}|${(state.schedulePoll?.options||[]).map(o=>o.id).sort().join(',')}|${state.schedulePoll?.deadlineAt||''}`}
function pollSeenKey(){return `bcmPollSeenV1:${roomId||'local'}`}
function isPollUnseen(){const sig=pollSignature(),poll=state.schedulePoll||{};return (!!poll.createdAt||!!(poll.options||[]).length)&&localStorage.getItem(pollSeenKey())!==sig}
function markPollSeen(){const sig=pollSignature();if(sig)localStorage.setItem(pollSeenKey(),sig);renderPollNotice()}
function renderPollNotice(){const poll=state.schedulePoll||{},unseen=isPollUnseen()&&!isPollClosed(poll),dot=$('pollTabDot');if(dot)dot.classList.toggle('hidden',!unseen)}
function ownedPlayerId(){return claimedChatPlayerId(state.roster,selfHash)}
const PUSH_ENABLED_PREFIX='bcmPushEnabledV1:',PUSH_PROMPT_PREFIX='bcmPushPromptV1:',PUSH_PROMPT_VERSION='20260723-chat-2';
let pushPromptShownRoom='';
function pushEnabledKey(id=roomId){return `${PUSH_ENABLED_PREFIX}${id||'none'}`}
function pushPromptKey(id=roomId){return `${PUSH_PROMPT_PREFIX}${id||'none'}`}
function preferredNotificationPlayerId(){return ownedPlayerId()}
function supportsPush(){return 'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window}
function isIosLike(){return /iPad|iPhone|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
function isStandaloneApp(){return window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true}
function base64UrlBytes(value){const padded=value.padEnd(Math.ceil(value.length/4)*4,'=').replace(/-/g,'+').replace(/_/g,'/'),raw=atob(padded),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes}
function apiFunctionPath(path){
  const value=String(path||'');
  const [name,query='']=value.split('?');
  const alias={
    'chat-mention':'chat-sync',
    'push-config':'settings',
    'push-subscription':'device-link',
    'push-test':'device-check'
  }[name]||name;
  return `${alias}${query?`?${query}`:''}`;
}
async function pushApi(path,options={}){const response=await fetch(`/club/${apiFunctionPath(path)}`,options);let data={};try{data=await response.json()}catch{}if(!response.ok){const error=new Error(data.error||'通知服務暫時無法使用');error.status=response.status;throw error}return data}
function pushNotificationEnabled(){return supportsPush()&&!!roomId&&localStorage.getItem(pushEnabledKey())==='1'&&Notification.permission==='granted'}
function updatePushNotificationButton(){const button=$('pushNotificationBtn'),testButton=$('pushTestBtn');if(!button)return;const supported=supportsPush(),enabled=pushNotificationEnabled();button.setAttribute('aria-pressed',enabled?'true':'false');button.disabled=!roomId||!supported;if(testButton)testButton.disabled=!enabled||!supported;if(!supported)button.textContent='🔕 此裝置不支援通知';else if(Notification.permission==='denied')button.textContent='🔕 通知已被封鎖';else button.textContent=enabled?'🔔 本球局通知已開啟':'🔔 啟用手機通知'}
function rememberPushPromptChoice(){if(roomId)localStorage.setItem(pushPromptKey(),PUSH_PROMPT_VERSION)}
function closePushPrompt({remember=true}={}){if(remember)rememberPushPromptChoice();$('pushPromptModal')?.classList.add('hidden')}
function maybeShowPushNotificationPrompt(){
  const supported=supportsPush(),enabled=pushNotificationEnabled(),alreadyAnswered=localStorage.getItem(pushPromptKey())===PUSH_PROMPT_VERSION,alreadyShown=pushPromptShownRoom===roomId;
  if(!shouldShowNotificationPrompt({roomId,supported,enabled,alreadyAnswered,alreadyShown}))return;
  pushPromptShownRoom=roomId;
  const iosInstallRequired=isIosLike()&&!isStandaloneApp(),blocked=Notification.permission==='denied';
  $('pushPromptText').textContent=blocked?'通知目前被系統封鎖；若要接收提醒，請先到手機設定允許 7B 羽球社通知。':iosInstallRequired?'iPhone／iPad 請先用 Safari 加入主畫面，再從主畫面開啟 App 設定通知。':'開啟後會收到投票截止提醒、球局公告及聊天室標記通知。';
  $('pushPromptModal').classList.remove('hidden');
}
async function enablePushFromPrompt(){
  closePushPrompt();
  if(!pushNotificationEnabled())await setPushNotificationEnabled();
}
function subscriptionServerKey(subscription){const key=subscription?.options?.applicationServerKey;if(!key)return'';let raw='';for(const byte of new Uint8Array(key))raw+=String.fromCharCode(byte);return btoa(raw).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
async function replaceStalePushSubscription(registration,subscription,publicKey){
  const serverKey=subscriptionServerKey(subscription);
  if(!subscription||!serverKey||serverKey===publicKey)return subscription;
  const staleEndpoint=subscription.endpoint;
  await subscription.unsubscribe().catch(()=>{});
  pushApi('push-subscription',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({enabled:false,roomId,endpoint:staleEndpoint})}).catch(()=>{});
  return registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64UrlBytes(publicKey)});
}
async function sendPushTest(subscription){return pushApi('push-test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({roomId,endpoint:subscription.endpoint})})}
async function testPushNotification(){
  const button=$('pushTestBtn');
  if(!roomId||!supportsPush())return alert('這個瀏覽器目前無法測試手機通知。');
  button.disabled=true;button.textContent='正在傳送測試通知…';
  try{
    if(Notification.permission!=='granted')throw new Error('請先啟用本球局通知。');
    const registration=await navigator.serviceWorker.ready,subscription=await registration.pushManager.getSubscription();
    if(!subscription){localStorage.removeItem(pushEnabledKey());throw new Error('這台裝置的通知訂閱已失效，請重新啟用手機通知。')}
    await sendPushTest(subscription);
    alert('測試通知已送出。若幾秒內沒有出現，請檢查 iPad「設定 → 通知 → 7B 羽球社」及專注模式。');
  }catch(error){if(error.status===404||error.status===410)localStorage.removeItem(pushEnabledKey());alert(error.message||'測試通知傳送失敗。')}finally{button.textContent='📳 傳送測試通知';updatePushNotificationButton()}
}
async function reconcilePushSubscription(){
  if(!roomId||!supportsPush()||localStorage.getItem(pushEnabledKey())!=='1')return updatePushNotificationButton();
  try{
    if(Notification.permission!=='granted'){localStorage.removeItem(pushEnabledKey());return updatePushNotificationButton()}
    const registration=await navigator.serviceWorker.ready;
    let subscription=await registration.pushManager.getSubscription();
    if(!subscription){localStorage.removeItem(pushEnabledKey());return updatePushNotificationButton()}
    if(subscriptionServerKey(subscription)){const config=await pushApi('push-config');subscription=await replaceStalePushSubscription(registration,subscription,config.publicKey)}
    const playerId=preferredNotificationPlayerId(),playerName=playerId?pname(playerId):'';
    await pushApi('push-subscription',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({enabled:true,roomId,clientHash:selfHash,playerId,playerName,subscription:subscription.toJSON()})});
  }catch(error){console.warn('Push subscription refresh failed',error)}
  updatePushNotificationButton();
}
async function setPushNotificationEnabled(){
  const button=$('pushNotificationBtn');
  if(!roomId)return alert('請先進入球局。');
  if(!supportsPush())return alert('這個瀏覽器不支援手機推播通知。');
  const enabled=localStorage.getItem(pushEnabledKey())==='1';
  button.disabled=true;
  button.textContent=enabled?'正在關閉通知…':'正在開啟通知…';
  try{
    if(enabled){
      const registration=await navigator.serviceWorker.ready,existing=await registration.pushManager.getSubscription();
      if(existing)await pushApi('push-subscription',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({enabled:false,roomId,endpoint:existing.endpoint})});
      localStorage.removeItem(pushEnabledKey());
      localStorage.removeItem(packingReminderKey());
      alert('已關閉這個球局的手機通知。');
      return;
    }
    if(isIosLike()&&!isStandaloneApp())throw new Error('iPhone／iPad 請先用 Safari「加入主畫面」，再從主畫面開啟 7B 羽球社後設定通知。');
    const permission=await Notification.requestPermission();
    if(permission!=='granted')throw new Error(permission==='denied'?'通知權限已被封鎖，請到手機的網站通知設定中允許。':'你尚未允許通知。');
    const [config,registration]=await Promise.all([pushApi('push-config'),navigator.serviceWorker.ready]);
    const existing=await replaceStalePushSubscription(registration,await registration.pushManager.getSubscription(),config.publicKey);
    const subscription=existing||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64UrlBytes(config.publicKey)});
    const playerId=preferredNotificationPlayerId(),playerName=playerId?pname(playerId):'';
    await pushApi('push-subscription',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({enabled:true,roomId,clientHash:selfHash,playerId,playerName,subscription:subscription.toJSON()})});
    localStorage.setItem(pushEnabledKey(),'1');
    rememberPushPromptChoice();
    try{await sendPushTest(subscription);alert('手機通知已開啟，測試通知也已送出。之後會收到投票、球局公告及聊天室標記通知。')}catch{alert('手機通知已開啟，但測試通知未成功送達；請稍後使用「傳送測試通知」再試一次。')}
  }catch(error){alert(error.message||'無法設定通知。')}finally{updatePushNotificationButton()}
}

const CHAT_CACHE_PREFIX='bcmChatMessagesV1:';
function chatSeenKey(id=roomId){return `bcmChatSeenV1:${id||'none'}`}
function chatCacheKey(id=roomId){return `${CHAT_CACHE_PREFIX}${id||'none'}`}
function readCachedChatMessages(id=roomId){
  try{
    const cached=JSON.parse(localStorage.getItem(chatCacheKey(id))||'[]');
    return Array.isArray(cached)?cached.filter(message=>message&&typeof message==='object'&&message.id&&(message.text||message.media)).slice(-100):[];
  }catch{return[]}
}
function cacheChatMessages(id=roomId){
  if(!id)return;
  try{localStorage.setItem(chatCacheKey(id),JSON.stringify(chatMessages.filter(message=>!message.pending&&!message.failed).slice(-100)))}catch{}
}
function chatMessageTimeMs(message){
  if(typeof message?.createdAt?.toMillis==='function')return message.createdAt.toMillis();
  const created=Date.parse(message?.createdAt||'');
  if(Number.isFinite(created))return created;
  const client=Number(message?.clientCreatedAt||0);
  return Number.isFinite(client)?client:0;
}
function selectedChatPlayerId(){
  return ownedPlayerId();
}
function chatPageVisible(){return !!$('page8')&&!$('page8').classList.contains('hidden')}
function scrollChatToLatest(){
  const scroll=()=>{const list=$('chatMessages');if(list&&chatPageVisible())list.scrollTop=list.scrollHeight};
  scroll();
  requestAnimationFrame(()=>requestAnimationFrame(scroll));
  setTimeout(scroll,160);
  const list=$('chatMessages');
  list?.querySelectorAll('img').forEach(image=>{if(!image.complete)image.addEventListener('load',scroll,{once:true})});
  list?.querySelectorAll('video').forEach(video=>video.addEventListener('loadedmetadata',scroll,{once:true}));
}
function markChatSeen(){
  if(!roomId)return;
  const newest=Math.max(Date.now(),...chatMessages.map(chatMessageTimeMs));
  localStorage.setItem(chatSeenKey(),String(newest));
  renderChatBadge();
}
function renderChatBadge(){
  const badge=$('chatTabBadge');if(!badge)return;
  const seen=Number(localStorage.getItem(chatSeenKey())||0);
  const unread=chatMessages.filter(message=>message.senderHash!==selfHash&&chatMessageTimeMs(message)>seen).length;
  badge.classList.toggle('hidden',!unread);
  badge.textContent=unread>99?'99+':String(unread||'');
  badge.setAttribute('aria-label',unread?`${unread} 則未讀聊天室訊息`:'沒有未讀聊天室訊息');
}
function setChatStatus(message='',kind=''){
  const status=$('chatStatus');if(!status)return;
  status.textContent=message;
  status.className=`chat-status ${kind}`.trim();
}
function chatMessageHtml(message){
  let html=esc(cleanChatText(message.text)).replace(/\n/g,'<br>');
  if(message.mentionAll)html=html.replace(/@All(?=$|[\s\p{P}\p{S}])/giu,'<span class="chat-mention chat-mention-all">@All</span>');
  for(const id of message.mentions||[]){
    const tag=esc(`@${pname(id)}`);
    html=html.split(tag).join(`<span class="chat-mention">${tag}</span>`);
  }
  return html;
}
function chatMediaUrl(media){
  if(!media?.id||!roomId)return'';
  return `/api/functions/chat-media?roomId=${encodeURIComponent(roomId)}&id=${encodeURIComponent(media.id)}`;
}
function chatMessageMediaHtml(message){
  const media=message?.media;
  if(!media)return'';
  const src=media.localUrl||chatMediaUrl(media);
  if(!src)return'';
  const label=chatMediaLabel(media)||(media.kind==='video'?'短影片':'圖片');
  if(media.kind==='video'){
    return `<video class="chat-media chat-video" src="${esc(src)}" controls playsinline preload="metadata" aria-label="${esc(label)}"></video>`;
  }
  return `<a class="chat-media-link" href="${esc(src)}" target="_blank" rel="noopener" aria-label="開啟${esc(label)}"><img class="chat-media chat-image" src="${esc(src)}" alt="${esc(media.fileName||label)}" loading="lazy"></a>`;
}
function mergeServerChatMessages(serverMessages=[]){
  const server=Array.isArray(serverMessages)?serverMessages:[],confirmedNonces=new Set(server.map(message=>message.clientNonce).filter(Boolean));
  const local=chatMessages.filter(message=>(message.pending||message.failed)&&(!message.clientNonce||!confirmedNonces.has(message.clientNonce)));
  return [...server,...local].sort((a,b)=>chatMessageTimeMs(a)-chatMessageTimeMs(b)||String(a.id||'').localeCompare(String(b.id||''))).slice(-100);
}
function chatFileSize(bytes){
  const size=Number(bytes)||0;
  return size>=1024*1024?`${(size/1024/1024).toFixed(1)} MB`:`${Math.max(1,Math.round(size/1024))} KB`;
}
function clearChatPendingMedia({revoke=true}={}){
  if(revoke&&chatPendingMedia?.previewUrl)URL.revokeObjectURL(chatPendingMedia.previewUrl);
  chatPendingMedia=null;
  renderChatMediaPreview();
}
function setChatAttachDisabled(disabled){
  const attach=$('chatAttach'),file=$('chatMediaFile');
  if(attach){
    attach.classList.toggle('is-disabled',disabled);
    attach.setAttribute('aria-disabled',disabled?'true':'false');
  }
  if(file)file.disabled=disabled;
}
function renderChatMediaPreview(){
  const preview=$('chatMediaPreview'),attach=$('chatAttach');if(!preview)return;
  if(attach)setChatAttachDisabled(!selectedChatPlayerId()||chatSendRunning);
  if(!chatPendingMedia){preview.classList.add('hidden');preview.innerHTML='';return}
  const media=chatPendingMedia,visual=media.kind==='video'
    ?`<video src="${esc(media.previewUrl)}" muted playsinline preload="metadata"></video>`
    :`<img src="${esc(media.previewUrl)}" alt="">`;
  preview.innerHTML=`${visual}<span><strong>${esc(media.fileName)}</strong><small>${esc(chatMediaLabel(media))} · ${chatFileSize(media.file.size)}</small></span><button id="removeChatMedia" type="button" aria-label="移除附件">✕</button>`;
  preview.classList.remove('hidden');
  const removeButton=$('removeChatMedia');if(removeButton)removeButton.onclick=()=>clearChatPendingMedia();
}
function canvasBlob(canvas,type,quality){
  return new Promise(resolve=>canvas.toBlob(resolve,type,quality));
}
async function compressChatImage(file){
  const url=URL.createObjectURL(file),image=new Image();
  try{
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('圖片讀取失敗'));image.src=url});
    const maxSide=1920,scale=Math.min(1,maxSide/Math.max(image.naturalWidth||image.width,image.naturalHeight||image.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round((image.naturalWidth||image.width)*scale));
    canvas.height=Math.max(1,Math.round((image.naturalHeight||image.height)*scale));
    const context=canvas.getContext('2d');if(!context)throw new Error('這台裝置無法處理圖片');
    context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
    context.drawImage(image,0,0,canvas.width,canvas.height);
    let result=null;
    for(const quality of [.86,.76,.66,.56]){
      result=await canvasBlob(canvas,'image/jpeg',quality);
      if(result&&result.size<=CHAT_MEDIA_MAX_BYTES)break;
    }
    if(!result)throw new Error('圖片壓縮失敗');
    return result;
  }finally{URL.revokeObjectURL(url)}
}
async function prepareChatMedia(file){
  if(!file)return null;
  const contentType=String(file.type||'').toLowerCase();
  if(!CHAT_MEDIA_TYPES.includes(contentType))throw new Error('只支援 JPG、PNG、WebP、GIF、MP4、WebM 或 MOV');
  let prepared=file;
  if(file.size>CHAT_MEDIA_MAX_BYTES&&contentType.startsWith('image/')&&contentType!=='image/gif')prepared=await compressChatImage(file);
  if(prepared.size>CHAT_MEDIA_MAX_BYTES)throw new Error('檔案不可超過 5 MB；短影片請先裁短或降低畫質');
  const preparedType=String(prepared.type||contentType).toLowerCase();
  if(!CHAT_MEDIA_TYPES.includes(preparedType))throw new Error('這個媒體格式目前無法上傳');
  return{file:prepared,fileName:file.name||'聊天室媒體',contentType:preparedType,kind:preparedType.startsWith('image/')?'image':'video',previewUrl:URL.createObjectURL(prepared)};
}
async function uploadChatMedia(media,senderId){
  const response=await fetch('/api/functions/chat-media',{
    method:'POST',
    headers:{
      'content-type':media.contentType,
      'x-chat-room':roomId,
      'x-chat-sender':senderId,
      'x-chat-token':selfToken,
      'x-chat-file-name':encodeURIComponent(media.fileName)
    },
    body:media.file
  });
  let data={};try{data=await response.json()}catch{}
  if(!response.ok)throw new Error(data.error||'媒體上傳失敗');
  return normalizeChatMedia(data.media);
}
async function chooseChatMedia(file){
  try{
    const prepared=await prepareChatMedia(file);
    clearChatPendingMedia();
    chatPendingMedia=prepared;
    renderChatMediaPreview();updateChatSendButton();
    setChatStatus(`${chatMediaLabel(prepared)}已加入，按傳送即可分享`,'success');
  }catch(error){
    clearChatPendingMedia();
    alert(error.message||'無法加入這個媒體檔案');
  }
}
function resizeChatComposer(){
  const composer=$('chatComposer');if(!composer)return;
  composer.style.height='auto';
  composer.style.height=`${Math.min(132,Math.max(54,composer.scrollHeight))}px`;
}
let chatViewportBaseline=Math.max(window.innerHeight,document.documentElement.clientHeight);
function syncChatKeyboardViewport(){
  const root=document.documentElement,composer=$('chatComposer'),visualViewport=window.visualViewport;
  if(!composer||!visualViewport||!chatPageVisible()){
    root.classList.remove('chat-keyboard-open');
    root.style.setProperty('--chat-keyboard-offset','0px');
    return;
  }
  const focused=document.activeElement===composer;
  if(!focused)chatViewportBaseline=Math.max(chatViewportBaseline,window.innerHeight,document.documentElement.clientHeight);
  const visualBottom=visualViewport.offsetTop+visualViewport.height;
  const obscured=Math.max(0,chatViewportBaseline-visualBottom);
  const keyboardOpen=focused&&(obscured>80||visualViewport.height<chatViewportBaseline-80);
  const layoutShrunk=window.innerHeight<chatViewportBaseline-80;
  const bottomOffset=keyboardOpen?(layoutShrunk?Math.max(0,window.innerHeight-visualBottom):obscured):0;
  root.classList.toggle('chat-keyboard-open',keyboardOpen);
  root.style.setProperty('--chat-keyboard-offset',`${Math.round(bottomOffset)}px`);
  root.style.setProperty('--chat-composer-height',`${Math.ceil(composer.getBoundingClientRect().height+20)}px`);
  if(keyboardOpen)requestAnimationFrame(()=>{
    const list=$('chatMessages');if(list)list.scrollTop=list.scrollHeight;
    composer.scrollIntoView({block:'nearest',inline:'nearest'});
  });
}
function syncChatMentionIdsFromComposer(){
  const senderId=selectedChatPlayerId(),composer=$('chatComposer');
  chatMentionIds=new Set(mentionIdsFromText(composer?.value||'',state.roster,{senderId}));
}
function closeChatAutocomplete(){
  const panel=$('chatAutocomplete');if(!panel)return;
  panel.classList.add('hidden');panel.innerHTML='';
}
function insertChatMention(id,range=null){
  const composer=$('chatComposer'),senderId=selectedChatPlayerId(),isAll=id===CHAT_MENTION_ALL_ID,target=isAll?null:player(id);
  if(!composer||!senderId||(!isAll&&!target)||id===senderId)return;
  syncChatMentionIdsFromComposer();
  if(!isAll&&!chatMentionIds.has(id)&&chatMentionIds.size>=8)return alert('一次最多標記 8 位球友；若要通知全部球友，請使用 @All。');
  const token=range||chatMentionSearch(composer.value,composer.selectionStart??composer.value.length);
  const start=token?.start??composer.selectionStart??composer.value.length,end=token?.end??composer.selectionEnd??start;
  const prefix=!token&&start&&!/\s$/.test(composer.value.slice(0,start))?' ':'';
  composer.setRangeText(`${prefix}@${isAll?'All':target.name} `,start,end,'end');
  composer.focus();syncChatMentionIdsFromComposer();closeChatAutocomplete();renderChatMentionList();updateChatSendButton();
}
function renderChatAutocomplete(){
  const panel=$('chatAutocomplete'),composer=$('chatComposer');if(!panel||!composer)return;
  if(!selectedChatPlayerId())return closeChatAutocomplete();
  const token=chatMentionSearch(composer.value,composer.selectionStart??composer.value.length);
  if(!token)return closeChatAutocomplete();
  const senderId=selectedChatPlayerId(),queryText=token.query.toLocaleLowerCase('zh-TW');
  const showAll='all'.includes(queryText)||'所有人'.includes(queryText);
  const candidates=state.roster
    .filter(p=>p.id!==senderId&&p.name.toLocaleLowerCase('zh-TW').includes(queryText))
    .sort((a,b)=>Number(b.name.toLocaleLowerCase('zh-TW').startsWith(queryText))-Number(a.name.toLocaleLowerCase('zh-TW').startsWith(queryText))||a.name.localeCompare(b.name,'zh-TW'))
    .slice(0,8);
  if(!showAll&&!candidates.length){panel.innerHTML='<span class="chat-autocomplete-empty">找不到符合的球員</span>';panel.classList.remove('hidden');return}
  const allOption=showAll?`<button type="button" class="chat-autocomplete-option chat-autocomplete-all" data-chat-autocomplete="${CHAT_MENTION_ALL_ID}" role="option"><span class="avatar tiny chat-all-avatar">@</span><span><strong>@All</strong><small>通知所有已開啟通知的球友</small></span></button>`:'';
  panel.innerHTML=allOption+candidates.map(p=>`<button type="button" class="chat-autocomplete-option" data-chat-autocomplete="${p.id}" role="option">${avatar(p.id,'tiny')}<span><strong>${esc(p.name)}</strong><small>點一下完成標記</small></span></button>`).join('');
  panel.classList.remove('hidden');
  all('[data-chat-autocomplete]').forEach(button=>button.onclick=()=>insertChatMention(button.dataset.chatAutocomplete,token));
}
function renderChatMentionList(){
  const list=$('chatMentionList');if(!list)return;
  const senderId=selectedChatPlayerId(),validIds=state.roster.map(p=>p.id),composer=$('chatComposer');
  if(!senderId){chatMentionIds.clear();list.innerHTML='<span class="sub">請先到「球員」認領自己的資料，才能標記與發言。</span>';return}
  chatMentionIds=new Set(normalizeChatMentionIds([...chatMentionIds],{validIds,senderId}));
  const mentionAll=hasChatAllMention(composer?.value||''),allChip=`<button type="button" class="chat-mention-chip chat-mention-all-chip ${mentionAll?'selected':''}" data-chat-mention="${CHAT_MENTION_ALL_ID}" aria-pressed="${mentionAll}"><span class="avatar tiny chat-all-avatar">@</span><span>所有人</span></button>`;
  list.innerHTML=allChip+state.roster.filter(p=>p.id!==senderId).map(p=>`<button type="button" class="chat-mention-chip ${chatMentionIds.has(p.id)?'selected':''}" data-chat-mention="${p.id}" aria-pressed="${chatMentionIds.has(p.id)}">${avatar(p.id,'tiny')}<span>${esc(p.name)}</span></button>`).join('');
  all('[data-chat-mention]').forEach(button=>button.onclick=()=>{
    const id=button.dataset.chatMention;
    if(id===CHAT_MENTION_ALL_ID&&hasChatAllMention(composer.value)){
      composer.value=removeChatAllMention(composer.value);
      syncChatMentionIdsFromComposer();renderChatMentionList();renderChatAutocomplete();updateChatSendButton();return;
    }
    if(chatMentionIds.has(id)){
      composer.value=removeChatMention(composer.value,pname(id));
      syncChatMentionIdsFromComposer();renderChatMentionList();renderChatAutocomplete();updateChatSendButton();
    }else insertChatMention(id);
  });
}
function updateChatSendButton(){
  const button=$('sendChat');if(!button)return;
  button.disabled=!selectedChatPlayerId()||chatSendRunning||(!cleanChatText($('chatComposer')?.value)&&!chatPendingMedia);
  renderChatMediaPreview();
}
function currentChatMessagesRenderKey(){
  const claimedId=selectedChatPlayerId();
  return JSON.stringify([claimedId,...chatMessages.map(message=>{
    const sender=player(message.senderId),senderAvatar=String(sender?.avatar||''),senderAvatarKey=senderAvatar?`${senderAvatar.length}:${senderAvatar.slice(-24)}`:'';
    return[
      message.id,message.clientNonce,message.text,message.createdAt,message.clientCreatedAt,
      message.senderId,message.senderName,message.senderHash,message.mentions,message.mentionAll,
      message.pending,message.failed,message.media?.id,message.media?.localUrl,message.media?.kind,
      message.media?.contentType,message.media?.fileName,message.media?.size,
      sender?.name,senderAvatarKey
    ];
  })]);
}
function renderChat(){
  const list=$('chatMessages'),identity=$('chatIdentity'),claimButton=$('chatClaimHelp'),composer=$('chatComposer'),mentionButton=$('chatMentionToggle');if(!list||!identity)return;
  const chosen=ownedPlayerId(),claimedPlayer=player(chosen),askClaim=shouldAskToClaimPlayer({hasHash:!!selfHash,claimed:!!claimedPlayer,fromCache:roomSnapshotFromCache,serverChecked:chatClaimCheckedOnServer});
  identity.innerHTML=claimedPlayer
    ?`${avatar(claimedPlayer.id,'tiny')}<span><small>本裝置認領身分</small><strong>${esc(claimedPlayer.name)}</strong></span><b>已確認</b>`
    :askClaim
      ?'<span class="avatar tiny">?</span><span><small>尚未認領球員</small><strong>認領後才能發言</strong></span>'
      :'<span class="avatar tiny">?</span><span><small>讀取認領身分</small><strong>請稍候</strong></span>';
  identity.classList.toggle('unclaimed',askClaim);
  claimButton?.classList.toggle('hidden',!askClaim);
  if(composer){
    composer.disabled=!claimedPlayer;
    composer.placeholder=claimedPlayer?'輸入訊息':askClaim?'請先認領球員':'請稍候';
  }
  setChatAttachDisabled(!claimedPlayer||chatSendRunning);
  if(mentionButton)mentionButton.disabled=!claimedPlayer;
  if(!claimedPlayer){
    chatMentionIds.clear();
    closeChatAutocomplete();
    $('chatMentionPanel')?.classList.add('hidden');
    mentionButton?.setAttribute('aria-expanded','false');
  }
  renderChatMentionList();

  const wasNearBottom=list.scrollHeight-list.scrollTop-list.clientHeight<90;
  const nextMessagesRenderKey=currentChatMessagesRenderKey(),messagesChanged=nextMessagesRenderKey!==chatMessagesRenderKey;
  if(messagesChanged)list.innerHTML=chatMessages.map(message=>{
    const mine=message.senderHash===selfHash,mentioned=message.mentionAll||message.mentions?.includes(selectedChatPlayerId());
    const sender=player(message.senderId),senderAvatar=sender?avatar(sender.id,'tiny'):`<span class="avatar tiny">${esc(initials(message.senderName))}</span>`;
    const ms=chatMessageTimeMs(message),date=ms?new Date(ms):null;
    const time=message.failed?'傳送失敗':message.pending?'傳送中…':date&&!isNaN(date)?date.toLocaleString('zh-TW',localDateKey(date)===localDateKey()?{hour:'2-digit',minute:'2-digit'}:{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'剛剛';
    const mediaHtml=chatMessageMediaHtml(message),textHtml=chatMessageHtml(message);
    return `<article class="chat-message ${mine?'mine':''} ${mentioned?'mentions-me':''} ${message.pending?'pending':''} ${message.failed?'failed':''}">
      <div class="chat-message-avatar">${senderAvatar}</div>
      <div class="chat-message-main"><div class="chat-message-meta"><strong>${esc(message.senderName||'球友')}</strong><time>${esc(time)}</time></div><div class="chat-bubble ${mediaHtml?'has-media':''}">${mediaHtml}${textHtml?`<div class="chat-message-text">${textHtml}</div>`:''}${message.failed?'<small class="chat-delivery-error">未送出，請重新選取內容再傳送</small>':''}</div></div>
    </article>`;
  }).join('')||'<div class="chat-empty"><strong>聊天室還沒有訊息</strong><span>傳送第一句話，或標記球友一起討論。</span></div>';
  chatMessagesRenderKey=nextMessagesRenderKey;
  $('chatConnection').textContent=!navigator.onLine?'離線中':chatCollectionRef?'即時同步':'尚未連線';
  $('chatConnection').classList.toggle('offline',!navigator.onLine);
  if(!chatSendRunning)setChatStatus(chosen?`將以「${pname(chosen)}」身分發言`:askClaim?'此裝置尚未認領球員，請先到球員頁認領':'確認認領身分後即可聊天',chosen||!askClaim?'':'warning');
  updateChatSendButton();renderChatBadge();
  if(chatPageVisible()){
    markChatSeen();
    if((messagesChanged&&wasNearBottom)||chatFirstRender)requestAnimationFrame(()=>{list.scrollTop=list.scrollHeight});
  }
  chatFirstRender=false;
}
function startChatSync(){
  chatUnsubscribe?.();chatUnsubscribe=null;chatFirstRender=true;chatMessagesRenderKey='';
  if(!roomId)return;
  chatCollectionRef=roomId;
  chatMessages=readCachedChatMessages(roomId);
  renderChat();
  let failed=false,lastLoadAt=0;
  const load=async()=>{
    if(chatRequestRunning||!roomId||chatCollectionRef!==roomId||!navigator.onLine)return;
    chatRequestRunning=true;lastLoadAt=Date.now();
    try{
      const result=await pushApi(`chat-mention?roomId=${encodeURIComponent(roomId)}`);
      chatMessages=mergeServerChatMessages(result.messages);
      cacheChatMessages(roomId);
      if(failed){failed=false;setChatStatus('')}
      renderChat();
    }catch(error){
      failed=true;
      $('chatConnection').textContent=navigator.onLine?'同步中斷':'離線中';
      $('chatConnection').classList.add('offline');
      setChatStatus(`聊天室暫時無法同步：${error.message}`,'error');
    }finally{chatRequestRunning=false}
  };
  void load();
  const timer=setInterval(()=>{
    if(document.hidden)return;
    const interval=chatPageVisible()?CHAT_POLL_VISIBLE_MS:CHAT_POLL_BACKGROUND_MS;
    if(Date.now()-lastLoadAt>=interval)void load();
  },1000);
  const refresh=()=>{if(chatPageVisible()&&!document.hidden)void load()};
  chatRefreshNow=refresh;
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('focus',refresh);
  chatUnsubscribe=()=>{
    if(chatRefreshNow===refresh)chatRefreshNow=null;
    clearInterval(timer);
    document.removeEventListener('visibilitychange',refresh);
    window.removeEventListener('focus',refresh);
  };
}
async function sendChatMessage(){
  const button=$('sendChat'),composer=$('chatComposer'),senderId=selectedChatPlayerId(),sender=player(senderId),text=cleanChatText(composer.value,CHAT_MESSAGE_MAX_LENGTH);
  if(!chatCollectionRef||!roomId)return alert('聊天室尚未連線，請稍後再試。');
  if(!sender)return alert('此裝置尚未認領球員。請先到「球員」點選自己的球員卡，再按「這是我／認領資料」。');
  if((!text&&!chatPendingMedia)||chatSendRunning)return;
  if(Date.now()-chatLastSentAt<700)return;
  const validIds=state.roster.map(p=>p.id),mentions=normalizeChatMentionIds(mentionIdsFromText(text,state.roster,{senderId}),{validIds,senderId}),mentionAll=hasChatAllMention(text);
  const queuedMedia=chatPendingMedia,clientCreatedAt=Date.now(),clientNonce=globalThis.crypto?.randomUUID?.()||randomToken();
  const optimisticMedia=queuedMedia?{kind:queuedMedia.kind,contentType:queuedMedia.contentType,fileName:queuedMedia.fileName,size:queuedMedia.file.size,localUrl:queuedMedia.previewUrl}:null;
  const optimisticMessage={id:`local-${clientNonce}`,clientNonce,text,media:optimisticMedia,senderId,senderName:sender.name,senderHash:selfHash,mentions,mentionAll,createdAt:'',clientCreatedAt,pending:true};
  chatLastSentAt=clientCreatedAt;chatSendRunning=true;button.disabled=true;setChatStatus(queuedMedia?'正在上傳並傳送…':'正在傳送…','pending');
  chatMessages=[...chatMessages,optimisticMessage].slice(-100);
  composer.value='';chatMentionIds.clear();closeChatAutocomplete();
  chatPendingMedia=null;renderChatMentionList();renderChatMediaPreview();resizeChatComposer();renderChat();
  try{
    const media=queuedMedia?await uploadChatMedia(queuedMedia,senderId):null;
    const result=await pushApi('chat-mention',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({roomId,text,media,senderId,senderToken:selfToken,mentions,mentionAll,clientCreatedAt,clientNonce})});
    chatMessages=chatMessages.map(message=>message.clientNonce===clientNonce?result.message:message);
    cacheChatMessages(roomId);
    renderChat();
    if(queuedMedia?.previewUrl)URL.revokeObjectURL(queuedMedia.previewUrl);
    if(mentionAll||mentions.length)setChatStatus(result.sent?`訊息已傳送，已通知 ${result.sent} 台裝置`:'訊息已傳送；目前沒有可接收通知的其他裝置','success');
    else setChatStatus('訊息已傳送','success');
  }catch(error){
    chatMessages=chatMessages.map(message=>message.clientNonce===clientNonce?{...message,pending:false,failed:true}:message);
    renderChat();
    setChatStatus(`訊息傳送失敗：${error.message}`,'error');
  }finally{chatSendRunning=false;updateChatSendButton();syncChatKeyboardViewport()}
}
function pollCounts(){const counts={};for(const o of state.schedulePoll.options||[])counts[o.id]=pollParticipantCount(o.id);return counts}
function pollParticipantCount(optionId,poll=state.schedulePoll){
  return pollSlotParticipantCount(poll,optionId);
}
function pollParticipantIds(optionId,poll=state.schedulePoll){const ids=[];for(const [deviceHash,value] of Object.entries(poll.votes||{})){if(!pollSelectionList(value).includes(optionId))continue;const playerId=poll.voterPlayers?.[deviceHash];if(playerId)ids.push(playerId)}return cleanEventParticipantIds([...ids,...cleanEventParticipantIds(poll.manualParticipants?.[optionId])])}
function addManualPollParticipant(optionId){if(!isHost||!isPollDeadlinePassed(state.schedulePoll))return alert('投票截止後才能新增球員。');if(pollParticipantCount(optionId)>=POLL_SLOT_CAPACITY)return alert('此時段已滿 6 人。');const select=document.querySelector(`[data-manual-player="${CSS.escape(optionId)}"]`),playerId=select?.value;if(!playerId)return alert('請選擇要加入的球員。');const rows=cleanManualPollParticipants(state.schedulePoll.manualParticipants);rows[optionId]=cleanEventParticipantIds([...(rows[optionId]||[]),playerId]);state.schedulePoll.manualParticipants=rows;archiveCurrentPoll();renderPoll();saveSoon();queueOpeningNoticeSync(true)}
function removeManualPollParticipant(optionId,playerId){const rows=cleanManualPollParticipants(state.schedulePoll.manualParticipants),next=(rows[optionId]||[]).filter(id=>id!==playerId);if(next.length)rows[optionId]=next;else delete rows[optionId];state.schedulePoll.manualParticipants=rows;archiveCurrentPoll();renderPoll();saveSoon()}
function pollOptionLabel(o){if(!o?.date)return '未設定日期';const d=new Date(`${o.date}T${o.time||'00:00'}`);const date=isNaN(d)?o.date:d.toLocaleDateString('zh-TW',{month:'long',day:'numeric',weekday:'short'}),time=o.time?` ${o.time}${o.endTime?`-${o.endTime}`:''}`:'';return `${date}${time}${o.note?` · ${o.note}`:''}`}
function pollDurationRule(date,time){
  const day=new Date(`${date}T00:00`).getDay(),weekend=day===0||day===6;
  if(weekend&&time==='11:00')return '滿五-六人開團/五人11:00-13:00、六人11:00-14:00';
  if(weekend)return '滿五-六人開團/五人01:00-03:00、六人01:00-04:00';
  if(time==='01:00')return '4 人 01:00–03:00｜5–6 人 01:00–04:00';
  if(time==='11:00')return '4 人 11:00–13:00｜5–6 人 11:00–14:00';
  return'';
}
function pollDateLabel(date){const d=new Date(`${date}T00:00`);return isNaN(d)?date:d.toLocaleDateString('zh-TW',{month:'long',day:'numeric',weekday:'short'})}
function updateConfirmFeePreview(){
  const optionId=$('confirmPollOption')?.value||'',rentalTotal=wholeAmount($('confirmRentalTotal')?.value),participantCount=wholeAmount($('confirmParticipants')?.value),perPersonFee=calculatePerPersonFee(rentalTotal,participantCount);
  if($('confirmPerPersonFee'))$('confirmPerPersonFee').value=perPersonFee?`${formatMoney(perPersonFee)} 元`:'';
  if($('confirmFeeHint'))$('confirmFeeHint').textContent=!optionId?'請先選擇確定日期。':!participantCount?'這個日期目前沒有人投票參加。':!rentalTotal?`參加 ${participantCount} 人；輸入場租後自動計算。`:`場租 ${formatMoney(rentalTotal)} 元 ÷ ${participantCount} 人＝每人 ${formatMoney(perPersonFee)} 元`;
  return{rentalTotal,participantCount,perPersonFee};
}
function updateConfirmParticipantDefault(){
  const optionId=$('confirmPollOption')?.value||'',input=$('confirmParticipants');
  if(!input)return;
  const poll=confirmationPoll(),key=`${poll.id||'current'}:${optionId}`;
  if(input.dataset.optionId!==key){const existingEvent=normalizeNextEvents(state).find(event=>event.optionId===optionId);input.value=optionId?(existingEvent?wholeAmount(existingEvent.participantCount):pollParticipantCount(optionId,poll))||'':'';input.dataset.optionId=key}
}
function updateConfirmEndTimeDefault(){
  const option=(confirmationPoll().options||[]).find(item=>item.id===$('confirmPollOption')?.value),endInput=$('confirmEndTime');
  if(endInput&&option?.time)endInput.value=suggestedEventEndTime(option.time,$('confirmParticipants')?.value);
}
function updateConfirmOptionDetails(){
  const option=(confirmationPoll().options||[]).find(item=>item.id===$('confirmPollOption')?.value),locationInput=$('confirmLocation');
  if(locationInput){
    if(option?.note&&(!locationInput.value.trim()||locationInput.dataset.autoVenue==='1')){locationInput.value=option.note;locationInput.dataset.autoVenue='1'}
    else if(!option?.note&&locationInput.dataset.autoVenue==='1'){locationInput.value=''}
  }
  updateConfirmParticipantDefault();updateConfirmEndTimeDefault();updateVenueMapPreviews();
  updateConfirmFeePreview();
}

function canSeeSystemInbox(){return isHost||pname(ownedPlayerId()).trim()===OPENING_NOTICE_PLAYER}
function inboxReadKey(){return `bcmSystemInboxRead:${roomId||'local'}`}
function readInboxIds(){try{const rows=JSON.parse(localStorage.getItem(inboxReadKey())||'[]');return Array.isArray(rows)?rows.map(id=>String(id||'')).filter(Boolean):[]}catch{return[]}}
function writeInboxIds(ids){localStorage.setItem(inboxReadKey(),JSON.stringify([...new Set((ids||[]).map(id=>String(id||'')).filter(Boolean))].slice(-80)))}
function renderSystemInboxAccess(){
  const visible=canSeeSystemInbox();
  $('systemInboxBtn')?.classList.toggle('hidden',!visible);
  if(!visible)$('systemInboxModal')?.classList.add('hidden');
  renderSystemInboxBadge();
}
function renderSystemInboxBadge(){
  const count=canSeeSystemInbox()?unreadInboxCount(state.systemInbox,readInboxIds()):0;
  for(const id of ['systemInboxBadge','inboxMoreBadge']){
    const badge=$(id);if(!badge)continue;
    badge.textContent=count>9?'9+':String(count);
    badge.classList.toggle('hidden',!count);
  }
}
function renderSystemInbox(){
  const box=$('systemInboxList');if(!box)return;
  const rows=visibleSystemInbox(state.systemInbox,state.deletedInboxIds),read=new Set(readInboxIds());
  box.innerHTML=rows.length?rows.map(item=>`<article class="system-inbox-item${read.has(item.id)?'':' unread'}"><strong>${esc(item.title)}</strong><p>${esc(item.body)}</p><div class="system-inbox-actions"><button class="btn" type="button" data-copy-inbox="${esc(item.id)}">複製</button><button class="btn danger-outline" type="button" data-delete-inbox="${esc(item.id)}">刪除</button></div></article>`).join(''):'<p class="system-inbox-empty">目前沒有通知</p>';
  box.querySelectorAll('[data-copy-inbox]').forEach(button=>{button.onclick=()=>copyOpeningBooking(button.closest('.system-inbox-item')?.querySelector('p')?.textContent||'')});
  box.querySelectorAll('[data-delete-inbox]').forEach(button=>{button.onclick=()=>deleteSystemInboxItem(button.dataset.deleteInbox||'')});
}
function markSystemInboxRead(){
  writeInboxIds([...readInboxIds(),...normalizeSystemInbox(state.systemInbox).map(item=>item.id)]);
  renderSystemInboxBadge();
}
function openSystemInbox(){
  if(!canSeeSystemInbox())return;
  renderSystemInbox();
  $('systemInboxModal').classList.remove('hidden');
  markSystemInboxRead();
  renderSystemInbox();
}
function closeSystemInbox(){$('systemInboxModal')?.classList.add('hidden')}
function applyDeletedInboxIds(ids){
  state.deletedInboxIds=mergeDeletedInboxIds(state.deletedInboxIds,ids);
  state.systemInbox=visibleSystemInbox(state.systemInbox,state.deletedInboxIds);
}
async function persistInboxDeletion(){
  if(!roomRef)return;
  await runTransaction(db,async tx=>{
    const snap=await tx.get(roomRef);
    if(!snap.exists())throw new Error('球局不存在');
    const remote=decodeState(snap.data());
    const deletedInboxIds=mergeDeletedInboxIds(remote.deletedInboxIds,state.deletedInboxIds);
    tx.update(roomRef,{
      deletedInboxIds,
      systemInbox:visibleSystemInbox(mergeSystemInbox(remote.systemInbox,state.systemInbox),deletedInboxIds),
      updatedAt:serverTimestamp()
    });
  });
}
function deleteSystemInboxItem(id){
  const inboxId=String(id||'').trim();
  if(!canSeeSystemInbox()||!inboxId)return;
  if(!confirm('確定刪除這封通知？'))return;
  applyDeletedInboxIds([inboxId]);
  renderSystemInbox();
  renderSystemInboxBadge();
  if(isHost)saveSoon();
  else void persistInboxDeletion().catch(error=>alert(formatError(error)));
}
function syncSystemInbox(){
  renderSystemInboxAccess();
  if(!isHost)return;
  const next=appendOpeningBookingInbox(state.systemInbox,state.schedulePoll,new Date().toISOString(),state.deletedInboxIds);
  if(inboxSignature(next)===inboxSignature(state.systemInbox))return;
  state.systemInbox=next;
  renderSystemInboxBadge();
  if(!$('systemInboxModal')?.classList.contains('hidden'))renderSystemInbox();
  if(!applying)saveSoon();
  queueOpeningNoticeSync(true);
}

async function copyOpeningBooking(text){
  const value=String(text||'').trim();
  if(!value)return;
  try{await navigator.clipboard.writeText(value);alert('已複製')}catch{prompt('請複製：',value)}
}
function renderPoll(){
  if(!$('pollOptions'))return;
  const poll=state.schedulePoll||{status:'open',deadlineAt:'',options:[],votes:{},voterPlayers:{}};
  const deadlineExpired=isPollDeadlinePassed(poll),closed=isPollClosed(poll),options=poll.options||[],counts=pollCounts(),draftMine=activePollDraftSelection(pollDraft,poll,{roomId,closed,extraIds:[POLL_UNAVAILABLE]}),mine=draftMine??pollSelectionList(poll.votes?.[selfHash]),completed=closed&&!options.length,submittedCount=Object.values(poll.votes||{}).filter(value=>pollSelectionList(value).length).length;
  if(draftMine===null)pollDraft=null;
  const unavailableCount=Object.values(poll.votes||{}).filter(v=>pollSelectionList(v).includes(POLL_UNAVAILABLE)).length;
  const own=ownedPlayerId(),voter=$('pollVoter'),current=poll.voterPlayers?.[selfHash]||own||voter.value||'';
  voter.innerHTML='<option value="">請選擇姓名</option>'+state.roster.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');
  voter.value=state.roster.some(p=>p.id===current)?current:'';voter.disabled=!!own||closed;
  $('pollStatus').textContent=completed?'已完成':deadlineExpired?'投票已截止':closed?'投票已關閉':options.length?'投票中':poll.createdAt?'建立中':'尚未建立';$('pollStatus').className='poll-status '+(closed?'closed':'');
  const activeEvent=primaryNextEvent();
  $('pollSetupPanel').style.display=closed?'none':'';$('pollVotingPanel').style.display=completed?'none':'';$('confirmEventPanel').style.display=!options.length?'none':'';$('pollCompletedPanel').classList.toggle('hidden',!completed);
  if(completed){const event=activeEvent,detail=event?.date?`${formatEventDate(event.date,event.time,event.endTime)} · ${event.location||'場地待公告'}${event.note?` · 場地備註：${event.note}`:''}${event.participantCount?` · 預計參與 ${formatMoney(event.participantCount)} 人`:''}${event.rentalTotal?` · 場租總額 ${formatMoney(event.rentalTotal)} 元`:''}${event.perPersonFee?` · 每人 ${formatMoney(event.perPersonFee)} 元`:''}`:'投票已結束。';$('pollCompletedText').innerHTML=`<strong>✅ ${event?.date?'球局已確認':'投票已結束'}</strong><p>${esc(detail)}</p>${event?.location?googleMapsLink(event.location,'開啟地圖'):''}`}
  $('pollSummary').classList.toggle('hidden',!isHost);
  $('pollSummary').innerHTML=options.length?`已收到 <strong>${submittedCount}</strong> 人投票${unavailableCount?` · 無法參加 ${unavailableCount} 人`:''}`:'新增候選日期後即可開始投票。';
  const deadlineInfo=$('pollDeadlineInfo'),deadlineText=poll.deadlineAt?formatPollDeadline(poll.deadlineAt):'';deadlineInfo.className=`poll-deadline-info${closed?' closed':''}`;deadlineInfo.innerHTML=poll.deadlineAt?`<strong>${deadlineExpired?'⏰ 投票已截止':closed?'⏸️ 投票已關閉':'⏰ 投票截止'}</strong><span>${deadlineExpired?'截止時間：':closed?'原訂截止：':'請於 '}${esc(deadlineText)}${!closed?' 前完成投票':''}</span>`:`<strong>${closed?'⏸️ 投票已關閉':'⏰ 尚未設定投票截止時間'}</strong>`;
  const deadlineInput=$('pollDeadline');if(deadlineInput&&document.activeElement!==deadlineInput)deadlineInput.value=pollDeadlineInputValue(poll.deadlineAt);if($('clearPollDeadline'))$('clearPollDeadline').disabled=!poll.deadlineAt;
  const groupedOptions=new Map();for(const option of options){const rows=groupedOptions.get(option.date)||[];rows.push(option);groupedOptions.set(option.date,rows)}
  const dateRows=[...groupedOptions.entries()].map(([date,slots])=>{const slotRows=slots.sort((a,b)=>(a.time||'').localeCompare(b.time||'')).map(o=>{const participantIds=pollParticipantIds(o.id),count=counts[o.id]||0,full=count>=POLL_SLOT_CAPACITY,selectedByMe=mine.includes(o.id),voters=participantIds.map(pname).filter(n=>n!=='未知球員'),manualIds=cleanEventParticipantIds(poll.manualParticipants?.[o.id]),available=state.roster.filter(p=>!participantIds.includes(p.id)),durationRule=pollDurationRule(o.date,o.time),voterDetail=isHost?`<div class="poll-voters">${voters.length?`已選：${esc(voters.join('、'))}`:'尚無人選擇'} ${!closed?`<button type="button" class="btn danger-outline host-only poll-delete" data-poll-delete="${o.id}" style="padding:5px 8px;margin-left:6px">刪除</button>`:''}</div>`:'',manualBadges=manualIds.map(id=>`<button type="button" class="poll-manual-player" data-remove-manual-option="${esc(o.id)}" data-remove-manual-player="${esc(id)}">${esc(pname(id))} ×</button>`).join(''),manualControls=deadlineExpired&&isHost?`<div class="poll-manual-controls"><select class="input" data-manual-player="${esc(o.id)}" ${full?'disabled':''}><option value="">${full?'此時段已滿 6 人':'選擇要補加入的球員'}</option>${available.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select><button type="button" class="btn primary" data-add-manual-player="${esc(o.id)}" ${available.length&&!full?'':'disabled'}>＋ 加入球員</button></div>${manualBadges?`<div class="poll-manual-added">管理員加入：${manualBadges}</div>`:''}`:'';return `<label class="poll-option poll-time-option ${closed?'closed':''}"><input class="viewer-enabled poll-choice poll-date-choice" type="checkbox" value="${o.id}" ${selectedByMe?'checked':''} ${closed||full&&!selectedByMe?'disabled':''}><div>${durationRule?`<div class="poll-duration-rule">👥 ${esc(durationRule)}</div>`:''}${o.note?`<div class="poll-slot-venue"><span>📍 ${esc(o.note)}</span>${googleMapsLink(o.note,'查看場地')}</div>`:''}${voterDetail}${manualControls}</div><span class="poll-count">${count}/${POLL_SLOT_CAPACITY} 人${full?' · 額滿':''}</span></label>`}).join('');return `<section class="poll-date-group"><div class="poll-date-group-head"><strong>${esc(pollDateLabel(date))}</strong></div><div class="poll-time-options">${slotRows}</div></section>`}).join('');
  const unavailableVoters=isHost?Object.entries(poll.votes||{}).filter(([,v])=>pollSelectionList(v).includes(POLL_UNAVAILABLE)).map(([hash])=>pname(poll.voterPlayers?.[hash]||'')).filter(n=>n!=='未知球員'):[];
  const unavailableRow=options.length&&(!closed||isHost)?`<label class="poll-option unavailable"><input class="viewer-enabled poll-choice poll-unavailable-choice" type="checkbox" value="${POLL_UNAVAILABLE}" ${mine.includes(POLL_UNAVAILABLE)?'checked':''} ${closed?'disabled':''}><div><strong>無法參加</strong>${isHost?`<div class="poll-voters">${unavailableVoters.length?`已選：${esc(unavailableVoters.join('、'))}`:'目前無人選擇'}</div>`:''}</div>${isHost?`<span class="poll-count">${unavailableCount} 人</span>`:''}</label>`:'';
  $('pollOptions').innerHTML=(dateRows+unavailableRow)||'<div class="poll-empty">尚無候選日期。</div>';
  syncSystemInbox();
  $('submitVote').disabled=closed||!options.length;
  all('.poll-date-choice').forEach(x=>x.onchange=()=>{if(x.checked){const no= document.querySelector('.poll-unavailable-choice');if(no)no.checked=false}rememberPollDraft()});
  const noChoice=document.querySelector('.poll-unavailable-choice');if(noChoice)noChoice.onchange=()=>{if(noChoice.checked)all('.poll-date-choice').forEach(x=>x.checked=false);rememberPollDraft()};
  all('.poll-option .map-link').forEach(link=>link.onclick=event=>event.stopPropagation());
  all('[data-poll-delete]').forEach(b=>b.onclick=e=>{e.preventDefault();deletePollOption(b.dataset.pollDelete)});
  all('[data-add-manual-player]').forEach(button=>button.onclick=event=>{event.preventDefault();event.stopPropagation();addManualPollParticipant(button.dataset.addManualPlayer)});
  all('[data-remove-manual-player]').forEach(button=>button.onclick=event=>{event.preventDefault();event.stopPropagation();removeManualPollParticipant(button.dataset.removeManualOption,button.dataset.removeManualPlayer)});
  const cp=$('confirmPollOption');
  if(cp){
    const selectedOptions=confirmationPoll().options||[],current=selectedOptions.some(option=>option.id===cp.value)?cp.value:'',selectedEvent=normalizeNextEvents(state).find(event=>event.optionId===current),hasCurrentEventOption=!!selectedEvent;
    cp.innerHTML='<option value="">請選擇已確定的日期</option>'+selectedOptions.map(o=>`<option value="${o.id}">${esc(pollOptionLabel({...o,time:''}))}</option>`).join('');
    cp.value=selectedOptions.some(o=>o.id===current)?current:'';
    if(hasCurrentEventOption){const transferDetails=cleanTransferDetails(selectedEvent);$('confirmLocation').value=selectedEvent.location||'';$('confirmLocation').dataset.autoVenue='0';$('confirmEventNote').value=selectedEvent.note||'';$('confirmRentalTotal').value=selectedEvent.rentalTotal||'';$('confirmTransferBankCode').value=transferDetails.transferBankCode;$('confirmTransferAccount').value=transferDetails.transferAccount;$('confirmEndTime').value=selectedEvent.endTime||''}else applyFavoriteTransferDetails('confirmTransferBankCode','confirmTransferAccount');
    updateConfirmParticipantDefault();
    $('clearNextEvent').disabled=!activeEvent?.date;
    $('editNextEventFromPoll').disabled=!activeEvent?.date;
    $('confirmNextEvent').textContent='確認建立球局';
    updateConfirmFeePreview();
  }
  updateVenueMapPreviews();schedulePollDeadlineTimer(poll);renderPollNotice();
}
async function addPollOption(){const date=$('pollDate').value,time=$('pollTime').value,endTime=$('pollEndTime').value,note=$('pollNote').value.trim(),button=$('addPollOption');if(isPollClosed(state.schedulePoll))return alert('請先建立新投票。');if(!date)return alert('請先選擇候選日期。');if(!time)return alert('請設定開始時間。');if(!endTime)return alert('請設定結束時間。');if(endTime<=time)return alert('結束時間必須晚於開始時間。');if(state.schedulePoll.options.some(o=>o.date===date&&o.time===time&&o.endTime===endTime))return alert('這個日期與時間已經存在。');state.schedulePoll.createdAt=state.schedulePoll.createdAt||new Date().toISOString();state.schedulePoll.options.push({id:randomToken(),date,time,endTime,note});state.schedulePoll.options.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));$('pollNote').value='';renderPoll();renderDashboard();button.disabled=true;try{await saveNow()}catch(error){alert(`候選日期已保留在這台裝置，但暫時無法同步：${formatError(error)}`);saveSoon()}finally{button.disabled=false}}
function deletePollOption(id){if(!confirm('刪除這個候選日期？相關票數也會移除。'))return;state.schedulePoll.options=state.schedulePoll.options.filter(o=>o.id!==id);for(const key of Object.keys(state.schedulePoll.votes||{}))state.schedulePoll.votes[key]=pollSelectionList(state.schedulePoll.votes[key]).filter(x=>x!==id).join('|');if(state.schedulePoll.manualParticipants)delete state.schedulePoll.manualParticipants[id];renderPoll();saveSoon()}
async function nextEventPushMessage(publishedAt){
  try{
    const result=await pushApi('event-announcement',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({roomId,hostToken,publishedAt})});
    if(result.failed)return `\n已送達 ${result.sent} 台裝置，另有 ${result.failed} 台暫時未送達。`;
    if(result.sent)return `\n已推送通知給 ${result.sent} 台裝置。`;
    if(result.skipped)return '\n這次球局公告先前已推送完成。';
    return '\n目前沒有已開啟通知的裝置。';
  }catch(error){
    return `\n球局公告已發布，但通知暫時未送出：${error.message||'請稍後再試。'}`;
  }
}
async function saveNextEventEdits(){
  const creating=nextEventEditorMode==='create';
  const previousEvents=normalizeNextEvents(state),previousPrimary=cleanNextEvent(state.nextEvent),previous=creating?null:(previousEvents.find(event=>event.id===nextEventEditorId)||previousPrimary);
  if(!isHost||(!creating&&!previous?.date))return alert('目前沒有可編輯的下一次打球公告。');
  const date=$('editNextEventDate').value,time=$('editNextEventTime').value,endTime=$('editNextEventEndTime').value,location=$('editNextEventLocation').value.trim(),note=$('editNextEventNote').value.trim(),transferBankCode=cleanTransferBankCode($('editNextEventTransferBankCode').value),transferAccount=cleanTransferAccount($('editNextEventTransferAccount').value);
  if(!date)return alert('請設定打球日期。');
  if(!time)return alert('請設定開始時間。');
  if(!endTime)return alert('請設定結束時間。');
  if(endTime<=time)return alert('結束時間必須晚於開始時間。');
  if(!location)return alert('請填寫場地。');
  const historyChoice=creating?selectedHistoricalPollChoice():null,participantIds=eventPlayerChoiceIds('editNextEventPlayerChoices');
  const {rentalTotal,participantCount,perPersonFee}=updateNextEventEditFeePreview();
  if(!rentalTotal)return alert('請填寫場租總額。');
  if(!participantCount)return alert('請填寫預計參與總人數。');
  if(participantCount<participantIds.length)return alert(`預計參與總人數不可少於已選球員 ${participantIds.length} 人。`);
  const summary=`${formatEventDate(date,time,endTime)}\n${location}${note?`\n場地備註：${note}`:''}\n預計 ${participantCount} 人｜每人 ${formatMoney(perPersonFee)} 元${transferAccount?`\n銀行代碼：${transferBankCode||'未填'}｜帳號：${transferAccount}`:''}`;
  if(!confirm(`${creating?'確定新增並發布球局？':'確定更新下一次打球公告？'}\n\n${summary}`))return;
  const button=$('saveNextEventEdits'),publishedAt=creating?new Date().toISOString():(previous?.publishedAt||new Date().toISOString());
  button.disabled=true;button.textContent='正在儲存…';
  const updatedEvent=cleanNextEvent({...previous,...(creating?{id:randomToken(),optionId:historyChoice?.option.id||''}:{}),date,time,endTime,location,note,participantIds,transferBankCode,transferAccount,rentalTotal,participantCount,perPersonFee,publishedAt});
  state.nextEvents=upsertNextEvent(previousEvents,updatedEvent);state.nextEvent=updatedEvent;saveFavoriteTransferDetails(transferBankCode,transferAccount);
  renderDashboard();renderPoll();
  try{
    await saveNow();
    closeNextEventEditor();
    const pushMessage=creating?await nextEventPushMessage(publishedAt):'';
    alert(creating?`球局已直接新增並發布，投票內容未變更。\n每人需繳 ${formatMoney(perPersonFee)} 元。${pushMessage}`:`下一次打球公告已更新，不會再次發送通知。\n預計參與 ${participantCount} 人，每人需繳 ${formatMoney(perPersonFee)} 元。`);
  }catch(error){
    state.nextEvents=previousEvents;state.nextEvent=previousPrimary;
    renderDashboard();renderPoll();
    alert(`公告更新失敗：${formatError(error)}`);
  }finally{
    button.disabled=false;button.textContent=creating?'新增並發布球局':'儲存公告';
  }
}
async function confirmNextEvent(){
  if(!isHost)return alert('只有管理員可以建立球局。');
  const sourcePoll=confirmationPoll(),optionId=$('confirmPollOption').value,option=(sourcePoll.options||[]).find(o=>o.id===optionId),endTime=$('confirmEndTime').value,location=$('confirmLocation').value.trim(),note=$('confirmEventNote').value.trim(),transferBankCode=cleanTransferBankCode($('confirmTransferBankCode').value),transferAccount=cleanTransferAccount($('confirmTransferAccount').value);
  if(!option)return alert('請先選擇已確定的日期與開始時間。');
  if(!endTime)return alert('請設定結束時間。');
  if(endTime<=option.time)return alert('結束時間必須晚於開始時間。');
  if(!location)return alert('請填寫已預約的場地。');
  const {rentalTotal,participantCount,perPersonFee}=updateConfirmFeePreview();
  if(!rentalTotal)return alert('請填寫場租總金額。');
  if(!participantCount)return alert('請填寫預計參與人數。');
  const summary=`${formatEventDate(option.date,option.time,endTime)}\n${location}${note?`\n場地備註：${note}`:''}\n場租 ${formatMoney(rentalTotal)} 元｜每人 ${formatMoney(perPersonFee)} 元${transferAccount?`\n銀行代碼：${transferBankCode||'未填'}｜帳號：${transferAccount}`:''}`;
  if(!confirm(`確定建立並發布球局？\n\n${summary}\n\n投票仍會持續到原訂截止時間。`))return;
  const button=$('confirmNextEvent'),publishedAt=new Date().toISOString();
  button.disabled=true;button.textContent='發布球局中…';
  let finalEvent=null,finalFee=perPersonFee;
  try{
    await runTransaction(db,async tx=>{
      const snapshot=await tx.get(roomRef);
      if(!snapshot.exists())throw new Error('球局不存在。');
      const remote=snapshot.data(),poll=remote.schedulePoll||{};
      if(!poll)throw new Error('找不到這一輪歷史投票，請重新整理。');
      if(pollWasFinalized(poll))throw new Error('這次投票已由另一台裝置發布完成。');
      const remoteOption=(Array.isArray(poll.options)?poll.options:[]).find(item=>item.id===optionId);
      if(!remoteOption)throw new Error('候選日期已變更，請重新確認。');
      finalFee=calculatePerPersonFee(rentalTotal,participantCount);
      const participantIds=pollParticipantIds(remoteOption.id,poll);
      finalEvent=cleanNextEvent({id:randomToken(),optionId:remoteOption.id,date:remoteOption.date,time:remoteOption.time||'',endTime,location,note,participantIds,transferBankCode,transferAccount,rentalTotal,participantCount,perPersonFee:finalFee,publishedAt});
      const nextEvents=upsertNextEvent(normalizeNextEvents(remote),finalEvent);
      tx.update(roomRef,{nextEvent:finalEvent,nextEvents,updatedAt:serverTimestamp()})
    });
    state.nextEvents=upsertNextEvent(normalizeNextEvents(state),finalEvent);state.nextEvent=finalEvent;saveFavoriteTransferDetails(transferBankCode,transferAccount);
    renderDashboard();renderPoll();setSync('已同步','online');
  }catch(error){
    button.disabled=false;button.textContent='確認建立球局';
    alert(error.message||formatError(error));
    return;
  }
  const pushMessage=await nextEventPushMessage(publishedAt);
  button.disabled=false;button.textContent='確認建立球局';
  alert(`球局已發布，投票會持續到原訂截止時間。\n每人需繳 ${formatMoney(finalFee)} 元。${pushMessage}`);
}
async function startNewPoll(){if(!confirm('建立新投票？目前的球局公告會保留在總覽。'))return;archiveCurrentPoll();state.schedulePoll={status:'open',createdAt:new Date().toISOString(),deadlineAt:'',options:[],votes:{},voterPlayers:{},manualParticipants:{}};['confirmPollOption','confirmEndTime','confirmLocation','confirmParticipants','confirmRentalTotal','confirmPerPersonFee','confirmTransferBankCode','confirmTransferAccount','confirmEventNote'].forEach(id=>{const input=$(id);if(input){input.value='';delete input.dataset.optionId}});applyFavoriteTransferDetails('confirmTransferBankCode','confirmTransferAccount');renderPoll();renderDashboard();try{await saveNow();alert('新投票已建立，上一輪結果已保留。')}catch(error){saveSoon();alert(`新投票已建立，但雲端同步尚未完成：${formatError(error)}`)}}
function clearNextEvent(input=''){const events=normalizeNextEvents(state),fallback=primaryNextEvent({nextEvents:events}),eventId=typeof input==='string'?input:fallback?.id,target=events.find(event=>event.id===eventId)||fallback;if(!target)return;if(!confirm(`確定刪除這筆球局公告？\n\n${formatEventDate(target.date,target.time,target.endTime)}`))return;state.nextEvents=events.filter(event=>event.id!==target.id);state.nextEvent=primaryNextEvent({nextEvents:state.nextEvents});closeNextEventEditor();renderDashboard();renderPoll();saveSoon()}
async function submitPollVote(){
  if(isPollClosed(state.schedulePoll))return alert('投票已截止。');
  const voterId=$('pollVoter').value;
  if(!voterId)return alert('請先選擇你的姓名。');
  const selected=all('.poll-choice:checked').map(x=>x.value);
  const btn=$('submitVote');
  btn.disabled=true;btn.textContent='儲存中…';setSync('同步中');
  try{
    await runTransaction(db,async tx=>{
      const snap=await tx.get(roomRef);
      if(!snap.exists())throw new Error('球局不存在。');
      const remote=snap.data();
      const poll=remote.schedulePoll&&typeof remote.schedulePoll==='object'?remote.schedulePoll:{status:'open',deadlineAt:'',options:[],votes:{},voterPlayers:{}};
      if(isPollClosed(poll))throw new Error('投票已截止。');
      const validIds=new Set([...(Array.isArray(poll.options)?poll.options:[]).map(o=>o.id),POLL_UNAVAILABLE]);
      const validSelected=selected.filter(id=>validIds.has(id));
      const votes={...(poll.votes&&typeof poll.votes==='object'?poll.votes:{})};
      const voterPlayers={...(poll.voterPlayers&&typeof poll.voterPlayers==='object'?poll.voterPlayers:{})};
      votes[selfHash]=validSelected.join('|');
      voterPlayers[selfHash]=voterId;
      const proposedPoll={...poll,votes,voterPlayers,manualParticipants:cleanManualPollParticipants(poll.manualParticipants)};
      const fullOption=(Array.isArray(poll.options)?poll.options:[]).find(option=>validSelected.includes(option.id)&&pollParticipantCount(option.id,proposedPoll)>POLL_SLOT_CAPACITY);
      if(fullOption)throw new Error(`${pollOptionLabel(fullOption)} 已滿 6 人，請選擇其他時段。`);
      tx.update(roomRef,{schedulePoll:{status:poll.status||'open',createdAt:poll.createdAt||'',deadlineAt:poll.deadlineAt||'',autoCycle:poll.autoCycle||'',options:Array.isArray(poll.options)?poll.options:[],votes,voterPlayers,manualParticipants:proposedPoll.manualParticipants},deletedInboxIds:normalizeDeletedInboxIds(remote.deletedInboxIds),systemInbox:appendOpeningBookingInbox(remote.systemInbox,proposedPoll,new Date().toISOString(),remote.deletedInboxIds),updatedAt:serverTimestamp()});
    });
    state.schedulePoll.votes[selfHash]=selected.join('|');
    state.schedulePoll.voterPlayers[selfHash]=voterId;
    state.systemInbox=appendOpeningBookingInbox(state.systemInbox,state.schedulePoll,new Date().toISOString(),state.deletedInboxIds);
    pollDraft=null;
    renderPoll();setSync('已同步','online');queueOpeningNoticeSync(true);
    alert(selected.includes(POLL_UNAVAILABLE)?'已記錄為無法參加。':selected.length?'投票已更新。':'已取消本裝置的投票。');
  }catch(e){
    setSync('同步失敗','error');setError(formatError(e));alert(formatError(e));
  }finally{
    btn.textContent='送出／更新投票';
    btn.disabled=isPollClosed(state.schedulePoll)||!(state.schedulePoll.options||[]).length;
  }
}
function savePollDeadline(){const input=$('pollDeadline'),value=input.value;if(!value)return alert('請先選擇投票截止日期與時間。');const deadline=new Date(value);if(isNaN(deadline.getTime()))return alert('投票截止時間格式不正確。');if(deadline.getTime()<=Date.now())return alert('投票截止時間必須晚於現在。');const wasExpired=isPollDeadlinePassed(state.schedulePoll);state.schedulePoll.deadlineAt=deadline.toISOString();if(wasExpired)state.schedulePoll.status='open';renderPoll();renderDashboard();saveSoon();alert(`投票截止時間已設定為 ${formatPollDeadline(state.schedulePoll.deadlineAt)}。`)}
function clearPollDeadline(){const poll=state.schedulePoll;if(!poll.deadlineAt)return;const wasExpired=isPollDeadlinePassed(poll);poll.deadlineAt='';if(wasExpired)poll.status='open';renderPoll();renderDashboard();saveSoon()}
function setError(msg=''){const b=$('cloudError');b.textContent=msg;b.classList.toggle('hidden',!msg);if(msg)noteClientError('ui',msg)}function setLandingError(msg=''){const b=$('landingError');b.textContent=msg;b.classList.toggle('hidden',!msg)}
function setSync(text,type=''){
  const mainBadge=$('syncBadge'),scoreBadge=$('scoreSyncBadge');
  mainBadge.textContent=text;mainBadge.className='pill '+type;
  if(scoreBadge){
    const scoreText=type==='online'?'即時連線':type==='pending'?'同步中':type==='offline'?'離線計分':type==='error'?'同步中斷':text;
    scoreBadge.textContent=scoreText;scoreBadge.className='score-sync-badge '+type;
  }
}
function updateSyncBadge(){
  if(!roomRef)return;
  const offline=!navigator.onLine||roomSnapshotFromCache||(liveScoreReady&&liveScoreSnapshotFromCache);
  const livePending=liveScoreWriteScheduled||pendingLiveScoreWrites>0||liveScoreHasPendingWrites||(liveScoreConnecting&&!liveScoreReady);
  const roomPending=roomWriteScheduled||pendingRoomWrites>0||snapshotHasPendingWrites;
  if(navigator.onLine&&firestoreLinkRecovering){setSync('重新連線中','pending');const recoveringBadge=$('scoreSyncBadge');if(recoveringBadge){recoveringBadge.textContent='重新連線';recoveringBadge.className='score-sync-badge pending'}return}
  if(offline)return setSync(isHost?'離線計分中':'離線瀏覽中','offline');
  if(roomPending||livePending)setSync('正在補同步','pending');
  else setSync('已同步','online');
  const scoreBadge=$('scoreSyncBadge');
  if(!scoreBadge)return;
  if(livePending){scoreBadge.textContent='同步中';scoreBadge.className='score-sync-badge pending';return}
  if(localLinkOpen){scoreBadge.textContent='直連';scoreBadge.className='score-sync-badge online';return}
  scoreBadge.textContent='即時連線';scoreBadge.className='score-sync-badge online';
}
function noteFirestoreServerActivity(fromCache){
  if(fromCache)return;
  firestoreLinkServerActivityAt=Date.now();
  if(!firestoreLinkRecovering)return;
  firestoreLinkRecovering=false;
  updateSyncBadge();
}
async function recoverFirestoreLink(){
  if(firestoreLinkRecoverInFlight)return;
  firestoreLinkRecoverInFlight=true;
  firestoreLinkRecovering=true;
  firestoreLinkCooldownUntil=Date.now()+FIRESTORE_LINK_COOLDOWN_MS;
  updateSyncBadge();
  try{await disableNetwork(db)}catch(error){console.warn('Firestore 中斷連線失敗',error)}
  try{await enableNetwork(db)}catch(error){console.warn('Firestore 重新連線失敗',error)}
  finally{firestoreLinkRecoverInFlight=false}
}
async function probeFirestoreLink(){
  const ref=liveScoreRef||roomRef;
  if(!ref)return;
  const generation=++firestoreLinkProbeGeneration;
  const startedAt=Date.now();
  firestoreLinkProbeInFlight=true;
  firestoreLinkLastProbeAt=startedAt;
  let timer;
  try{
    const result=await Promise.race([
      getDocFromServer(ref).then(()=>({timedOut:false})).catch(error=>({timedOut:false,errorCode:String(error?.code||'')})),
      new Promise(resolve=>{timer=setTimeout(()=>resolve({timedOut:true}),FIRESTORE_LINK_TIMEOUT_MS)})
    ]);
    if(generation!==firestoreLinkProbeGeneration)return;
    if(firestoreLinkProbeVerdict(result)==='stuck'){if(firestoreLinkServerActivityAt<startedAt)await recoverFirestoreLink()}
    else if(firestoreLinkRecovering){firestoreLinkRecovering=false;updateSyncBadge()}
  }finally{
    clearTimeout(timer);
    if(generation===firestoreLinkProbeGeneration)firestoreLinkProbeInFlight=false;
  }
}
function runFirestoreLinkWatch(){
  const now=Date.now(),pendingWrites=pendingLiveScoreWrites>0||pendingRoomWrites>0||liveScoreHasPendingWrites||snapshotHasPendingWrites;
  firestoreLinkPendingWritesSince=pendingWrites?firestoreLinkPendingWritesSince||now:0;
  if(!shouldProbeFirestoreLink({
    online:navigator.onLine,
    hidden:document.hidden,
    roomReady:!!roomRef&&!liveScoreConnecting&&!roomConnectInProgress,
    probeInFlight:firestoreLinkProbeInFlight,
    now,
    lastProbeAt:firestoreLinkLastProbeAt,
    cooldownUntil:firestoreLinkCooldownUntil,
    lastServerActivityAt:firestoreLinkServerActivityAt,
    pendingWritesSince:firestoreLinkPendingWritesSince,
    matchLive:!!state.match?.active&&state.match?.winner==null
  }))return;
  void probeFirestoreLink();
}
setInterval(runFirestoreLinkWatch,1000);
const mainThreadLag=createMainThreadLagMonitor();
if(!requestedAndroidRemote)setInterval(()=>mainThreadLag.tick(Date.now()),MAIN_THREAD_TICK_MS);
window.addEventListener('offline',()=>{updateSyncBadge();renderChat()});
window.addEventListener('pagehide',()=>{if(roomMatchFallbackTimer)flushRoomMatchFallback()});
window.addEventListener('online',()=>{firestoreLinkLastProbeAt=0;firestoreLinkCooldownUntil=0;setError('');if(roomRef)void recoverFirestoreLink();else updateSyncBadge();renderChat()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;firestoreLinkLastProbeAt=0;firestoreLinkCooldownUntil=0;if(roomRef&&navigator.onLine)void recoverFirestoreLink();else runFirestoreLinkWatch()});
window.addEventListener('pageshow',()=>{firestoreLinkLastProbeAt=0;firestoreLinkCooldownUntil=0;if(roomRef&&navigator.onLine)void recoverFirestoreLink();else runFirestoreLinkWatch()});
function formatError(e){const code=e?.code||'unknown';if(!navigator.onLine&&(code==='unavailable'||code==='not-found'))return '目前沒有網路，而且這台裝置尚未快取此球局。請先連線進入一次，之後即可離線使用。';if(code==='permission-denied')return 'Firestore 權限被拒絕（permission-denied）。請到 Firebase → Firestore → 規則，發布專案內 firestore.rules 的內容。';if(code==='invalid-argument'&&String(e?.message||'').includes('Nested arrays'))return '資料格式錯誤：Firestore 不支援巢狀陣列。請部署 BCM 2.2.18 Two-Digit Score Fix 最新版。';return `Firebase 連線失敗：${code}\n${e?.message||e}`}
function hostKey(id){return `bcmHost_${id}`}
function adminLogoutKey(id){return `bcmAdminLoggedOut_${id}`}
function currentUrl(id=roomId){const u=new URL(location.href);u.search='';u.hash='';if(requestedAndroidRemote)u.searchParams.set('androidRemote','1');u.searchParams.set('room',id);return u.toString()}
function hostUrl(id=roomId,token=hostToken){const u=new URL(currentUrl(id));u.hash=`host=${encodeURIComponent(token)}`;return u.toString()}
function parseHostHash(){const m=location.hash.match(/(?:^#|&)host=([^&]+)/);return m?decodeURIComponent(m[1]):''}
function adoptClaimedPlayerAdmin(data,id=roomId){
  if(isHost||localStorage.getItem(adminLogoutKey(id))==='1'||!claimedAdminPlayerId(data,selfHash)||!data?.hostToken)return false;
  hostToken=String(data.hostToken);
  isHost=true;
  localStorage.setItem(hostKey(id),hostToken);
  return true;
}


const ROOM_LIBRARY_KEY='bcmRoomLibraryV1',LAST_ROOM_KEY='bcmLastRoomV1',ROOM_AUTO_KEY='bcmAutoReturnRoomV1',ROOM_STAY_LOGGED_OUT_KEY='bcmStayLoggedOutV1',ROOM_SKIP_AUTO_ONCE='bcmSkipAutoReturnOnceV1';
if(localStorage.getItem(ROOM_STAY_LOGGED_OUT_KEY)!=='1')localStorage.setItem(ROOM_AUTO_KEY,'1');
function lastRoomId(){const local=String(localStorage.getItem(LAST_ROOM_KEY)||'').toUpperCase();if(/^[A-Z0-9]{6}$/.test(local))return local;const cookie=decodeURIComponent((document.cookie.match(/(?:^|; )bcmLastRoomV1=([^;]*)/)||[])[1]||'').toUpperCase();return/^[A-Z0-9]{6}$/.test(cookie)?cookie:''}
function rememberLastRoomId(id){localStorage.setItem(LAST_ROOM_KEY,id);document.cookie=`${LAST_ROOM_KEY}=${encodeURIComponent(id)}; Max-Age=34560000; Path=/; SameSite=Lax; Secure`}
function clearLastRoomId(){localStorage.removeItem(LAST_ROOM_KEY);document.cookie=`${LAST_ROOM_KEY}=; Max-Age=0; Path=/; SameSite=Lax; Secure`}
// 新建立的裝置同步使用 6 位數字；舊版 10 位英數同步碼仍可輸入並繼續使用。
const randomSyncCode=()=>String(100000+(crypto.getRandomValues(new Uint32Array(1))[0]%900000));
function cleanRoomRows(rows){return(Array.isArray(rows)?rows:[]).filter(r=>r&&/^[A-Z0-9]{6}$/.test(r.id||'')).slice(0,20).map(r=>{const modifiedAt=Number(r.modifiedAt)||Number(r.lastUsed)||Date.now(),favorite=!!r.favorite,favoriteModifiedAt=Number(r.favoriteModifiedAt)||(favorite?modifiedAt:0);return{id:r.id,name:String(r.name||'').slice(0,30),favorite,favoriteModifiedAt,lastUsed:Number(r.lastUsed)||0,lastRole:r.lastRole==='host'?'host':'viewer',hostToken:String(r.hostToken||'').slice(0,128),modifiedAt}})}
function mergeRoomLibraries(localRows,cloudRows){const merged=new Map();for(const room of [...cleanRoomRows(cloudRows),...cleanRoomRows(localRows)]){const old=merged.get(room.id);if(!old){merged.set(room.id,room);continue}const latest=room.modifiedAt>=old.modifiedAt?room:old,older=latest===room?old:room,hostToken=latest.hostToken||older.hostToken||'',favoriteSource=room.favoriteModifiedAt>=old.favoriteModifiedAt?room:old;merged.set(room.id,{...latest,favorite:favoriteSource.favorite,favoriteModifiedAt:favoriteSource.favoriteModifiedAt,hostToken,lastRole:hostToken?'host':latest.lastRole,lastUsed:Math.max(latest.lastUsed,older.lastUsed)})}return cleanRoomRows([...merged.values()].sort((a,b)=>Number(b.favorite)-Number(a.favorite)||b.lastUsed-a.lastUsed))}
function roomLibrary(){try{return cleanRoomRows(JSON.parse(localStorage.getItem(ROOM_LIBRARY_KEY)||'[]'))}catch{return[]}}
function deviceSyncCode(){return String(localStorage.getItem(DEVICE_SYNC_CODE_KEY)||'').toUpperCase()}
function deviceProfileRef(code=deviceSyncCode()){return code?doc(db,'badmintonRooms',`DEVICE-PROFILE-${code}`):null}
function updateDeviceSyncControls(){const code=deviceSyncCode(),name=localStorage.getItem(DEVICE_SYNC_NAME_KEY)||'';for(const id of['deviceSyncBtn','landingDeviceSyncBtn']){const button=$(id);if(!button)continue;button.classList.toggle('synced',!!code);button.textContent=code?`👤 ${name||'已同步'}`:id==='landingDeviceSyncBtn'?'👤 同步我的其他裝置':'👤 裝置同步'}if($('copyDeviceSyncBtn'))$('copyDeviceSyncBtn').classList.toggle('hidden',!code)}
function queueDeviceProfileSave(){if(deviceProfileApplying||!deviceSyncCode()||!navigator.onLine)return;clearTimeout(deviceProfileSaveTimer);deviceProfileSaveTimer=setTimeout(()=>syncDeviceProfileNow().catch(error=>console.warn('Device profile sync failed',error)),260)}
function saveRoomLibrary(rows,{cloud=true}={}){const clean=cleanRoomRows(rows);localStorage.setItem(ROOM_LIBRARY_KEY,JSON.stringify(clean));if(cloud)queueDeviceProfileSave();return clean}
async function syncDeviceProfileNow(){const code=deviceSyncCode(),identityToken=localStorage.getItem(DEVICE_SYNC_TOKEN_KEY)||'',ref=deviceProfileRef(code);if(!ref||!identityToken)return;clearTimeout(deviceProfileSaveTimer);deviceProfileSaveTimer=null;let merged=roomLibrary(),mergedVenues=favoriteVenues(),mergedTransfer=favoriteTransferDetails(),mergedPacking=loadEventPackingMemo();await runTransaction(db,async tx=>{const snapshot=await tx.get(ref),profile=snapshot.exists()?snapshot.data():{};if(profile.identityToken&&profile.identityToken!==identityToken)throw new Error('裝置同步身分不一致。');merged=mergeRoomLibraries(merged,profile.rooms);mergedVenues=mergeFavoriteVenues(mergedVenues,profile.favoriteVenues);mergedTransfer=mergedTransfer.transferAccount?mergedTransfer:cleanTransferDetails(profile.favoriteTransferDetails);if(!mergedPacking.updatedAt&&JSON.stringify(mergedPacking.items)!==JSON.stringify(EVENT_PACKING_MEMO_ITEMS))mergedPacking={...mergedPacking,updatedAt:Date.now()};mergedPacking=mergePackingMemos(mergedPacking,profile.packingMemo);const displayName=localStorage.getItem(DEVICE_SYNC_NAME_KEY)||profile.displayName||'',playerName=localStorage.getItem(DEVICE_SYNC_PLAYER_KEY)||profile.playerName||displayName;tx.set(ref,{displayName,playerName,identityToken,rooms:merged,favoriteVenues:mergedVenues,favoriteTransferDetails:mergedTransfer,packingMemo:mergedPacking,updatedAt:serverTimestamp()},{merge:true})});applyCloudRoomLibrary(merged);applyCloudFavoriteVenues(mergedVenues);applyCloudFavoriteTransferDetails(mergedTransfer);applyCloudPackingMemo(mergedPacking)}
function applyCloudRoomLibrary(rows){deviceProfileApplying=true;const cloud=cleanRoomRows(rows),clean=mergeRoomLibraries(roomLibrary(),cloud);saveRoomLibrary(clean,{cloud:false});for(const room of clean)if(room.hostToken)localStorage.setItem(hostKey(room.id),room.hostToken);const latest=[...clean].sort((a,b)=>b.lastUsed-a.lastUsed)[0];if(latest)rememberLastRoomId(latest.id);renderRoomLibrary();updateCurrentRoomControls();deviceProfileApplying=false;if(JSON.stringify(clean)!==JSON.stringify(cloud))queueDeviceProfileSave()}
function applyCloudFavoriteVenues(rows){const cloud=cleanFavoriteVenues(rows),merged=mergeFavoriteVenues(favoriteVenues(),cloud);localStorage.setItem(FAVORITE_VENUES_KEY,JSON.stringify(merged));renderFavoriteVenues();if(JSON.stringify(merged)!==JSON.stringify(cloud))queueDeviceProfileSave()}
function applyCloudFavoriteTransferDetails(details){const cloud=cleanTransferDetails(details),local=favoriteTransferDetails(),merged=local.transferAccount?local:cloud;saveFavoriteTransferDetails(merged.transferBankCode,merged.transferAccount,{cloud:false});applyFavoriteTransferDetails('confirmTransferBankCode','confirmTransferAccount');if(JSON.stringify(merged)!==JSON.stringify(cloud))queueDeviceProfileSave()}
function applyCloudPackingMemo(value){const local=loadEventPackingMemo(),cloud=normalizeEventPackingMemo(value),merged=mergePackingMemos(local,cloud);saveEventPackingMemo(merged,{cloud:false});if(!$('eventPackingMemoModal').classList.contains('hidden'))renderEventPackingMemo();if(merged.updatedAt>local.updatedAt)void syncPackingReminderItems(merged);if(JSON.stringify(merged)!==JSON.stringify(cloud))queueDeviceProfileSave()}
async function initializeDeviceProfileSync(){updateDeviceSyncControls();const code=deviceSyncCode(),token=localStorage.getItem(DEVICE_SYNC_TOKEN_KEY)||'',ref=deviceProfileRef(code);if(!ref||!token)return;deviceProfileUnsubscribe?.();deviceProfileUnsubscribe=onSnapshot(ref,snapshot=>{if(!snapshot.exists())return;const profile=snapshot.data();if(profile.identityToken!==token)return;if(profile.displayName)localStorage.setItem(DEVICE_SYNC_NAME_KEY,profile.displayName);if(profile.playerName)localStorage.setItem(DEVICE_SYNC_PLAYER_KEY,profile.playerName);applyCloudRoomLibrary(profile.rooms);applyCloudFavoriteVenues(profile.favoriteVenues);applyCloudFavoriteTransferDetails(profile.favoriteTransferDetails);applyCloudPackingMemo(profile.packingMemo);updateDeviceSyncControls();ensureSyncedPlayerIdentity().catch(error=>console.warn('Player identity sync failed',error))},error=>console.warn('Device profile listener failed',error))}
async function setupDeviceSync(){
  const current=deviceSyncCode();
  let input=prompt(current?'目前的裝置同步碼如下。若要改連其他使用者，請輸入新的同步碼：':'若其他裝置已建立同步，請輸入同步碼；這是第一台請直接留白建立：',current);
  if(input===null)return;
  input=input.trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(current&&input===current)return copyDeviceSyncCode();
  if(input){
    if(!/^\d{4,6}$/.test(input)&&!/^[A-Z0-9]{10}$/.test(input))return alert('同步碼請輸入 4～6 位數字；舊版 10 位英數同步碼也可使用。');
    const snapshot=await getDoc(deviceProfileRef(input)).catch(()=>null);
    if(!snapshot?.exists())return alert('找不到這組裝置同步碼。');
    const profile=snapshot.data();
    if(!profile.identityToken)return alert('同步資料不完整，請在第一台裝置重新建立。');
    localStorage.setItem(DEVICE_SYNC_CODE_KEY,input);localStorage.setItem(DEVICE_SYNC_TOKEN_KEY,profile.identityToken);localStorage.setItem(DEVICE_SYNC_NAME_KEY,profile.displayName||'');localStorage.setItem(DEVICE_SYNC_PLAYER_KEY,profile.playerName||profile.displayName||'');
    applyCloudRoomLibrary(profile.rooms);applyCloudFavoriteVenues(profile.favoriteVenues);applyCloudFavoriteTransferDetails(profile.favoriteTransferDetails);applyCloudPackingMemo(profile.packingMemo);
    await syncDeviceProfileNow();
    alert(`已連結「${profile.displayName||'裝置同步'}」。重新開啟後會套用相同身分與球局清單。`);
    return location.reload();
  }
  const owned=ownedPlayerId(),defaultName=localStorage.getItem(DEVICE_SYNC_NAME_KEY)||(owned?pname(owned):''),name=(prompt('請輸入三台裝置共同使用的球員姓名：',defaultName)||'').trim();
  if(!name)return;
  const requestedCode=prompt('請自訂 4～6 位數字同步碼；留白由系統自動產生：','');
  if(requestedCode===null)return;
  const customCode=requestedCode.trim();
  if(customCode&&!/^\d{4,6}$/.test(customCode))return alert('自訂同步碼請輸入 4～6 位數字。');
  const code=customCode||randomSyncCode(),identityToken=randomToken(),ref=deviceProfileRef(code);
  if((await getDoc(ref)).exists())return alert('這組同步碼已被使用，請換一組數字。');
  await setDoc(ref,{displayName:name,playerName:name,identityToken,rooms:roomLibrary(),favoriteVenues:favoriteVenues(),favoriteTransferDetails:favoriteTransferDetails(),packingMemo:loadEventPackingMemo(),createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  localStorage.setItem(DEVICE_SYNC_CODE_KEY,code);localStorage.setItem(DEVICE_SYNC_TOKEN_KEY,identityToken);localStorage.setItem(DEVICE_SYNC_NAME_KEY,name);localStorage.setItem(DEVICE_SYNC_PLAYER_KEY,name);
  try{await navigator.clipboard.writeText(code)}catch{}
  alert(`已建立「${name}」裝置同步。\n\n同步碼：${code}\n\n同步碼已複製；請在另外兩台裝置的「更多 → 裝置同步」輸入一次。`);
  location.reload();
}
async function copyDeviceSyncCode(){const code=deviceSyncCode();if(!code)return setupDeviceSync();try{await navigator.clipboard.writeText(code);alert(`裝置同步碼已複製：${code}`)}catch{prompt('複製這組裝置同步碼：',code)}}
async function ensureSyncedPlayerIdentity(){
  if(!canAutoSyncPlayerIdentity({syncing:identitySyncing,roomReady:!!roomRef,hasIdentity:!!selfHash,fromCache:roomSnapshotFromCache,hasPendingWrites:snapshotHasPendingWrites}))return;
  const name=(localStorage.getItem(DEVICE_SYNC_PLAYER_KEY)||localStorage.getItem(DEVICE_SYNC_NAME_KEY)||'').trim();
  if(!name)return;
  const p=state.roster.find(item=>item.name.trim()===name);
  if(!p)return;
  if(playerOwnerHashes(p).includes(selfHash)){renderAttendance();renderChat();return}
  identitySyncing=true;
  try{
    const updated=addPlayerOwnerHash(p,selfHash);
    await saveSelfPlayer(updated);
    state.roster=state.roster.map(item=>item.id===p.id?updated:item);
    $('selfNote').textContent=`已同步「${name}」的認領身分，這台裝置可以出席與聊天。`;
    $('selfNote').classList.remove('hidden');
    renderRoster();renderAttendance();renderChat();
    reconcilePushSubscription().catch(()=>{});
  }finally{identitySyncing=false}
}
function roomRecord(id){return roomLibrary().find(r=>r.id===id)||null}
function roomDisplayName(r){return r?.name?.trim()||`7B 球局 ${r?.id||''}`}
function rememberRoom(id,host=false){const now=Date.now(),rows=roomLibrary();const old=rows.find(r=>r.id===id)||{};const next={id,name:old.name||'',favorite:!!old.favorite,favoriteModifiedAt:Number(old.favoriteModifiedAt)||0,lastUsed:now,lastRole:host?'host':'viewer',hostToken:host?(hostToken||old.hostToken||''):(old.hostToken||''),modifiedAt:now};saveRoomLibrary([next,...rows.filter(r=>r.id!==id)].sort((a,b)=>Number(b.favorite)-Number(a.favorite)||b.lastUsed-a.lastUsed));rememberLastRoomId(id);localStorage.setItem(ROOM_AUTO_KEY,'1');localStorage.removeItem(ROOM_STAY_LOGGED_OUT_KEY);navigator.storage?.persist?.().catch(()=>{});renderRoomLibrary();return next}
function updateRoomRecord(id,patch){const rows=roomLibrary(),idx=rows.findIndex(r=>r.id===id),now=Date.now(),favoritePatch=Object.prototype.hasOwnProperty.call(patch,'favorite')?{favoriteModifiedAt:now}:{};if(idx<0)rows.unshift({id,name:'',favorite:false,favoriteModifiedAt:0,lastUsed:now,lastRole:'viewer',hostToken:'',...patch,...favoritePatch,modifiedAt:now});else rows[idx]={...rows[idx],...patch,...favoritePatch,modifiedAt:now};saveRoomLibrary(rows.sort((a,b)=>Number(b.favorite)-Number(a.favorite)||b.lastUsed-a.lastUsed));renderRoomLibrary();if(id===roomId)updateCurrentRoomControls()}
function forgetRoom(id){const r=roomRecord(id);if(!confirm(`確定從這台裝置移除「${roomDisplayName(r)}」？\n不會刪除 Firebase 裡的球局資料。`))return;saveRoomLibrary(roomLibrary().filter(x=>x.id!==id));if(lastRoomId()===id)clearLastRoomId();localStorage.removeItem(hostKey(id));localStorage.removeItem(adminLogoutKey(id));renderRoomLibrary()}
async function openSavedRoom(id){if(roomConnectInProgress)return;const room=roomRecord(id);if(room?.hostToken)localStorage.setItem(hostKey(id),room.hostToken);setLandingError('');history.replaceState(null,'',currentUrl(id));await connectRoom(id)}
function roomTime(ts){if(!ts)return'';const d=new Date(ts),today=new Date();const day=Math.floor((new Date(today.getFullYear(),today.getMonth(),today.getDate())-new Date(d.getFullYear(),d.getMonth(),d.getDate()))/86400000);if(day===0)return'今天使用';if(day===1)return'昨天使用';if(day<7)return`${day} 天前使用`;return d.toLocaleDateString('zh-TW',{month:'numeric',day:'numeric'})}
function savedRoomCard(r){return `<div class="saved-room ${r.favorite?'favorite':''}"><div class="saved-room-main"><div class="saved-room-name">${r.favorite?'⭐ ':''}${esc(roomDisplayName(r))}</div><div class="saved-room-meta">房號 ${esc(r.id)} · ${r.lastRole==='host'?'管理員':'觀看者'} · ${esc(roomTime(r.lastUsed))}</div></div><div class="saved-room-actions"><button class="btn primary" data-open-room="${r.id}">直接進入</button><button class="btn" data-toggle-room="${r.id}">${r.favorite?'取消常用':'加入常用'}</button><button class="btn danger-outline" data-forget-room="${r.id}">忘記</button></div></div>`}
function bindRoomLibraryActions(){all('[data-open-room]').forEach(b=>b.onclick=()=>openSavedRoom(b.dataset.openRoom));all('[data-toggle-room]').forEach(b=>b.onclick=()=>{const r=roomRecord(b.dataset.toggleRoom);updateRoomRecord(b.dataset.toggleRoom,{favorite:!r?.favorite})});all('[data-forget-room]').forEach(b=>b.onclick=()=>forgetRoom(b.dataset.forgetRoom))}
function renderRoomLibrary(){const rows=roomLibrary().sort((a,b)=>Number(b.favorite)-Number(a.favorite)||b.lastUsed-a.lastUsed),lastId=lastRoomId(),last=rows.find(r=>r.id===lastId)||rows[0],cont=$('continueRoom'),fav=$('favoriteRooms'),recent=$('recentRooms');if(cont){cont.classList.toggle('hidden',!last);cont.innerHTML=last?`<strong>回到上次球局</strong><div style="font-size:1.25rem;font-weight:1000;margin-top:5px">${esc(roomDisplayName(last))}</div><div class="sub">房號 ${esc(last.id)} · ${esc(roomTime(last.lastUsed))}</div><button class="btn" data-open-room="${last.id}">繼續使用</button>`:''}const favorites=rows.filter(r=>r.favorite),recents=rows.filter(r=>!r.favorite).slice(0,5);if(fav){fav.classList.toggle('hidden',!favorites.length);fav.innerHTML=favorites.length?`<div class="room-library-title"><h3>⭐ 常用球局</h3></div>${favorites.map(savedRoomCard).join('')}`:''}if(recent){recent.classList.toggle('hidden',!recents.length);recent.innerHTML=recents.length?`<div class="room-library-title"><h3>最近加入</h3></div>${recents.map(savedRoomCard).join('')}`:''}bindRoomLibraryActions()}
function updateCurrentRoomControls(){if(!roomId)return;const r=roomRecord(roomId)||{id:roomId};$('roomLocalName').textContent=r.name?` · ${r.name}`:''}
function showRoomCreationError(message){if(!$('app').classList.contains('hidden'))alert(message);else setLandingError(message)}
async function createRoom(){setLandingError('');let pin=prompt('請設定 4～8 位管理員 PIN。之後可在 iPad 或其他裝置輸入 PIN 進入管理員模式：','');if(pin===null)return;pin=pin.trim();if(!/^\d{4,8}$/.test(pin))return showRoomCreationError('管理員 PIN 請輸入 4～8 位數字。');const id=randomCode(),token=randomToken(),ref=doc(db,'badmintonRooms',id),initial=initialState();const pinHash=await sha256(pin);const data={...encodeState(initial),liveScoreEnabled:true,liveScoreMatchKey:liveMatchKey(initial.match),hostToken:token,adminPinHash:pinHash,createdAt:serverTimestamp(),updatedAt:serverTimestamp()};try{await setDoc(ref,data);await setDoc(doc(db,'badmintonRooms',id,'liveScore','current'),{...createLiveScoreData(initial.match),updatedAt:serverTimestamp()}).catch(error=>console.warn('即時比分初始化失敗，暫時使用完整同步',error));localStorage.setItem(hostKey(id),token);updateRoomRecord(id,{lastRole:'host',hostToken:token,lastUsed:Date.now()});await syncDeviceProfileNow().catch(()=>{});history.replaceState(null,'',currentUrl(id));await connectRoom(id)}catch(e){showRoomCreationError(formatError(e))}}
async function enterRoom(id){id=id.trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);if(id.length!==6)return showRoomCreationError('請輸入正確的 6 位房間代碼。');setLandingError('');history.replaceState(null,'',currentUrl(id));await connectRoom(id)}
// Firestore ends a listener permanently after an error such as resource-exhausted, so re-attach with backoff.
function resilientSnapshot(target,options,onNext,onError,isCurrent){
  let stop=null,timer=null,attempt=0,closed=false;
  const attach=()=>{
    stop=onSnapshot(target,options,snapshot=>{attempt=0;onNext(snapshot)},error=>{
      stop=null;onError?.(error);
      if(closed||!isCurrent())return;
      const delay=Math.min(SNAPSHOT_RETRY_MAX_MS,SNAPSHOT_RETRY_BASE_MS*2**attempt++);
      timer=setTimeout(()=>{timer=null;if(!closed&&isCurrent())attach()},delay);
    });
  };
  attach();
  return ()=>{closed=true;clearTimeout(timer);stop?.();stop=null};
}
function startRemoteControlChannels(id){
  if(remoteActionUnsubscribe||requestedAndroidRemote||!isHost||roomId!==id)return;
  const remoteChannelAttachedAt=Date.now();
  remoteControlInitialSnapshot=true;remoteActionInitialSnapshot=true;
  const isCurrent=()=>roomId===id;
  // Only score-* docs: current, diagnostics and the local link doc would otherwise bill a second read per write.
  const remoteScoreQuery=query(collection(db,'badmintonRooms',id,'remoteControl'),where(documentId(),'>=','score-'),where(documentId(),'<','score.'));
  remoteActionUnsubscribe=resilientSnapshot(remoteScoreQuery,{includeMetadataChanges:true},snapshot=>{
    // Cache delivery is often the only event that contains the new document. Skipping it drops the press.
    const initial=remoteActionInitialSnapshot;
    if(initial){
      remoteActionInitialSnapshot=false;
      for(const changeDoc of snapshot.docs){
        if(!changeDoc.id.startsWith('score-'))continue;
        const seenId=changeDoc.id.slice(6);
        if(seenId)rememberSeenRemoteActionId(seenId);
      }
      return;
    }
    if(!snapshot.metadata.fromCache)noteFirestoreServerActivity(false);
    const added=[];
    for(const changeDoc of snapshot.docs){
      if(!changeDoc.id.startsWith('score-')||changeDoc.metadata.hasPendingWrites)continue;
      const command={id:changeDoc.id.slice(6),...changeDoc.data()};
      if(!command.id)continue;
      if(seenRemoteActionIds.has(String(command.id))){if(!initial)logRemoteDiagnostic('score','firebase',command,'dup');deleteRemoteScore(changeDoc.ref);continue}
      logRemoteDiagnostic('score','firebase',command,'new');
      added.push({command,ref:changeDoc.ref});
    }
    added.sort((a,b)=>(Number(a.command.clientCreatedAt)||0)-(Number(b.command.clientCreatedAt)||0));
    for(const item of added){
      handleRemoteActionCommand({remoteActionCommand:item.command},{initial:false,skipAge:true});
      deleteRemoteScore(item.ref);
    }
  },error=>{remoteActionInitialSnapshot=true;console.warn('遙控計分通道無法連線',error)},isCurrent);
  remoteControlUnsubscribe=resilientSnapshot(remoteControlRef,{includeMetadataChanges:true},snapshot=>{
    // A cached or not-yet-acknowledged snapshot must not move the score baseline, but the
    // official-start key still has to land. Venue Wi-Fi often delivers it that way.
    if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites){
      if(snapshot.exists()){
        const pendingData=snapshot.data();
        if(pendingData?.officialStartCommand?.id)latestOfficialStartCommand=pendingData.officialStartCommand;
        handleRemoteOfficialStartCommand({officialStartCommand:pendingData?.officialStartCommand},{initial:false});
      }
      return;
    }
    noteFirestoreServerActivity(false);
    if(!snapshot.exists()){remoteControlInitialSnapshot=false;return}
    const commandData=snapshot.data(),initial=remoteControlInitialSnapshot;
    applyRemoteActionLog(commandData,{initial});
    handleRemoteRecordingStartCommand(commandData);
    handleRemoteFullscreenCommand(commandData,{initial});
    const officialStartCommand=commandData?.officialStartCommand;
    if(officialStartCommand?.id)latestOfficialStartCommand=officialStartCommand;
    const officialStartId=String(officialStartCommand?.id||''),officialStartDuplicate=officialStartId===lastRemoteOfficialStartCommandId;
    const officialStartAt=timestampMillis(officialStartCommand?.clientCreatedAt)||timestampMillis(officialStartCommand?.createdAt);
    const officialStartAfterAttach=officialStartArrivedAfterAttach(officialStartAt,remoteChannelAttachedAt);
    const officialStarted=handleRemoteOfficialStartCommand(commandData,{initial:initial&&!officialStartAfterAttach});
    if(officialStartId&&officialStartId!==lastFirebaseOfficialStartId){lastFirebaseOfficialStartId=officialStartId;if(!initial)logRemoteDiagnostic('start','firebase',commandData.officialStartCommand,officialStartDuplicate?'dup':officialStarted)}
    handleRemoteNextMatchCommand(commandData,{initial});
    handleRemoteUndoFinishedCommand(commandData,{initial});
    handleRemoteStartMatchCommand(commandData,{initial});
    handleRemoteActionCommand(commandData,{initial});
    remoteControlInitialSnapshot=false;
  },error=>{remoteControlInitialSnapshot=true;console.warn('遙控控制通道無法連線',error)},isCurrent);
  localLinkHost=startLocalLinkHost({db,roomId:id,canAnswer:()=>isHost&&document.visibilityState==='visible'&&ownsScoring(state.match,scoreDeviceId),onCommand:handleLocalLinkCommand,onOpenChange:open=>{if(localLinkOpen===open)return;localLinkOpen=open;updateSyncBadge()}});
}
function syncLocalLinkOwner(){
  if(localLinkHost&&isHost&&!requestedAndroidRemote)localLinkHost.refresh(ownsScoring(state.match,scoreDeviceId));
}
function stopRemoteControlChannels(){
  remoteControlUnsubscribe?.();remoteControlUnsubscribe=null;
  remoteActionUnsubscribe?.();remoteActionUnsubscribe=null;
  localLinkHost?.stop();localLinkHost=null;localLinkOpen=false;
}
const scorerTabId=randomToken(),scorerTabChannel=!requestedAndroidRemote&&typeof BroadcastChannel==='function'?new BroadcastChannel(SCORER_TAB_CHANNEL):null;
let ownScorerTabClaim=null,scorerTabSuperseded=false;
function broadcastScorerTab(){
  if(!scorerTabChannel||scorerTabSuperseded||!isHost||!roomId)return;
  ownScorerTabClaim=scorerTabClaim({tabId:scorerTabId,roomId,visible:document.visibilityState==='visible',previous:ownScorerTabClaim});
  scorerTabChannel.postMessage(ownScorerTabClaim);
}
function leaveSupersededScorerTab(){
  scorerTabSuperseded=true;
  clearTimeout(saveTimer);saveTimer=null;
  clearTimeout(liveScoreSaveTimer);liveScoreSaveTimer=null;
  clearTimeout(roomMatchFallbackTimer);roomMatchFallbackTimer=null;
  sessionStorage.setItem(ROOM_SKIP_AUTO_ONCE,'1');
  sessionStorage.setItem(SCORER_TAB_SUPERSEDED_KEY,roomId);
  location.replace(location.pathname);
}
scorerTabChannel?.addEventListener('message',event=>{
  if(scorerTabSuperseded||!isHost||!roomId||!ownScorerTabClaim)return;
  if(claimSupersedes(event.data,ownScorerTabClaim))leaveSupersededScorerTab();
  else if(event.data?.roomId===roomId&&event.data?.tabId!==scorerTabId)scorerTabChannel.postMessage(ownScorerTabClaim);
});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;broadcastScorerTab();if(takeOverOwnBrowserScoring())syncLocalLinkOwner()});
window.addEventListener('pageshow',broadcastScorerTab);
function readDeviceToken(){
  try{return storedDeviceToken(localStorage.getItem(DEVICE_SYNC_TOKEN_KEY),localStorage.getItem('bdV73SelfToken'))}catch{return ''}
}
async function ensureDeviceToken(){
  let token=readDeviceToken();
  if(!token){
    await new Promise(resolve=>{
      let settled=false;
      const finish=()=>{if(settled)return;settled=true;resolve()};
      const timer=setTimeout(finish,400);
      window.addEventListener('pageshow',()=>{clearTimeout(timer);finish()},{once:true});
    });
    token=readDeviceToken();
  }
  if(!token)token=randomToken();
  try{localStorage.setItem('bdV73SelfToken',token)}catch{}
  selfToken=token;
  return token;
}
function revealNotificationUrl(raw){
  let url;
  try{url=new URL(raw,location.origin)}catch{return}
  const nextPage=url.searchParams.get('page')||'';
  const eventId=url.searchParams.get('event')||'';
  if(nextPage==='poll')page(6);
  else if(nextPage==='chat')page(8);
  else if(nextPage==='payment'&&eventId)openSessionFeeModal(eventId);
}
function openNotificationTarget(raw){
  let url;
  try{url=new URL(raw,location.origin)}catch{return}
  if(url.origin!==location.origin)return;
  const room=(url.searchParams.get('room')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
  if(room&&room!==roomId){
    const nextPage=url.searchParams.get('page')||'',eventId=url.searchParams.get('event')||'';
    location.replace(`${location.pathname}?room=${encodeURIComponent(room)}${nextPage?`&page=${encodeURIComponent(nextPage)}`:''}${eventId?`&event=${encodeURIComponent(eventId)}`:''}`);
    return;
  }
  queuedNotificationUrl=url.href;
  if(roomId&&selfHash)revealNotificationUrl(url.href);
}
function adoptRemoteClaim(data){
  const remote=decodeState(data);
  const match=remote.roster.find(item=>playerOwnerHashes(item).includes(selfHash));
  if(!match)return false;
  if(!state.roster.length){applyState(data);return true}
  const local=state.roster.find(item=>item.id===match.id);
  if(!local)state.roster.push(match);
  else{
    local.ownerHash=local.ownerHash||match.ownerHash||'';
    local.ownerHashes=[...new Set([...playerOwnerHashes(local),...playerOwnerHashes(match)])];
  }
  renderRoster();renderAttendance();renderChat();
  return true;
}
async function connectRoom(id){
  if(roomConnectInProgress)return;
  roomConnectInProgress=true;
  chatClaimCheckedOnServer=false;
  await ensureDeviceToken();
  unsubscribe?.();unsubscribe=null;
  liveScoreUnsubscribe?.();liveScoreUnsubscribe=null;
  stopRemoteControlChannels();
  clearTimeout(remoteDiagnosticsTimer);remoteDiagnosticsTimer=null;remoteDiagnostics=[];remoteDiagnosticsDirty=false;lastFirebaseOfficialStartId='';
  chatUnsubscribe?.();chatUnsubscribe=null;
  clearChatPendingMedia();
  chatCollectionRef=null;chatMessages=[];chatMentionIds.clear();chatFirstRender=true;chatMessagesRenderKey='';chatRequestRunning=false;chatSendRunning=false;
  clearTimeout(saveTimer);saveTimer=null;
  clearTimeout(liveScoreSaveTimer);liveScoreSaveTimer=null;
  clearTimeout(roomMatchFallbackTimer);roomMatchFallbackTimer=null;roomMatchFallbackKey='';
  scoreSnapshotReady=false;
  scoreViewRequested=false;
  roomId=id;
  archivedHistory=[];removedMatchIds=new Set();
  achievementArchiveReady=false;achievementQueue=[];$('achievementModal')?.classList.add('hidden');$('birthdayWishModal')?.classList.add('hidden');
  state=initialState();
  roomRef=doc(db,'badmintonRooms',id);
  liveScoreRef=doc(db,'badmintonRooms',id,'liveScore','current');
  remoteControlRef=doc(db,'badmintonRooms',id,'remoteControl','current');
  liveScoreReady=false;liveScoreInitialSnapshot=true;liveScoreMigrationStarted=false;liveScoreAvailable=true;liveScoreConnecting=true;latestLiveMatch=null;lastRoomSnapshotData=null;
  remoteControlInitialSnapshot=true;remoteActionInitialSnapshot=true;lastRemoteFullscreenCommandId='';lastRemoteOfficialStartCommandId='';latestOfficialStartCommand=null;lastRemoteNextMatchCommandId='';lastRemoteUndoFinishedCommandId='';lastRemoteStartMatchCommandId='';lastRemoteActionCommandId='';seenRemoteActionIds=loadSeenRemoteActionIds(id);androidOfficialStartPending=null;replacedRemoteMatchId='';replacedRemoteMatchAt=0;
  liveScoreSnapshotFromCache=false;liveScoreHasPendingWrites=false;pendingLiveScoreWrites=0;liveScoreWriteScheduled=false;
  selfHash=await sha256(selfToken);
  setSync(navigator.onLine?'連線中':'讀取離線資料','pending');
  try{
    const readInitial=async ref=>{
      if(navigator.onLine){try{return await getDocFromServer(ref)}catch{}}
      return getDoc(ref);
    };
    const [roomInitial,liveInitial]=await Promise.allSettled([readInitial(roomRef),readInitial(liveScoreRef)]);
    const savedHost=readHostSnapshot(localStorage,id);
    const offlineRoom=roomInitial.status==='rejected'||(!roomInitial.value.exists()&&roomInitial.value.metadata.fromCache)?hostSnapshotToRestore(savedHost,{cloudAt:null}):null;
    if(!offlineRoom&&roomInitial.status==='rejected')throw roomInitial.reason;
    const snap=offlineRoom?null:roomInitial.value;
    let roomServerReady=!!snap&&!snap.metadata.fromCache;
    let liveServerReady=liveInitial.status==='fulfilled'&&!liveInitial.value.metadata.fromCache;
    if(snap&&!snap.exists())throw Object.assign(new Error('找不到此房間'),{code:'not-found'});
    roomSnapshotFromCache=!snap||!!snap.metadata?.fromCache;
    snapshotHasPendingWrites=!!snap?.metadata?.hasPendingWrites;
    const data=offlineRoom||snap.data();
    hostSnapshot=null;hostCloudAt=offlineRoom?Number(savedHost.cloudAt)||0:timestampMillis(data.updatedAt)||0;
    lastRoomSnapshotData=data;
    adminPinHash=data.adminPinHash||'';
    hostToken=resolveAdminSessionToken({
      loggedOut:localStorage.getItem(adminLogoutKey(id))==='1',
      urlToken:parseHostHash(),
      savedToken:localStorage.getItem(hostKey(id))||'',
      roomToken:data.hostToken||'',
      claimedPlayerAdmin:!!claimedAdminPlayerId(data,selfHash)
    });
    isHost=!!hostToken;
    if(isHost)localStorage.setItem(hostKey(id),hostToken);
    rememberRoom(id,isHost);
    const unsyncedHost=isHost&&!requestedAndroidRemote&&!offlineRoom?hostSnapshotToRestore(savedHost,{cloudAt:hostCloudAt}):null;
    const restoredHost=!!(offlineRoom&&isHost&&!requestedAndroidRemote)||!!unsyncedHost;
    applyState(unsyncedHost?{...data,...unsyncedHost}:data);
    recoverWeeklyPollIfNeeded();
    if(liveInitial.status==='fulfilled'&&liveInitial.value.exists()){
      const liveData=liveInitial.value.data();
      if(!restoredHost||cloudMatchIsAhead(state.match,decodeLiveMatch(liveData,state.match)))applyLiveScoreState(liveData,{announce:false});
    }
    restoreJournaledMatch();
    if(restoredHost){void saveNow().catch(()=>{});checkpointNewMatch()}
    $('landing').classList.add('hidden');
    $('app').classList.toggle('hidden',requestedAndroidRemote);
    $('roomCode').textContent=id;
    $('scoreRoom').textContent=id;
    updateCurrentRoomControls();
    $('roleBadge').textContent=isHost?'管理員':'觀看者';
    $('roleBadge').className='pill '+(isHost?'host':'');
    $('viewerNote')?.classList.toggle('hidden',isHost);
    applyRole();
    broadcastScorerTab();
    renderAndroidRemote();
    updatePushNotificationButton();
    reconcilePushSubscription().finally(()=>setTimeout(maybeShowPushNotificationPrompt,650));
    chatClaimCheckedOnServer=!roomSnapshotFromCache;
    const confirmClaim=async()=>{
      if(chatClaimCheckedOnServer||!selfHash||ownedPlayerId())return;
      for(let attempt=0;attempt<4&&roomId===id&&!chatClaimCheckedOnServer&&!ownedPlayerId();attempt++){
        try{
          const snap=await getDocFromServer(roomRef);
          if(roomId!==id||ownedPlayerId()||chatClaimCheckedOnServer)return;
          chatClaimCheckedOnServer=true;
          roomSnapshotFromCache=false;
          roomServerReady=true;
          if(!snap.exists()||!adoptRemoteClaim(snap.data()))renderChat();
          return;
        }catch{
          await new Promise(resolve=>setTimeout(resolve,400*(attempt+1)));
        }
      }
      if(roomId===id&&!chatClaimCheckedOnServer){chatClaimCheckedOnServer=true;renderChat()}
    };
    if(!chatClaimCheckedOnServer&&selfHash&&!ownedPlayerId())void confirmClaim();
    ensureSyncedPlayerIdentity().catch(error=>console.warn('Player identity sync failed',error));
    if(!requestedAndroidRemote)startChatSync();
    const notificationUrl=queuedNotificationUrl?new URL(queuedNotificationUrl,location.origin):null;
    const notificationPage=notificationUrl?.searchParams.get('page')||requestedPage;
    const notificationEvent=notificationUrl?.searchParams.get('event')||requestParams.get('event')||'';
    queuedNotificationUrl='';
    if(notificationPage==='poll')page(6);
    if(notificationPage==='inbox')openSystemInbox();
    if(notificationPage==='chat')page(8);
    if(notificationPage==='payment'&&notificationEvent)openSessionFeeModal(notificationEvent);
    const isCurrentRoom=()=>roomId===id;
    unsubscribe=resilientSnapshot(roomRef,{includeMetadataChanges:true},s=>{
      if(!s.exists())return;
      if(s.metadata.fromCache&&(roomServerReady||requestedAndroidRemote)){if(!requestedAndroidRemote){applyQueuedGenderToggle(s.data());adoptLiveGender(s.data()?.rules)}return}
      if(!s.metadata.fromCache){roomServerReady=true;chatClaimCheckedOnServer=true;noteFirestoreServerActivity(false)}
      if(!s.metadata.fromCache&&!s.metadata.hasPendingWrites&&roomMatchFallbackTimer)flushRoomMatchFallback();
      lastRoomSnapshotData=s.data();
      noteHostCloudSnapshot(s);
      roomSnapshotFromCache=!!s.metadata.fromCache;
      snapshotHasPendingWrites=!!s.metadata.hasPendingWrites;
      if((roomWriteScheduled||pendingRoomWrites>0)&&!snapshotHasPendingWrites){applyQueuedGenderToggle(s.data());adoptLiveGender(s.data()?.rules);updateSyncBadge();return}
      const promoted=adoptClaimedPlayerAdmin(lastRoomSnapshotData,id);
      applyState(lastRoomSnapshotData);
      recoverWeeklyPollIfNeeded();
      if(promoted){
        rememberRoom(id,true);
        $('roleBadge').textContent='管理員';
        $('roleBadge').className='pill host';
        $('viewerNote')?.classList.add('hidden');
        applyRole();
        broadcastScorerTab();
        renderAndroidRemote();
        if(navigator.onLine)setTimeout(ensureGenesisAndDaily,900);
      }
      if(!roomSnapshotFromCache&&!snapshotHasPendingWrites)ensureSyncedPlayerIdentity().catch(error=>console.warn('Player identity sync failed',error));
      updateSyncBadge();
      if(!roomSnapshotFromCache&&!snapshotHasPendingWrites)setError('');
    },e=>{setSync(navigator.onLine?'同步中斷':isHost?'離線計分中':'離線瀏覽中',navigator.onLine?'error':'offline');setError(formatError(e))},isCurrentRoom);
    liveScoreUnsubscribe=resilientSnapshot(liveScoreRef,{includeMetadataChanges:true},snapshot=>{
      liveScoreConnecting=false;liveScoreAvailable=true;
      liveScoreSnapshotFromCache=!!snapshot.metadata.fromCache;
      liveScoreHasPendingWrites=!!snapshot.metadata.hasPendingWrites;
      if(liveScoreSnapshotFromCache&&(liveServerReady||requestedAndroidRemote)){if(snapshot.exists())adoptLiveGender(snapshot.data());updateSyncBadge();return}
      if(!liveScoreSnapshotFromCache){liveServerReady=true;noteFirestoreServerActivity(false)}
      if(!snapshot.exists()){
        liveScoreReady=false;
        if(isHost&&!requestedAndroidRemote&&!snapshot.metadata.fromCache&&!liveScoreMigrationStarted)void initializeLiveScoreDocument();
        updateSyncBadge();
        return;
      }
      const liveData=snapshot.data();
      applyLiveScoreState(liveData,{announce:!liveScoreInitialSnapshot});
      liveScoreInitialSnapshot=false;
      updateSyncBadge();
    },error=>{
      liveScoreConnecting=false;liveScoreAvailable=false;liveScoreReady=false;
      if(lastRoomSnapshotData)applyState(lastRoomSnapshotData);
      updateSyncBadge();
      console.warn('獨立即時比分無法連線，已切回完整房間同步',error);
    },isCurrentRoom);
    startRemoteControlChannels(id);
    updateSyncBadge();
    if(isHost&&navigator.onLine)setTimeout(ensureGenesisAndDaily,900);
    void loadMatchArchive();
  }catch(e){
    liveScoreConnecting=false;
    chatUnsubscribe?.();chatUnsubscribe=null;chatCollectionRef=null;
    setLandingError(formatError(e));
    history.replaceState(null,'',location.pathname);
  }finally{
    roomConnectInProgress=false;
    const pendingNotification=queuedNotificationUrl;
    queuedNotificationUrl='';
    if(pendingNotification&&selfHash&&roomId===id&&$('landing')?.classList.contains('hidden'))revealNotificationUrl(pendingNotification);
  }
}
function applyRole(){
  all('.host-only').forEach(el=>el.classList.toggle('hidden',!isHost));
  const courtTab=document.querySelector('.tab[data-page="3"]'),tabs=document.querySelector('.tabs');
  courtTab?.classList.toggle('hidden',!isHost);
  tabs?.classList.toggle('viewer-tabs',!isHost);
  if(!isHost){
    $('resultModal').classList.add('hidden');
    $('scoreView').classList.add('hidden');
    closeNextEventEditor();
    $('shuttleTubeModal')?.classList.add('hidden');
    if(!$('page3')?.classList.contains('hidden'))page(0);
  }
  const adminButton=$('adminLoginBtn'),buttonState=adminRoleButtonState(isHost);
  adminButton.className=buttonState.className;
  adminButton.textContent=buttonState.label;
  $('scoreRole').textContent=isHost?'管理員':'觀看模式';
  $('scoreA').classList.toggle('clickable',isHost);
  $('scoreB').classList.toggle('clickable',isHost);
  all('input,select,textarea').forEach(el=>{
    if(['editName','editBirthday','editNote','editPhoto','joinCode','playerSearch','playerSort'].includes(el.id)||el.classList.contains('viewer-enabled'))return;
    el.disabled=!isHost;
  });
  if(isHost&&roomId)startRemoteControlChannels(roomId);else if(!isHost)stopRemoteControlChannels();
  if(isHost)localLinkHost?.announce();
}
function cleanState(d){return decodeState(d)}
function matchScoreSignature(source=state){const match=source?.match||{};return `${!!match.active}|${(match.rallies||[]).join('')}|${match.winner??''}`}
function announceSyncedScore(){scoreSnapshotReady=true}
function canApplyMatch(match){
  return shouldApplyIncomingLiveMatch({isHost,writePending:liveScoreWriteScheduled||pendingLiveScoreWrites>0,currentMatch:state.match,incomingMatch:match});
}
let openingNoticeTimer=0,openingNoticeHoldUntil=0;
function openingNoticeStorageKey(){return 'bcmOpeningNotifiedV2:'+roomId}
function readOpeningNotified(){
  try{const parsed=JSON.parse(localStorage.getItem(openingNoticeStorageKey())||'[]');return Array.isArray(parsed)?parsed:[]}catch{return []}
}
function rememberOpeningNotified(ids){
  const next=[...new Set([...readOpeningNotified(),...ids].map(id=>String(id||'')).filter(Boolean))].slice(-80);
  localStorage.setItem(openingNoticeStorageKey(),JSON.stringify(next));
}
function queueOpeningNoticeSync(force=false){
  if(requestedAndroidRemote||!roomId)return;
  if(!force&&state.match?.active&&state.match.winner===null)return;
  clearTimeout(openingNoticeTimer);
  openingNoticeTimer=setTimeout(()=>{openingNoticeTimer=0;void syncOpeningNotices()},force?900:1200);
}
async function syncOpeningNotices(){
  if(requestedAndroidRemote||!roomId||Date.now()<openingNoticeHoldUntil)return;
  const pending=pendingOpeningInboxNotices(state.systemInbox,readOpeningNotified());
  if(!pending.length)return;
  let hold=false;
  for(const item of pending){
    try{
      const result=await pushApi('opening-notice',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({roomId,optionId:item.optionId,inboxId:item.id})});
      if(result?.sent||result?.skipped)rememberOpeningNotified([item.id]);
      else hold=true;
    }catch{hold=true}
  }
  if(hold)openingNoticeHoldUntil=Date.now()+10*60*1000;
}
function applyQueuedGenderToggle(data){
  if(!isHost||applying||!data||typeof data.rules!=='object'||!data.rules)return;
  const beforeActive=genderGroupingActive(state.rules,localDateKey());
  const beforeEpoch=Number(state.rules?.genderGroupingEpoch)||0;
  const rules=takeGenderRemoteToggle({...state.rules,...data.rules});
  if(genderGroupingActive(rules,localDateKey())===beforeActive&&(Number(rules.genderGroupingEpoch)||0)===beforeEpoch)return;
  state.rules=rules;
  updateGenderGroupingToggle();
  if(state.match?.active)renderScore();
}
let genderRemoteToggleSeen='',genderRemoteToggleArmed=false;
function takeGenderRemoteToggle(incomingRules){
  const result=applyGenderRemoteToggle(state.rules,incomingRules,{dateKey:localDateKey(),seenId:genderRemoteToggleSeen,armed:genderRemoteToggleArmed});
  genderRemoteToggleSeen=result.seenId;
  genderRemoteToggleArmed=true;
  if(result.toggled)queueMicrotask(()=>saveGenderGrouping());
  return result.rules;
}
function applyState(data){
  const before=matchScoreSignature(),next=cleanState(data);
  next.deletedMatchIds=mergeDeletedMatchIds(state.deletedMatchIds,next.deletedMatchIds);
  next.deletedMatchIds.forEach(id=>removedMatchIds.add(id));
  const incomingLedger=next.statsLedger;
  next.statsLedger=newerStatsLedger(state.statsLedger,incomingLedger);
  if(typeof mergeMatchHistory==='function'){
    const incoming=mergeMatchHistory(next.history,archivedHistory,removedMatchIds);
    next.history=isHost?mergeMatchHistory(state.history,incoming,removedMatchIds):incoming;
  }
  next.history=unsettledRows(next.history,next.statsLedger,historyMonth);
  const restoreLedger=isHost&&next.statsLedger!==incomingLedger&&next.statsLedger.cutoff>(incomingLedger.cutoff||'');
  if(!canApplyMatch(next.match)){
    next.match=structuredClone(state.match);
    for(const key of['court','nextCall','matchRollback','waitingQueue','queueDraftChosen','priority','lastLoserReplayPlayerId'])next[key]=structuredClone(state[key]);
    keepNewerLineup(next);
  }else if(liveScoreAvailable&&liveScoreReady&&latestLiveMatch&&next.match.matchId===latestLiveMatch.matchId&&Number(next.match.syncEpoch||0)<=Number(latestLiveMatch.syncEpoch||0)){
    next.match=structuredClone(latestLiveMatch);
  }
  if(canApplyMatch(next.match)&&(Number(next.lineupRevision)||0)<(Number(state.lineupRevision)||0))keepNewerLineup(next);
  next.match=keepOfficialStart(state.match,next.match);
  if(isHost){const kept=keepNewerShuttleUsage(state.shuttleTubes,next.shuttleTubes);next.shuttleTubes=kept.tubes;if(kept.keptLocal)queueMicrotask(()=>saveShuttleChange())}
  if(isHost)next.rules=takeGenderRemoteToggle(next.rules);
  next.rules=keepGenderGroupingDuringMatch(state.rules,next.rules,{host:isHost,matchOpen:!!state.match?.active&&state.match?.winner==null,dateKey:localDateKey()});
  next.deletedInboxIds=mergeDeletedInboxIds(state.deletedInboxIds,next.deletedInboxIds);
  next.systemInbox=visibleSystemInbox(mergeSystemInbox(state.systemInbox,next.systemInbox),next.deletedInboxIds);
  state=next;
  if(requestedAndroidRemote)scheduleAndroidRemoteRender(true);else{applying=true;renderAll();applying=false}
  syncSystemInbox();
  queueOpeningNoticeSync(true);
  announceSyncedScore(before);
  checkBirthdayWish();checkAchievementUnlocks();
  if(restoreLedger)saveSoon();
  resumeUnappliedOfficialStart();
  // Receiving a room snapshot must never publish its fallback match back into liveScore.
}
// The Android app pauses WebView timers while recording, and Firestore delivers every snapshot through
// setTimeout, so a resumed console receives the whole backlog at once and must draw only the latest state.
let androidRemoteRenderFrame=0,androidRemoteRenderFull=false;
function scheduleAndroidRemoteRender(full=false){
  androidRemoteRenderFull||=full;
  if(androidRemoteRenderFrame)return;
  androidRemoteRenderFrame=requestAnimationFrame(()=>{
    const fullRender=androidRemoteRenderFull;androidRemoteRenderFrame=0;androidRemoteRenderFull=false;
    applying=true;if(fullRender)renderAll();else renderAndroidRemote();applying=false;
  });
}
function adoptLiveGender(data){
  if(!isHost||requestedAndroidRemote||!state.rules||!data)return false;
  const genderEpoch=Number(data.genderGroupingEpoch)||0;
  if(genderEpoch<1||genderEpoch<(Number(state.rules.genderGroupingEpoch)||0))return false;
  const enabled=data.genderGroupingEnabled!==false;
  const offDate=String(data.genderGroupingOffDate||'');
  const same=(state.rules.genderGroupingEnabled!==false)===enabled&&String(state.rules.genderGroupingOffDate||'')===offDate&&(Number(state.rules.genderGroupingEpoch)||0)===genderEpoch;
  state.rules.genderGroupingEnabled=enabled;
  state.rules.genderGroupingOffDate=offDate;
  state.rules.genderGroupingEpoch=genderEpoch;
  if(data.genderGroupingCommandId)state.rules.genderGroupingCommandId=String(data.genderGroupingCommandId);
  if(!same&&typeof updateGenderGroupingToggle==='function')updateGenderGroupingToggle();
  return !same;
}
function applyLiveScoreState(data,{announce=true}={}){
  const genderEpoch=Number(data?.genderGroupingEpoch)||0;
  if(state.rules&&genderEpoch>=1&&genderEpoch>=(Number(state.rules.genderGroupingEpoch)||0)){
    state.rules.genderGroupingEnabled=data.genderGroupingEnabled!==false;
    state.rules.genderGroupingOffDate=String(data.genderGroupingOffDate||'');
    state.rules.genderGroupingEpoch=genderEpoch;
    if(data.genderGroupingCommandId)state.rules.genderGroupingCommandId=String(data.genderGroupingCommandId);
    if(typeof updateGenderGroupingToggle==='function')updateGenderGroupingToggle();
  }
  const before=matchScoreSignature(),beforeMatch=state.match,match=keepOfficialStart(beforeMatch,decodeLiveMatch(data,beforeMatch));
  if(!canApplyMatch(match))return false;
  const shouldFinish=beforeMatch.matchId===match.matchId&&beforeMatch.winner===null&&match.winner!==null&&isHost&&!requestedAndroidRemote&&scoreViewRequested;
  liveScoreReady=true;latestLiveMatch=structuredClone(match);
  state.match=match;takeOverOwnBrowserScoring();syncLocalLinkOwner();
  if(requestedAndroidRemote)scheduleAndroidRemoteRender();else{applying=true;renderScore();renderDashboard();renderAndroidRemote();applying=false}
  announceSyncedScore(before,announce);if(shouldFinish)finishMatch();
  resumeUnappliedOfficialStart();
  return true;
}
// A hidden page may be about to leave as a superseded tab, so only the page in view takes over.
function takeOverOwnBrowserScoring(){
  if(!isHost||requestedAndroidRemote||scorerTabSuperseded||document.visibilityState!=='visible'||!shouldTakeOverOwnBrowserScoring(state.match,scoreDeviceId))return false;
  state.match.scorerDevice=scoreDeviceId;saveLiveScoreSoon();
  return true;
}
function claimScoring(){
  scoreViewRequested=true;
  // Never demote a newer page of this browser; old builds used !== and stole the owner id back.
  if(isHost&&!requestedAndroidRemote&&state.match.active&&state.match.scorerDevice!==scoreDeviceId
    &&(!state.match.scorerDevice||ownsScoring(state.match,scoreDeviceId)||shouldTakeOverOwnBrowserScoring(state.match,scoreDeviceId))){
    state.match.scorerDevice=scoreDeviceId;saveLiveScoreSoon();
  }
  syncLocalLinkOwner();
  renderScore();
}
function handleRemoteFullscreenCommand(data,{initial=false}={}){
  const id=String(data?.fullscreenCommand?.id||'');if(!id||id===lastRemoteFullscreenCommandId)return false;
  lastRemoteFullscreenCommandId=id;
  if(!shouldAcceptRemoteCommand({command:data.fullscreenCommand,currentMatch:state.match,initial}))return false;
  if(initial||requestedAndroidRemote||!isHost)return false;
  return markMatchOfficialStarted(data.fullscreenCommand.clientCreatedAt||data.fullscreenCommand.createdAt);
}
function handleRemoteRecordingStartCommand(data){
  const command=data?.recordingStartCommand||{},id=String(command.id||'');
  if(!id||id===lastRemoteRecordingStartCommandId)return false;
  if(requestedAndroidRemote||!isHost||!shouldAcceptRecordingStart({command}))return false;
  const startedMillis=recordingStartMillis(command);
  const dateKey=localDateKey(new Date(startedMillis));
  const starts=state.matchTimelineStarts||{};
  const next=earlierRecordingStart(starts[dateKey],startedMillis);
  lastRemoteRecordingStartCommandId=id;
  if(next===starts[dateKey])return false;
  state.hiddenTimelineDates=(state.hiddenTimelineDates||[]).filter(key=>key!==dateKey);
  state.matchTimelineStarts={...starts,[dateKey]:next};
  saveSoon();renderHistory();
  return true;
}
function handleRemoteOfficialStartCommand(data,{initial=false}={}){
  const id=String(data?.officialStartCommand?.id||'');if(!id||id===lastRemoteOfficialStartCommandId)return false;
  const command=data.officialStartCommand;
  noteDisplayedMatch();
  if(!shouldAcceptOfficialStart({command,currentMatch:state.match,initial,matchShownAt:currentMatchShownAt,replacedMatchId:replacedRemoteMatchId})){
    if(initial)lastRemoteOfficialStartCommandId=id;
    return false;
  }
  if(requestedAndroidRemote||!isHost)return false;
  const started=markMatchOfficialStarted(data.officialStartCommand.clientCreatedAt||data.officialStartCommand.createdAt);
  if(started)lastRemoteOfficialStartCommandId=id;
  if(started&&ownsScoring(state.match,scoreDeviceId)&&$('scoreView').classList.contains('hidden')&&$('resultModal').classList.contains('hidden'))claimScoring();
  return started;
}
function resumeUnappliedOfficialStart(){
  const command=latestOfficialStartCommand;
  if(!command||!Object.hasOwn(command,'matchId')||matchHasOfficiallyStarted(state.match))return false;
  return handleRemoteOfficialStartCommand({officialStartCommand:command});
}
function handleRemoteNextMatchCommand(data,{initial=false}={}){
  const id=String(data?.nextMatchCommand?.id||'');if(!id||id===lastRemoteNextMatchCommandId)return false;
  lastRemoteNextMatchCommandId=id;
  if(!shouldAcceptRemoteCommand({command:data.nextMatchCommand,currentMatch:state.match,initial}))return false;
  if(initial||requestedAndroidRemote||!isHost||!ownsScoring(state.match,scoreDeviceId)||!state.match.active||state.match.winner===null||$('resultModal').classList.contains('hidden'))return false;
  if(!startNextFromRemote())return false;
  showScoreRemoteIndicator('遙控器開始下一場');return true;
}
function handleRemoteUndoFinishedCommand(data,{initial=false}={}){
  const id=String(data?.undoFinishedCommand?.id||'');if(!id||id===lastRemoteUndoFinishedCommandId)return false;
  lastRemoteUndoFinishedCommandId=id;
  if(!shouldAcceptRemoteCommand({command:data.undoFinishedCommand,currentMatch:state.match,initial}))return false;
  if(initial||requestedAndroidRemote||!isHost||!ownsScoring(state.match,scoreDeviceId)||!state.match.active||state.match.winner===null||$('resultModal').classList.contains('hidden'))return false;
  if(performScoreRemoteAction('undo',{announce:false})){showScoreRemoteIndicator('撤回誤觸結束');return true}return false;
}
function handleRemoteStartMatchCommand(data,{initial=false}={}){
  const id=String(data?.startMatchCommand?.id||'');if(!id||id===lastRemoteStartMatchCommandId)return false;
  lastRemoteStartMatchCommandId=id;
  if(!shouldAcceptRemoteCommand({command:data.startMatchCommand,currentMatch:state.match,initial}))return false;
  if(initial||requestedAndroidRemote||!isHost||!ownsScoring(state.match,scoreDeviceId)||state.match.active||$('page3').classList.contains('hidden'))return false;
  return startMatchFromRemote();
}
// A remote press must never open a blocking alert on the scoring device.
function remoteLineupProblem(selected,needed){
  return selected.length!==needed||new Set(selected).size!==needed?'場上人數不足':'';
}
function startMatchFromRemote(){
  const problem=remoteLineupProblem(state.court.filter(Boolean),matchPlayerCount(normalizeMatchFormat(state.matchFormat)));
  if(problem){showScoreRemoteIndicator(problem,{duration:1600,icon:'⚠️'});return false}
  startMatch();showScoreRemoteIndicator('遙控器開始比賽');return true;
}
function startNextFromRemote(){
  const format=normalizeMatchFormat(state.match.format),selected=selectedNextLineup(format),winners=state.match.players?.[state.match.winner]||[];
  const problem=remoteLineupProblem(selected,matchPlayerCount(format))||(!winners.every(id=>selected.includes(id))?'勝方須留場':'');
  if(problem){showScoreRemoteIndicator(problem,{duration:1600,icon:'⚠️'});return false}
  startNext({practice:!!state.match.practice});return true;
}
// Queued presses that reach the result screen together with the winning point must not start the next match.
function isResultScreenBurstPress(command){
  if(Date.now()-resultShownAt<RESULT_NEXT_MATCH_GUARD_MS)return true;
  const pressedAt=timestampMillis(command?.clientCreatedAt);
  return remoteFinishPressAt>0&&Number.isFinite(pressedAt)&&pressedAt-remoteFinishPressAt<RESULT_NEXT_MATCH_GUARD_MS;
}
function isResultScreenNextMatchPress(command,action){
  return ['teamAPlus','teamBPlus'].includes(action)&&state.match.active&&state.match.winner!==null
    &&String(command?.matchId??'')===String(state.match.matchId??'');
}
function rememberReplacedRemoteMatch(){replacedRemoteMatchId=String(state.match?.matchId||'');replacedRemoteMatchAt=Date.now();androidOfficialStartPending=null}
function isReplacedMatchPreStartPress(command,action){
  const match=state.match;
  return ['teamAPlus','teamBPlus'].includes(action)&&match.active&&match.winner===null&&!matchHasOfficiallyStarted(match)&&!match.rallies.length
    &&Date.now()-replacedRemoteMatchAt<=REMOTE_COMMAND_MAX_AGE_MS&&String(command?.matchId??'')===replacedRemoteMatchId
    &&!!command?.id;
}
function isOfficialStartScoreEcho(){return false}
function handleAndroidPreStartPress(){return false}
function handleLocalLinkCommand({type,command}){
  if(requestedAndroidRemote||!isHost)return false;
  if(type==='officialStart'){
    const duplicate=String(command.id)===lastRemoteOfficialStartCommandId;
    const started=handleRemoteOfficialStartCommand({officialStartCommand:command});
    logRemoteDiagnostic('start','link',command,duplicate?'dup':started);
    return started;
  }
  const duplicate=seenRemoteActionIds.has(String(command.id));
  const handled=handleRemoteActionCommand({remoteActionCommand:command},{initial:false,skipAge:true});
  logRemoteDiagnostic('score','link',command,duplicate?'dup':handled);
  return handled;
}
function logRemoteDiagnostic(kind,via,command,result){
  if(requestedAndroidRemote||!isHost||!roomId||!ownsScoring(state.match,scoreDeviceId))return;
  const at=Date.now(),server=timestampMillis(command?.createdAt);
  remoteDiagnostics.push({kind,via,id:String(command?.id||''),at,client:Number(command?.clientCreatedAt)||0,server:via==='firebase'&&Number.isFinite(server)?server:0,result:String(result),sameMatch:String(command?.matchId??'')===String(state.match?.matchId||''),started:matchHasOfficiallyStarted(state.match),linkOpen:localLinkOpen,pageLag:mainThreadLag.lagAt(at),inputLag:Number(command?.inputLagMs)||0,handoff:Number(command?.handoffAt)||0,linkSent:Number(command?.linkSentAt)||0});
  if(remoteDiagnostics.length>80)remoteDiagnostics=remoteDiagnostics.slice(-80);
  remoteDiagnosticsDirty=true;
  scheduleRemoteDiagnosticsUpload(3000);
}
function scheduleRemoteDiagnosticsUpload(delay){
  if(remoteDiagnosticsTimer)return;
  remoteDiagnosticsTimer=setTimeout(()=>{
    remoteDiagnosticsTimer=null;
    if(!remoteDiagnosticsDirty||!roomId||!isHost||!ownsScoring(state.match,scoreDeviceId))return;
    if(matchInPlay(state.match)||!navigator.onLine){scheduleRemoteDiagnosticsUpload(15000);return}
    remoteDiagnosticsDirty=false;
    setDoc(doc(db,'badmintonRooms',roomId,'remoteControl','diagnostics'),{entries:remoteDiagnostics,device:browserDeviceId,version:BCM_VERSION,versionKey:versionSortKey(BCM_VERSION),updatedAt:serverTimestamp()}).catch(()=>{});
  },delay);
}
function deleteRemoteScore(ref){
  if(requestedAndroidRemote||!isHost||!ownsScoring(state.match,scoreDeviceId))return;
  deleteDoc(ref).catch(()=>{});
}
function seenRemoteActionKey(id=roomId){return `${REMOTE_SEEN_ACTION_PREFIX}${id||'none'}`}
function persistSeenRemoteActionIds(){
  try{sessionStorage.setItem(seenRemoteActionKey(),JSON.stringify([...seenRemoteActionIds].slice(-REMOTE_SEEN_ACTION_LIMIT)))}catch{}
}
function loadSeenRemoteActionIds(id){
  try{const rows=JSON.parse(sessionStorage.getItem(seenRemoteActionKey(id))||'[]');return new Set(Array.isArray(rows)?rows.slice(-REMOTE_SEEN_ACTION_LIMIT).map(String):[])}catch{return new Set()}
}
function rememberSeenRemoteActionId(id){
  const value=String(id||'');
  if(!value||seenRemoteActionIds.has(value))return false;
  seenRemoteActionIds.add(value);
  if(seenRemoteActionIds.size>REMOTE_SEEN_ACTION_LIMIT)seenRemoteActionIds=new Set([...seenRemoteActionIds].slice(-REMOTE_SEEN_ACTION_LIMIT));
  persistSeenRemoteActionIds();
  return true;
}
function applyRemoteActionLog(data,{initial=false}={}){
  const log=Array.isArray(data?.remoteActionLog)?data.remoteActionLog:[];
  if(initial){
    for(const command of log)if(command?.id)rememberSeenRemoteActionId(command.id);
    return;
  }
  const fresh=log.filter(command=>command?.id&&!seenRemoteActionIds.has(String(command.id))).sort((a,b)=>(Number(a.clientCreatedAt)||0)-(Number(b.clientCreatedAt)||0));
  for(const command of fresh)handleRemoteActionCommand({remoteActionCommand:command},{initial:false,skipAge:true});
}
function skipQueuedRepeatPress(action,command){
  const matchId=String(state.match?.matchId||'');
  if(remotePressTrail.matchId!==matchId)remotePressTrail={matchId,presses:{}};
  if(action==='undo'){remotePressTrail.presses={};return false}
  if(!['teamAPlus','teamBPlus'].includes(action))return false;
  const press={action,pressedAt:timestampMillis(command?.clientCreatedAt),arrivedAt:Date.now()};
  const repeat=isQueuedRepeatPress({...press,previous:remotePressTrail.presses[action]});
  remotePressTrail.presses[action]=press;
  if(repeat)showScoreRemoteIndicator('已略過重複按鍵',{duration:1200,icon:'⏭️'});
  return repeat;
}
function handleRemoteActionCommand(data,{initial=false,skipAge=false}={}){
  const command=data?.remoteActionCommand||{},id=String(command.id||''),action=String(command.action||'');
  if(!id||seenRemoteActionIds.has(id))return false;
  rememberSeenRemoteActionId(id);lastRemoteActionCommandId=id;
  if(action==='toggleGender'){if(!hostCanApplyGenderToggle())return false;return applyRemoteGenderGrouping(command,{initial,skipAge})}
  if(!ownsScoring(state.match,scoreDeviceId))return false;
  const staleForCurrentMatch=!initial&&isStaleMatchPressForCurrentMatch({command,currentMatch:state.match});
  if(!staleForCurrentMatch&&!shouldAcceptRemoteCommand({command,currentMatch:state.match,initial,skipAge})){
    if(initial||requestedAndroidRemote||!isHost||$('scoreView').classList.contains('hidden')||!isReplacedMatchPreStartPress(command,action))return false;
    return handleAndroidPreStartPress(action,command);
  }
  if(initial||requestedAndroidRemote||!isHost||!['teamAPlus','teamBPlus','undo','useShuttle','returnShuttle'].includes(action))return false;
  const scoreVisible=!$('scoreView').classList.contains('hidden'),resultVisible=!$('resultModal').classList.contains('hidden')&&state.match.winner!==null,courtVisible=!$('page3').classList.contains('hidden');
  if(!scoreVisible&&!resultVisible){
    if((action==='useShuttle'||action==='returnShuttle')&&(state.match?.active||state.match?.winner!==null))return action==='useShuttle'?useOneShuttle({source:'remote'}):returnOneShuttle({source:'remote'});
    if(courtVisible&&['teamAPlus','teamBPlus'].includes(action)){
      if(state.match.active&&state.match.winner===null){claimScoring();showScoreRemoteIndicator('進入比分模式')}
      else startMatchFromRemote();
      return true;
    }
    return false;
  }
  if(action==='useShuttle')return useOneShuttle({source:'remote'});
  if(action==='returnShuttle')return returnOneShuttle({source:'remote'});
  if(resultVisible){
    if(action==='undo')performScoreRemoteAction('undo',{announce:false});
    else if(isResultScreenBurstPress(command))showScoreRemoteIndicator('本場已結束',{duration:RESULT_NEXT_MATCH_GUARD_MS,icon:'🏁'});
    else if(isResultScreenNextMatchPress(command,action))startNextFromRemote();
    return true;
  }
  if(!state.match.active||state.match.winner!==null)return false;
  if(handleAndroidPreStartPress(action,command))return true;
  if(isOfficialStartScoreEcho(action,command))return true;
  if(skipQueuedRepeatPress(action,command))return true;
  if(performScoreRemoteAction(action)){
    showScoreRemoteIndicator(SCORE_REMOTE_ACTION_LABELS[action]);
    if(state.match.winner!==null)remoteFinishPressAt=timestampMillis(command.clientCreatedAt)||0;
  }
  return true;
}
function currentSyncMode(){return normalizeSyncMode(localStorage.getItem(SYNC_MODE_KEY))}
function renderSyncMode(){const mode=currentSyncMode(),lite=$('syncModeLite'),full=$('syncModeFull');lite?.classList.toggle('primary',mode==='lite');full?.classList.toggle('primary',mode==='full');lite?.setAttribute('aria-pressed',mode==='lite'?'true':'false');full?.setAttribute('aria-pressed',mode==='full'?'true':'false')}
function setSyncMode(mode){localStorage.setItem(SYNC_MODE_KEY,normalizeSyncMode(mode));renderSyncMode();if(shouldSkipFullRoomSync({mode:currentSyncMode(),matchActive:!!state.match?.active,matchOpen:state.match?.winner==null})){clearTimeout(saveTimer);saveTimer=null;roomWriteScheduled=false;updateSyncBadge()}}
function roomEncodedState(){const encoded=encodeState(state);encoded.history=recentHistory(encoded.history);if(!encoded.statsLedger)delete encoded.statsLedger;return encoded}
function payload(){return {...generalRoomStateWithoutMatch(roomEncodedState()),liveScoreEnabled:true,updatedAt:serverTimestamp()}}
function matchHistoryCollection(){return collection(db,'badmintonRooms',roomId,'matchHistory')}
function matchHistoryDoc(matchId){return doc(db,'badmintonRooms',roomId,'matchHistory',archiveDocId(matchId))}
async function writeArchivedMatches(rows){
  const pending=(rows||[]).filter(row=>row?.matchId);
  for(let index=0;index<pending.length;index+=400){
    const batch=writeBatch(db);
    for(const row of pending.slice(index,index+400))batch.set(matchHistoryDoc(row.matchId),encodeArchivedMatch(row),{merge:true});
    await batch.commit();
  }
}
function rememberFailedArchives(rows){
  const existing=readPendingArchives(localStorage,roomId),seen=new Set(existing.map(row=>row.matchId)),next=existing.slice();
  for(const row of rows||[]){if(!row?.matchId||seen.has(row.matchId)||removedMatchIds.has(row.matchId))continue;next.push(encodeArchivedMatch(row));seen.add(row.matchId)}
  writePendingArchives(localStorage,roomId,next);
}
async function publishMatchArchive(rows){
  const pending=(rows||[]).filter(row=>row?.matchId&&!removedMatchIds.has(row.matchId));
  if(!pending.length||!roomId)return;
  try{
    await writeArchivedMatches(pending);
    for(const row of pending){
      if(!state.history.some(item=>item.matchId===row.matchId))continue;
      const decoded=decodeArchivedMatch(encodeArchivedMatch(row)),index=archivedHistory.findIndex(item=>item.matchId===row.matchId);
      if(index>=0)archivedHistory[index]=decoded;else archivedHistory.push(decoded);
    }
    const queued=readPendingArchives(localStorage,roomId).filter(row=>!pending.some(item=>item.matchId===row.matchId));
    writePendingArchives(localStorage,roomId,queued);
  }catch(error){
    rememberFailedArchives(pending);
    console.warn('戰績封存失敗，已保留本機稍後重試',error);
  }
}
async function flushPendingArchives(){
  const queued=readPendingArchives(localStorage,roomId),pending=queued.map(decodeArchivedMatch).filter(row=>row.matchId&&!removedMatchIds.has(row.matchId)&&!isSettledMonth(state.statsLedger,historyMonth(row)));
  if(pending.length!==queued.length)writePendingArchives(localStorage,roomId,queued.filter(row=>pending.some(item=>item.matchId===row.matchId)));
  if(!pending.length)return;
  await publishMatchArchive(pending);
}
function archiveUnsyncedHistory(){
  if(!isHost||!roomRef)return;
  const missing=state.history.filter(row=>row?.matchId&&!archivedHistory.some(item=>item.matchId===row.matchId));
  if(missing.length)void publishMatchArchive(missing);
}
function unarchiveReopenedMatch(matchId){
  if(!matchId)return;
  archivedHistory=archivedHistory.filter(row=>row.matchId!==matchId);
  const cache=readArchiveCache(localStorage,roomId);
  if(cache)writeArchiveCache(localStorage,roomId,{rows:cache.rows.filter(row=>row.matchId!==matchId),fullAt:cache.fullAt});
  writePendingArchives(localStorage,roomId,readPendingArchives(localStorage,roomId).filter(row=>row.matchId!==matchId));
  if(isHost&&roomId)void deleteArchivedMatches([matchId]).catch(error=>console.warn('撤回比賽時移除封存戰績失敗',error));
}
async function slimRoomHistoryIfNeeded(){
  if(!isHost||!roomRef)return;
  const missing=overflowHistory(state.history).filter(row=>!archivedHistory.some(item=>item.matchId===row.matchId));
  if(missing.length)await publishMatchArchive(missing);
  if(Array.isArray(lastRoomSnapshotData?.history)&&lastRoomSnapshotData.history.length>ROOM_HISTORY_KEEP)saveSoon();
}
async function loadMatchArchive(){
  if(!roomId)return;
  try{
    const archiveRoomId=roomId,cache=readArchiveCache(localStorage,archiveRoomId),now=Date.now(),full=archiveCacheNeedsFullRefresh(cache,now);
    const cursor=full?'':archiveSyncCursor(cache.rows);
    const snaps=await getDocs(cursor?query(matchHistoryCollection(),where('endedAt','>=',cursor)):matchHistoryCollection());
    if(roomId!==archiveRoomId)return;
    const fresh=snaps.docs.map(item=>encodeArchivedMatch({matchId:item.id,...item.data()}));
    const settled=row=>isSettledMonth(state.statsLedger,historyMonth(row));
    const staleIds=fresh.filter(row=>removedMatchIds.has(row.matchId)||settled(row)).map(row=>row.matchId);
    const rows=(full?fresh:mergeArchiveRows(cache.rows,fresh)).filter(row=>!removedMatchIds.has(row.matchId)&&!settled(row));
    writeArchiveCache(localStorage,archiveRoomId,{rows,fullAt:full?now:cache.fullAt});
    archivedHistory=rows.map(decodeArchivedMatch);
    if(isHost&&staleIds.length)void deleteArchivedMatches(staleIds).catch(error=>console.warn('封存戰績刪除失敗',error));
    const merged=unsettledRows(mergeMatchHistory(state.history,archivedHistory,removedMatchIds),state.statsLedger,historyMonth);
    if(merged.length!==state.history.length||merged.some((row,index)=>row.matchId!==state.history[index]?.matchId)){
      applying=true;state.history=merged;applying=false;renderHistory();renderStats();renderDashboard();
    }
    achievementArchiveReady=true;checkBirthdayWish();checkAchievementUnlocks();
    if(isHost){await flushPendingArchives();await slimRoomHistoryIfNeeded();archiveUnsyncedHistory();await settleStatsIfDue()}
  }catch(error){console.warn('完整戰績讀取失敗，先使用房間內的最近場次',error)}
}
function statsSettlementCutoff(){return localMonthKey()}
async function settleStatsIfDue(){
  const cutoff=statsSettlementCutoff();
  if(!isHost||!roomRef||requestedAndroidRemote||!navigator.onLine||state.statsLedger.cutoff>=cutoff)return;
  if(roomWriteScheduled||pendingRoomWrites>0||readPendingArchives(localStorage,roomId).length)return;
  const settleRoomId=roomId,settleRoomRef=roomRef;
  try{
    const snaps=await getDocs(matchHistoryCollection());
    if(roomId!==settleRoomId)return;
    const archived=snaps.docs.map(item=>decodeArchivedMatch({matchId:item.id,...item.data()}));
    const rows=mergeMatchHistory(state.history,archived,removedMatchIds);
    const ledger=await runTransaction(db,async transaction=>{
      const snap=await transaction.get(settleRoomRef),data=snap.data()||{};
      const current=newerStatsLedger(state.statsLedger,decodeStatsLedger(data.statsLedger));
      const next=settleMatches(current,rows,cutoff,historyMonth,new Date().toISOString(),historyDate);
      const roomHistory=(Array.isArray(data.history)?data.history:[]).filter(row=>!isSettledMonth(next,historyMonth(row)));
      transaction.update(settleRoomRef,{statsLedger:encodeStatsLedger(next),history:roomHistory});
      return next;
    });
    if(roomId!==settleRoomId)return;
    state.statsLedger=newerStatsLedger(state.statsLedger,ledger);
    const keep=row=>!isSettledMonth(state.statsLedger,historyMonth(row));
    state.history=state.history.filter(keep);
    archivedHistory=archivedHistory.filter(keep);
    const cache=readArchiveCache(localStorage,roomId);
    if(cache)writeArchiveCache(localStorage,roomId,{rows:cache.rows.filter(keep),fullAt:cache.fullAt});
    renderHistory();renderStats();renderDashboard();
    const confirmed=decodeStatsLedger((await getDocFromServer(settleRoomRef)).data()?.statsLedger);
    if(roomId!==settleRoomId||confirmed.cutoff<state.statsLedger.cutoff)return;
    await deleteArchivedMatches(archived.filter(row=>isSettledMonth(confirmed,historyMonth(row))).map(row=>row.matchId));
  }catch(error){console.warn('戰績月結失敗，下次開啟時重試',error)}
}
async function deleteArchivedMatches(matchIds){
  const ids=[...new Set((matchIds||[]).filter(Boolean))];
  for(let index=0;index<ids.length;index+=400){
    const batch=writeBatch(db);
    for(const id of ids.slice(index,index+400))batch.delete(matchHistoryDoc(id));
    await batch.commit();
  }
}
function genderLiveFields(){
  return {
    genderGroupingEnabled:state.rules?.genderGroupingEnabled!==false,
    genderGroupingOffDate:String(state.rules?.genderGroupingOffDate||''),
    genderGroupingEpoch:Number(state.rules?.genderGroupingEpoch)||0,
    ...(state.rules?.genderGroupingCommandId?{genderGroupingCommandId:String(state.rules.genderGroupingCommandId)}:{})
  };
}
function liveScorePayload(){
  return{
    ...createLiveScoreData(state.match),
    ...genderLiveFields(),
    scorerGuard:{browser:browserDeviceId,version:BCM_VERSION,versionKey:versionSortKey(BCM_VERSION),device:scoreDeviceId},
    updatedAt:serverTimestamp()
  };
}
function liveScoreFallbackPayload(){const encoded=encodeState(state);return{match:encoded.match,liveScoreEnabled:true,liveScoreMatchKey:liveMatchKey(state.match),updatedAt:serverTimestamp()}}
function rememberLatestLiveMatch(){latestLiveMatch=structuredClone(state.match)}
async function initializeLiveScoreDocument(){
  if(requestedAndroidRemote||!isHost||!roomRef||!liveScoreRef||liveScoreMigrationStarted)return;
  liveScoreMigrationStarted=true;pendingLiveScoreWrites++;updateSyncBadge();rememberLatestLiveMatch();
  try{
    await Promise.all([
      setDoc(liveScoreRef,liveScorePayload(),{merge:true}),
      setDoc(roomRef,{liveScoreEnabled:true,liveScoreMatchKey:liveMatchKey(state.match),updatedAt:serverTimestamp()},{merge:true})
    ]);
    liveScoreAvailable=true;
  }catch(error){
    liveScoreAvailable=false;liveScoreReady=false;
    console.warn('即時比分初始化失敗，將繼續使用完整房間同步',error);
  }finally{
    pendingLiveScoreWrites=Math.max(0,pendingLiveScoreWrites-1);updateSyncBadge();
  }
}
function roomMatchFallbackSignature(){const match=state.match||{};return `${match.matchId||''}|${!!match.active}|${match.winner??''}|${!!match.startedAt}`}
// The room copy of the score only serves clients without the liveScore listener, so mid-rally points are batched
// instead of billing every viewer a second read per point.
function scheduleRoomMatchFallback(){
  if(roomMatchFallbackSignature()!==roomMatchFallbackKey)return flushRoomMatchFallback();
  if(!roomMatchFallbackTimer)roomMatchFallbackTimer=setTimeout(flushRoomMatchFallback,ROOM_MATCH_FALLBACK_MS);
}
function takeRoomMatchFallback(){
  clearTimeout(roomMatchFallbackTimer);roomMatchFallbackTimer=null;
  roomMatchFallbackKey=roomMatchFallbackSignature();
  return liveScoreFallbackPayload();
}
function flushRoomMatchFallback(){
  if(requestedAndroidRemote||!isHost||!roomRef){clearTimeout(roomMatchFallbackTimer);roomMatchFallbackTimer=null;return}
  setDoc(roomRef,takeRoomMatchFallback(),{merge:true}).catch(error=>console.warn('比分房間備援寫入失敗',error));
}
let weeklyPollRecovering=false,weeklyPollRecoverAt=0;
async function recoverWeeklyPollIfNeeded(){
  if(!roomId||weeklyPollRecovering||!pollNeedsWeeklyOpen(state.schedulePoll))return;
  if(Date.now()-weeklyPollRecoverAt<15000)return;
  weeklyPollRecovering=true;
  weeklyPollRecoverAt=Date.now();
  try{await pushApi('weekly-poll?recover=1')}catch{}
  finally{weeklyPollRecovering=false}
}
async function persistFullState(){
  if(requestedAndroidRemote)return;
  // A room write bumps updatedAt, so it must carry the batched score or readers comparing updatedAt see a stale match.
  const data=roomMatchFallbackTimer?{...payload(),...takeRoomMatchFallback()}:payload();
  const outgoingTubes=data.shuttleTubes;
  // A late full-room write must not roll a newer shuttle count back to zero.
  await runTransaction(db,async tx=>{
    const snap=await tx.get(roomRef);
    const next={...data};
    if(snap.exists()){
      const remote=snap.data()||{};
      const remoteTubes=remote.shuttleTubes;
      if(Array.isArray(remoteTubes))next.shuttleTubes=keepNewerShuttleUsage(remoteTubes,outgoingTubes).tubes;
      const cycle=weeklyPollCycleKey();
      if(pollHasWeeklyCycle(remote.schedulePoll,cycle)&&!pollHasWeeklyCycle(next.schedulePoll,cycle)){
        next.schedulePoll=remote.schedulePoll;
        if(Array.isArray(remote.pollHistory))next.pollHistory=remote.pollHistory;
      }
      next.deletedInboxIds=mergeDeletedInboxIds(remote.deletedInboxIds,next.deletedInboxIds);
      next.systemInbox=visibleSystemInbox(mergeSystemInbox(remote.systemInbox,next.systemInbox,appendOpeningBookingInbox(remote.systemInbox,remote.schedulePoll||state.schedulePoll,new Date().toISOString(),next.deletedInboxIds)),next.deletedInboxIds);
    }
    tx.set(roomRef,next,{merge:true});
  });
}
function saveSoon(delay=120){
  if(!isHost||applying||!roomRef)return;
  persistHostSnapshot();
  if(shouldSkipFullRoomSync({mode:currentSyncMode(),matchActive:!!state.match?.active,matchOpen:state.match?.winner==null}))return;
  clearTimeout(saveTimer);
  roomWriteScheduled=true;
  updateSyncBadge();
  saveTimer=setTimeout(()=>{
    roomWriteScheduled=false;
    pendingRoomWrites++;
    updateSyncBadge();
    const revision=hostSnapshotRevision;
    persistFullState().then(()=>{
      markHostSnapshotSynced(revision);
      pendingRoomWrites=Math.max(0,pendingRoomWrites-1);
      updateSyncBadge();
    }).catch(e=>{
      pendingRoomWrites=Math.max(0,pendingRoomWrites-1);
      setSync('同步失敗','error');
      setError(formatError(e));
    });
  },delay);
}
function persistMatchJournal(){
  if(requestedAndroidRemote||!isHost||!roomId)return;
  try{const entry=matchJournalEntry(state.match);if(entry)localStorage.setItem(matchJournalKey(roomId),JSON.stringify(entry));else localStorage.removeItem(matchJournalKey(roomId))}catch{}
}
let hostCloudAt=0,hostSnapshot=null,hostSnapshotRevision=0;
function persistHostSnapshot(){
  if(requestedAndroidRemote||!isHost||!roomId)return hostSnapshotRevision;
  hostSnapshot=hostSnapshotEntry({state:roomEncodedState(),base:{adminPinHash,hostToken},cloudAt:hostCloudAt});
  try{localStorage.setItem(hostSnapshotKey(roomId),JSON.stringify(hostSnapshot))}catch{}
  return ++hostSnapshotRevision;
}
function markHostSnapshotSynced(revision){
  if(!hostSnapshot||revision!==hostSnapshotRevision||!roomId)return;
  hostSnapshot.dirty=false;
  try{localStorage.setItem(hostSnapshotKey(roomId),JSON.stringify(hostSnapshot))}catch{}
}
function noteHostCloudSnapshot(snapshot){
  if(snapshot?.metadata?.fromCache||snapshot?.metadata?.hasPendingWrites)return;
  const at=timestampMillis(snapshot?.data?.()?.updatedAt);
  if(at>hostCloudAt)hostCloudAt=at;
}
function restoreJournaledMatch(){
  if(requestedAndroidRemote||!isHost||!roomId)return false;
  let entry=null;try{entry=JSON.parse(localStorage.getItem(matchJournalKey(roomId))||'null')}catch{}
  const restored=journaledMatchToRestore(entry,state.match,{deviceId:scoreDeviceId});
  if(!restored)return false;
  state.match={...restored,scorerDevice:scoreDeviceId};
  state.court=state.match.players.flat();state.nextCall=null;state.matchRollback=null;reconcileWaitingQueue(state.court);
  latestLiveMatch=structuredClone(state.match);liveScoreReady=true;
  scoreViewRequested=true;dismissedResultKey='';$('resultModal').classList.add('hidden');
  checkpointNewMatch();renderAll();
  return true;
}
function saveLiveScoreSoon(){
  if(requestedAndroidRemote||!isHost||applying||!roomRef)return;
  persistMatchJournal();
  clearTimeout(liveScoreSaveTimer);
  rememberLatestLiveMatch();liveScoreReady=true;liveScoreWriteScheduled=true;updateSyncBadge();
  liveScoreSaveTimer=setTimeout(async()=>{
    liveScoreWriteScheduled=false;pendingLiveScoreWrites++;updateSyncBadge();
    try{await persistLiveScoreState()}
    finally{
      pendingLiveScoreWrites=Math.max(0,pendingLiveScoreWrites-1);updateSyncBadge();
    }
  },35);
}
async function persistLiveScoreState(){
  if(requestedAndroidRemote)return;
  rememberLatestLiveMatch();liveScoreReady=true;
  const livePayload=liveScorePayload(),fallbackPayload=liveScoreFallbackPayload();
  try{
    if(!liveScoreRef||!liveScoreAvailable)await setDoc(roomRef,fallbackPayload,{merge:true});
    else{
      await setDoc(liveScoreRef,livePayload,{merge:true});
      scheduleRoomMatchFallback();
    }
  }catch(error){
    if(state.match.matchId!==livePayload.match.matchId)return;
    // A newer page of this browser locked scoring; do not fall back to the room doc and undo it.
    if(error?.code==='permission-denied')return;
    liveScoreAvailable=false;
    console.warn('即時比分寫入失敗，改用相容比分同步',error);
    await setDoc(roomRef,fallbackPayload,{merge:true});
  }
}
async function saveNewMatchCheckpointNow(){
  if(requestedAndroidRemote||!isHost||!roomRef||!liveScoreRef)return;
  persistMatchJournal();const revision=persistHostSnapshot();
  clearTimeout(saveTimer);saveTimer=null;roomWriteScheduled=false;
  clearTimeout(liveScoreSaveTimer);liveScoreSaveTimer=null;liveScoreWriteScheduled=false;
  rememberLatestLiveMatch();liveScoreReady=true;
  const checkpoint=createMatchCheckpointData(state.match),batch=writeBatch(db);
  clearTimeout(roomMatchFallbackTimer);roomMatchFallbackTimer=null;roomMatchFallbackKey=roomMatchFallbackSignature();
  // Must include scorerGuard; a merge without it keeps the old guard but can demote match.scorerDevice and hit rules.
  batch.set(liveScoreRef,liveScorePayload(),{merge:true});
  batch.set(roomRef,{court:state.court,nextCall:state.nextCall,waitingQueue:state.waitingQueue,queueDraftChosen:state.queueDraftChosen,priority:state.priority,lastLoserReplayPlayerId:state.lastLoserReplayPlayerId,attendance:state.attendance,lineupRevision:Number(state.lineupRevision)||0,...checkpoint.room},{merge:true});
  pendingLiveScoreWrites++;updateSyncBadge();
  try{
    await batch.commit();
    markHostSnapshotSynced(revision);
    if(checkpointMissedOfficialStart(checkpoint.liveScore.match,state.match))await persistLiveScoreState();
  }
  catch(error){setSync('比分同步失敗','error');setError(formatError(error));throw error}
  finally{pendingLiveScoreWrites=Math.max(0,pendingLiveScoreWrites-1);updateSyncBadge()}
}
function checkpointNewMatch(){syncLocalLinkOwner();void saveNewMatchCheckpointNow().catch(error=>console.warn('比賽切換同步失敗',error))}
// The lineup transaction reads the room doc, so any room write still in flight makes its commit fail and retry.
async function persistLineupAfterRoomWrites(){
  if(liveScoreSaveTimer)await saveLiveScoreNow().catch(()=>{});
  if(roomMatchFallbackTimer&&roomRef)await setDoc(roomRef,takeRoomMatchFallback(),{merge:true}).catch(()=>{});
  await Promise.race([waitForPendingWrites(db).catch(()=>{}),wait(5000)]);
  await persistLineupNow();
}
async function syncFinishedMatchNow(matchId='',{lineup=false}={}){
  if(!isHost||!roomRef||!matchId){if(lineup)await persistLineupNow();return}
  let lineupPending=lineup;
  try{
    setSync('賽後同步中','pending');
    await slimRoomHistoryIfNeeded();
    await saveNow();
    if(lineupPending){lineupPending=false;await persistLineupAfterRoomWrites()}
    archiveUnsyncedHistory();
    await createCloudBackup('auto',{id:`auto_${matchId}`,replace:true,silent:true,system:true});
    setSync('已同步','online');
    await refreshVisibleBackups();
  }catch(error){
    setSync('賽後同步失敗','error');
    setError(formatError(error));
    console.warn('賽後自動同步失敗',error);
  }finally{
    if(lineupPending)await persistLineupNow();
  }
}
function adoptRestoredState(data){
  const nextEpoch=nextMatchEpoch(state.match),previousDeleted=state.deletedMatchIds,previousLedger=state.statsLedger;
  state=cleanState(data);
  state.statsLedger=newerStatsLedger(state.statsLedger,previousLedger);
  state.history=unsettledRows(state.history,state.statsLedger,historyMonth);
  const restoredIds=new Set(state.history.map(row=>row.matchId).filter(Boolean));
  restoredIds.forEach(id=>removedMatchIds.delete(id));
  state.deletedMatchIds=mergeDeletedMatchIds(previousDeleted,state.deletedMatchIds).filter(id=>!restoredIds.has(id));
  state.match.syncEpoch=Math.max(nextEpoch,nextMatchEpoch(state.match));
  rememberLatestLiveMatch();liveScoreReady=true;
}
async function saveLiveScoreNow(){
  if(!isHost||applying||!roomRef)return;
  clearTimeout(liveScoreSaveTimer);liveScoreSaveTimer=null;liveScoreWriteScheduled=false;
  pendingLiveScoreWrites++;updateSyncBadge();
  try{await persistLiveScoreState()}
  finally{pendingLiveScoreWrites=Math.max(0,pendingLiveScoreWrites-1);updateSyncBadge()}
}
async function saveNow(){
  if(!isHost||applying||!roomRef)throw new Error('只有管理員可以發布球局。');
  const revision=persistHostSnapshot();
  clearTimeout(saveTimer);saveTimer=null;roomWriteScheduled=false;
  pendingRoomWrites++;updateSyncBadge();
  try{
    await persistFullState();
    markHostSnapshotSynced(revision);
  }catch(error){
    setSync('同步失敗','error');setError(formatError(error));throw error;
  }finally{
    pendingRoomWrites=Math.max(0,pendingRoomWrites-1);updateSyncBadge();
  }
}
function page(n){
  if(n===3&&!isHost)n=0;
  if(n!==6)pollDraft=null;
  all('.page').forEach(x=>x.classList.add('hidden'));$('page'+n).classList.remove('hidden');
  all('.tab').forEach(x=>x.classList.toggle('active',+x.dataset.page===n));
  if(n===0)renderDashboard();
  if(n===4)renderStats();
  if(n===5)renderHistory();
  if(n===6){markPollSeen();renderPoll()}
  if(n===7)loadBackups();
  if(n===8){
    renderChat();markChatSeen();chatRefreshNow?.();
    syncChatKeyboardViewport();scrollChatToLatest();
  }else{syncChatKeyboardViewport();requestAnimationFrame(()=>window.scrollTo(0,0))}
}
function renderRoster(){
  const box=$('roster'),q=($('playerSearch')?.value||'').trim().toLowerCase(),sort=$('playerSort')?.value||'favorite';
  let rows=state.roster.filter(p=>[p.name,playerRacketSearchText(p),p.note].some(v=>String(v||'').toLowerCase().includes(q)));
  const ownId=ownedPlayerId();
  rows.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='games'?playerStats(b.id).games-playerStats(a.id).games:(Number(b.id===ownId)-Number(a.id===ownId)||Number(b.favorite)-Number(a.favorite)||a.name.localeCompare(b.name)));
    const card=p=>{
    const st=playerStats(p.id),status=playerStatus(p.id),rackets=normalizePlayerRackets(p),expanded=expandedPlayerNotes.has(p.id),birthdayMonth=isBirthdayMonth(p);
    return `<div class="person card2 ${p.favorite?'favorite':''} ${status.kind||''} ${birthdayMonth?'birthday-player-card':''}" data-edit="${p.id}" role="button" tabindex="0">${birthdayMonth?'<span class="birthday-party-decor" aria-hidden="true"><span>🎈</span><span>🎂</span><span>🎊</span><span>🎀</span><span>🎈</span></span>':''}<button type="button" class="favorite-star" data-fav="${p.id}" title="收藏" aria-pressed="${p.favorite?'true':'false'}">${p.favorite?'⭐':'☆'}</button>${avatar(p.id)}<span class="person-info"><span class="name">${esc(p.name)}</span><span class="person-meta"><span class="mini-tag stats" title="歷史累計">${st.wins}勝／${st.games}場</span>${birthdayMonth?'<span class="mini-tag birthday-month">本月壽星</span>':''}<span class="status-mini">${esc(status.label)}</span>${status.hot?`<span class="status-mini hot">${esc(status.hot)}</span>`:''}</span><span class="racket-lines">${rackets.length?rackets.map(racket=>`<span class="racket-line" title="${esc(formatPlayerRacket(racket))}">🏸 ${esc(formatPlayerRacket(racket))}</span>`).join(''):'<span class="racket-line">🏸 尚未登錄球拍</span>'}</span>${p.note?`<span class="person-note ${expanded?'expanded':''}" data-note-toggle="${p.id}" role="button" aria-expanded="${expanded}"><span class="person-note-text">📝 ${esc(p.note)}</span><span class="person-note-toggle">${expanded?'▲ 收合':'▼ 展開'}</span></span>`:''}</span></div>`;
  };

  box.innerHTML=`<div class="grid roster">${rows.map(card).join('')||`<p class="sub roster-empty">${q?'沒有符合搜尋條件的球員。':'目前尚無球員。'}</p>`}</div>`;
  all('[data-edit]').forEach(card=>{const open=()=>openEdit(card.dataset.edit);card.onclick=e=>{if(e.target.closest('[data-fav],[data-note-toggle]'))return;open()};card.onkeydown=e=>{if(e.target!==card||(e.key!=='Enter'&&e.key!==' '))return;e.preventDefault();open()}});
  all('[data-fav]').forEach(button=>button.onclick=async e=>{e.preventDefault();e.stopPropagation();const p=player(button.dataset.fav);if(!p)return;const before=!!p.favorite;p.favorite=!before;renderRoster();try{await saveSelfPlayer({id:p.id,favorite:p.favorite})}catch(err){p.favorite=before;renderRoster();alert('收藏更新失敗：'+formatError(err))}});
  all('[data-note-toggle]').forEach(n=>n.onclick=e=>{e.preventDefault();e.stopPropagation();const id=n.dataset.noteToggle;if(expandedPlayerNotes.has(id))expandedPlayerNotes.delete(id);else expandedPlayerNotes.add(id);renderRoster()});
}
function uniqueIds(ids){return [...new Set((ids||[]).filter(Boolean))]}
function currentCourtIds(){const live=state.match?.active?state.match.players?.flat?.()||[]:state.court||[];return uniqueIds(live)}
function selectablePlayerIds(){return state.attendance}
function currentMatchFormat(){return normalizeMatchFormat(state.match?.active?state.match.format:state.matchFormat)}
function currentPlayerCount(){return matchPlayerCount(currentMatchFormat())}
function reconcileWaitingQueue(excludeIds=currentCourtIds()){
  const exclude=new Set(excludeIds||[]),eligible=selectablePlayerIds().filter(id=>!exclude.has(id));
  const preferred=eligible.includes(state.priority)?[state.priority]:[];
  const kept=uniqueIds([...preferred,...state.waitingQueue]).filter(id=>eligible.includes(id));
  const missing=eligible.filter(id=>!kept.includes(id));
  state.waitingQueue=[...kept,...missing];
  state.priority=state.waitingQueue[0]||null;
}
function projectedQueueForLineup(vals){
  const selected=new Set((vals||[]).filter(Boolean));
  const eligible=selectablePlayerIds();
  const ordered=uniqueIds([...(state.queueDraftChosen||[]),state.priority,...(state.waitingQueue||[])]).filter(id=>eligible.includes(id)&&!selected.has(id));
  for(const id of eligible)if(!selected.has(id)&&!ordered.includes(id))ordered.push(id);
  return ordered;
}
function queueLabel(index,total){if(total%2===1&&index===0)return'⭐ 單人優先';return `候場第 ${Math.floor(index/2)+1} 組`}
function applyAttendanceUpdate(next){
  state.attendance=next.attendance;
  state.court=next.court;
  state.waitingQueue=next.waitingQueue;
  state.queueDraftChosen=next.queueDraftChosen;
  state.priority=next.priority;
  state.nextCall=next.nextCall;
  state.lastLoserReplayPlayerId=next.lastLoserReplayPlayerId;
  if(Number.isFinite(Number(next.lineupRevision)))state.lineupRevision=Number(next.lineupRevision);
}
function bumpLineupRevision(){
  state.lineupRevision=Math.max(Date.now(),(Number(state.lineupRevision)||0)+1);
}
function keepNewerLineup(next){
  for(const key of['attendance','court','nextCall','waitingQueue','queueDraftChosen','priority','lastLoserReplayPlayerId'])next[key]=structuredClone(state[key]);
  next.lineupRevision=state.lineupRevision;
}
function lineupPayload(){
  return{
    attendance:Array.isArray(state.attendance)?state.attendance:[],
    court:Array.isArray(state.court)?state.court:[],
    waitingQueue:Array.isArray(state.waitingQueue)?state.waitingQueue:[],
    queueDraftChosen:Array.isArray(state.queueDraftChosen)?state.queueDraftChosen:[],
    priority:state.priority||null,
    lastLoserReplayPlayerId:state.lastLoserReplayPlayerId||null,
    nextCall:state.nextCall&&Array.isArray(state.nextCall.players)?{players:state.nextCall.players.filter(Boolean).slice(0,4),createdAt:state.nextCall.createdAt||''}:null,
    lineupRevision:Number(state.lineupRevision)||0,
    updatedAt:serverTimestamp()
  };
}
async function persistLineupNow(){
  if(requestedAndroidRemote||!isHost||!roomRef)return;
  const snapshotRevision=persistHostSnapshot();
  const revision=Number(state.lineupRevision)||0,payload=lineupPayload();
  pendingRoomWrites++;updateSyncBadge();
  try{
    await runTransaction(db,async tx=>{
      const snap=await tx.get(roomRef);
      const remoteRevision=Number(snap.exists()?snap.data()?.lineupRevision:0)||0;
      if(remoteRevision>revision)return;
      tx.set(roomRef,payload,{merge:true});
    });
    markHostSnapshotSynced(snapshotRevision);
  }catch(error){
    setSync('同步失敗','error');
    setError(formatError(error));
  }finally{
    pendingRoomWrites=Math.max(0,pendingRoomWrites-1);
    updateSyncBadge();
  }
}
async function toggleAttendance(id){
  const attending=!state.attendance.includes(id);
  if(isHost){
    applyAttendanceUpdate(updateAttendanceState(state,id,attending));
    renderAll();void persistLineupNow();saveSoon();return;
  }
  if(ownedPlayerId()!==id)return alert('觀看模式只能切換自己認領球員的出席狀態。');
  const clicked=all('[data-att]').find(button=>button.dataset.att===id);
  if(clicked)clicked.disabled=true;
  try{
    const next=await runTransaction(db,async tx=>{
      const snapshot=await tx.get(roomRef);
      if(!snapshot.exists())throw new Error('球局不存在。');
      const remote=decodeState(snapshot.data()),claimed=remote.roster.find(item=>item.id===id&&playerOwnerHashes(item).includes(selfHash));
      if(!claimed)throw new Error('認領身分尚未同步完成，請重新整理後再試。');
      const updated=updateAttendanceState(remote,id,attending);
      tx.update(roomRef,{...updated,updatedAt:serverTimestamp()});
      return updated;
    });
    applyAttendanceUpdate(next);renderAll();setSync('已同步','online');
  }catch(error){
    setSync('同步失敗','error');
    alert(`出席狀態更新失敗：${formatError(error)}`);
    renderAttendance();
  }
}
function renderAttendance(){
  const box=$('attendance'),own=ownedPlayerId(),hint=$('attendanceHint');
  if(hint)hint.textContent=isHost?'點選今天到場的球員。':own?'你可以點選自己的球員卡，切換「已出席／已退席」。':'請先到「球員」認領自己，才能切換自己的出席狀態。';
  box.innerHTML=state.roster.map(p=>{
    const selected=state.attendance.includes(p.id),mine=p.id===own,locked=!isHost&&!mine;
    return `<button type="button" class="person ${selected?'selected':''} ${mine?'attendance-mine':''} ${locked?'attendance-locked':''}" data-att="${p.id}" aria-pressed="${selected}" ${locked?'disabled':''}>${avatar(p.id)}<span class="person-info"><span class="name">${esc(p.name)}</span>${!isHost&&mine?`<span class="attendance-self-state">${selected?'點一下即可退席':'點一下設為出席'}</span>`:''}</span></button>`;
  }).join('')||'<p class="sub">請先建立球員。</p>';
  all('[data-att]').forEach(button=>button.onclick=()=>toggleAttendance(button.dataset.att));
}
function options(selected=''){return `<option value="">請選擇</option>`+selectablePlayerIds().map(id=>`<option value="${id}" ${id===selected?'selected':''}>${esc(pname(id))}</option>`).join('')}
function setMatchFormat(format){
  if(!isHost)return;
  const previous=normalizeMatchFormat(state.matchFormat),next=normalizeMatchFormat(format);
  if(previous===next)return;
  const disposition=formatSwitchDisposition({match:state.match,scoreViewRequested});
  if(disposition==='blocked')return alert('請先離開比分畫面，再切換模式。');
  if(disposition==='confirm'&&!confirm('切換模式會放棄目前未完成的比分，且不計入比賽紀錄。確定切換？'))return;
  const abandoned=!!state.match.active&&state.match.winner===null;
  if(abandoned){state.match={...initialState().match,format:next,syncEpoch:nextMatchEpoch(state.match),scorerDevice:scoreDeviceId};state.matchRollback=null;dismissedResultKey=''}
  state.matchFormat=next;
  state.court=next===MATCH_FORMAT_SINGLES?(previous===MATCH_FORMAT_SINGLES?state.court.slice(0,2):[state.court[0],state.court[2]].filter(Boolean)):state.court.slice(0,2);
  state.nextCall=null;state.queueDraftChosen=[];reconcileWaitingQueue(state.court);bumpLineupRevision();renderAll();void persistLineupNow();saveSoon();
  if(abandoned)checkpointNewMatch();
}
function renderCourt(){
  const singles=normalizeMatchFormat(state.matchFormat)===MATCH_FORMAT_SINGLES,map=singles?[0,null,1,null]:[0,1,2,3];
  $('courtLayout').classList.toggle('singles-layout',singles);$('formatDoubles').classList.toggle('active',!singles);$('formatSingles').classList.toggle('active',singles);$('formatDoubles').setAttribute('aria-pressed',singles?'false':'true');$('formatSingles').setAttribute('aria-pressed',singles?'true':'false');
  $('goCourt').textContent=singles?'安排場上兩人':'安排場上四人';$('randomCourt').textContent=singles?'完全隨機兩人':'完全隨機四人';
  for(let i=0;i<4;i++){const s=$('p'+i),stateIndex=map[i],value=stateIndex===null?'':state.court[stateIndex]||'';s.innerHTML=options(value);s.value=value;s.onchange=()=>{if(!isHost||stateIndex===null)return;state.court[stateIndex]=s.value;state.court=state.court.filter(Boolean);if(!singles&&state.court.length===4){const safe=teammateSafeLineup(state.court);if(safe.join('|')!==state.court.join('|')){state.court=safe;renderCourt()}}reconcileWaitingQueue(state.court);bumpLineupRevision();renderWaiting();void persistLineupNow();saveSoon()}}
  $('target').value=state.rules.target;$('cap').value=state.rules.cap;$('deuce').value=state.rules.deuce?'1':'0';updateGenderGroupingToggle();$('regroupCourt').classList.toggle('hidden',singles||uniqueIds(state.court.filter(Boolean)).length!==4||matchInProgress(state.match));renderWaiting()
}
function renderWaiting(){const expected=matchPlayerCount(state.match?.active?state.match.format:state.matchFormat),scheduled=state.match?.active&&state.match.winner!==null&&state.nextCall?.players?.length===expected?state.nextCall.players:state.court,used=scheduled.filter(Boolean),eligible=selectablePlayerIds().filter(id=>!used.includes(id)),preferred=eligible.includes(state.priority)?[state.priority]:[];const ordered=uniqueIds([...preferred,...state.waitingQueue]).filter(id=>eligible.includes(id));for(const id of eligible)if(!ordered.includes(id))ordered.push(id);state.waitingQueue=ordered;state.priority=ordered[0]||null;$('waiting').innerHTML=ordered.map((id,i)=>`<span class="chip ${i===0?'priority':''}">${esc(queueLabel(i,ordered.length))} · ${esc(pname(id))}</span>`).join('')||'<span class="sub">目前沒有候場球員</span>'}
function winFor(sc){const {target,cap,deuce}=state.rules;for(let t=0;t<2;t++){const o=1-t;if(!deuce&&sc[t]>=target)return t;if(deuce&&sc[t]>=target&&sc[t]-sc[o]>=2)return t;if(deuce&&sc[t]>=cap)return t}return null}
function reopenRecordedMatch(){
  const matchId=state.match?.matchId,result=reopenFinishedMatchState(state,matchId);
  if(!result.reopened)return false;
  state.history=result.history;state.waitingQueue=result.waitingQueue;state.queueDraftChosen=result.queueDraftChosen;state.priority=result.priority;state.nextCall=result.nextCall;state.court=result.court;state.lastLoserReplayPlayerId=result.lastLoserReplayPlayerId;state.matchRollback=null;
  dismissedResultKey='';$('resultModal').classList.add('hidden');
  clearTimeout(matchAutoBackupTimer);matchAutoBackupTimer=null;
  if(isHost&&roomId&&matchId)void deleteDoc(backupDocRef(`auto_${matchId}`)).catch(error=>console.warn('撤回比賽時移除舊自動備份失敗',error));
  unarchiveReopenedMatch(matchId);
  return true;
}
function replay(){
  const m=state.match,reopened=m.winner!==null?reopenRecordedMatch():false;
  m.syncEpoch=Math.max(Date.now(),(Number(m.syncEpoch)||0)+1);
  const singles=normalizeMatchFormat(m.format)===MATCH_FORMAT_SINGLES;
  m.scores=[0,0];m.serving=0;m.positions=singles?[[0],[0]]:[[0,1],[0,1]];m.winner=null;
  for(const t of m.rallies){if(m.winner!==null)break;const same=m.serving===t;m.scores[t]++;if(same&&!singles)m.positions[t].reverse();else if(!same)m.serving=t;m.winner=winFor(m.scores)}
  renderScore();
  if(m.winner!==null){finishMatch();return}
  saveLiveScoreSoon();if(currentSyncMode()==='full')saveSoon(reopened?180:80)
}
function gamePoint(){const m=state.match;if(m.winner!==null)return false;for(let t=0;t<2;t++){const test=[...m.scores];test[t]++;if(winFor(test)===t)return true}return false}
function currentResultKey(){const m=state.match;if(m.winner===null)return'';return m.matchId||[m.winner,(m.scores||[]).join('-'),...(m.players||[]).flat()].join('|')}
function setServingPlayer(team,playerIndex){const m=state.match;if(!isHost||!m.active||m.winner!==null)return;m.serving=team;if(normalizeMatchFormat(m.format)!==MATCH_FORMAT_SINGLES){const serverSide=m.scores[team]%2===0?1:0;const positions=m.positions[team]||[0,1];const currentSide=positions.indexOf(playerIndex);if(currentSide!==serverSide&&currentSide>=0){const other=positions[serverSide];positions[serverSide]=playerIndex;positions[currentSide]=other;m.positions[team]=positions}}renderScore();saveLiveScoreSoon()}
const hasNativeWakeLock=()=>!!navigator.wakeLock?.request;
const APP_WAKE_LOCK_KEY='bcmWakeLockEnabledV1';
let appWakeLockWanted=localStorage.getItem(APP_WAKE_LOCK_KEY)!=='0';
let appWakeLock=null,appWakeLockRequest=null,appWakeLockRetryTimer=null,appWakeLockLastError='';
let appWakeLockNeedsGesture=true,appWakeLockGranted=false,appWakeLockGeneration=0,lastWakeLockGestureAt=0;
function nativeWakeLockActive(){return !!appWakeLock&&!appWakeLock.released}
function appWakeLockProtected(){return wakeLockControlIsActive({nativeActive:nativeWakeLockActive()})}
function describeWakeLockError(error){
  if(error?.name==='NotAllowedError')return'請點一下畫面。';
  if(error?.name==='NotSupportedError')return'此裝置不支援螢幕恆亮。';
  return'請再點一次。';
}
function renderAppWakeLockStatus(){
  const button=$('wakeLockBtn'),feedback=$('wakeLockFeedback');
  if(!button)return;
  const nativeSupported=hasNativeWakeLock(),nativeActive=nativeWakeLockActive();
  const active=appWakeLockWanted&&appWakeLockProtected(),pending=appWakeLockWanted&&!!appWakeLockRequest;
  button.setAttribute('aria-pressed',active?'true':'false');
  button.setAttribute('aria-busy',pending?'true':'false');
  button.textContent=!appWakeLockWanted?'🌙 恆亮已關閉（點擊開啟）':!nativeSupported?'🚫 此裝置不支援原生恆亮（點擊關閉）':nativeActive?'☀️ 恆亮已開啟（點擊關閉）':pending?'☀️ 正在啟用恆亮…':appWakeLockNeedsGesture?'☀️ 恆亮待啟用（點一下畫面）':'⚠️ 恆亮未成功（點擊重試）';
  button.title=!appWakeLockWanted?'點擊開啟螢幕恆亮':active?'點擊關閉螢幕恆亮':'點擊重新啟用螢幕恆亮';
  if(feedback){
    feedback.className=`wake-lock-feedback ${appWakeLockProtected()?'success':appWakeLockWanted&&(!nativeSupported||appWakeLockLastError)?'error':pending?'pending':''}`;
    feedback.textContent=!appWakeLockWanted?'已關閉，將依系統設定熄屏。':!nativeSupported?'此開啟方式不支援螢幕恆亮。':nativeActive?'已確認螢幕恆亮。':appWakeLockLastError?`尚未啟用：${appWakeLockLastError}`:appWakeLockNeedsGesture?'請點一下畫面。':pending?'正在啟用恆亮…':'尚未啟用。';
  }
}
function scheduleAppWakeLockRetry(delay=1200){
  clearTimeout(appWakeLockRetryTimer);
  if(document.hidden||!appWakeLockWanted)return;
  appWakeLockRetryTimer=setTimeout(()=>{appWakeLockRetryTimer=null;void syncAppWakeLock()},delay);
}
async function releaseAppWakeLock(){
  clearTimeout(appWakeLockRetryTimer);
  appWakeLockRetryTimer=null;
  const lock=appWakeLock;
  appWakeLock=null;
  if(lock&&!lock.released){try{await lock.release()}catch{}}
  renderAppWakeLockStatus();
}
async function syncAppWakeLock(userActivated=false){
  if(!appWakeLockWanted){await releaseAppWakeLock();return}
  if(document.hidden){await releaseAppWakeLock();return}
  if(nativeWakeLockActive()){
    renderAppWakeLockStatus();
    return
  }
  if(!shouldRequestNativeWakeLock({wanted:appWakeLockWanted,hidden:document.hidden,nativeSupported:hasNativeWakeLock(),nativeActive:false,requestPending:!!appWakeLockRequest,userActivated,previouslyGranted:appWakeLockGranted})){
    if(!hasNativeWakeLock()){appWakeLockNeedsGesture=false;appWakeLockLastError=''}
    renderAppWakeLockStatus();
    return;
  }
  // iPhone Safari grants screen wake lock from a trusted click, not pointerdown.
  // The fast-tap helper also emits an untrusted click; that one must not replace this request.
  const request=navigator.wakeLock.request('screen');
  const generation=++appWakeLockGeneration;
  appWakeLockRequest=request;
  renderAppWakeLockStatus();
  try{
    const lock=await request;
    if(generation!==appWakeLockGeneration){await lock.release();return}
    if(document.hidden||!appWakeLockWanted){await lock.release();return}
    appWakeLock=lock;
    appWakeLockGranted=true;
    appWakeLockLastError='';
    appWakeLockNeedsGesture=false;
    lock.addEventListener('release',()=>{
      if(appWakeLock===lock)appWakeLock=null;
      renderAppWakeLockStatus();
      scheduleAppWakeLockRetry();
    },{once:true});
  }catch(error){
    if(generation!==appWakeLockGeneration||nativeWakeLockActive())return;
    appWakeLockLastError=describeWakeLockError(error);
    appWakeLockNeedsGesture=true;
    if(appWakeLockGranted)scheduleAppWakeLockRetry(5000);
    if(userActivated&&error?.name!=='NotAllowedError')console.warn('無法保持 App 螢幕亮起',error)
  }
  finally{if(appWakeLockRequest===request)appWakeLockRequest=null;renderAppWakeLockStatus()}
}
document.addEventListener('visibilitychange',()=>{void syncAppWakeLock()});
function resumeWakeLockFromGesture(event){
  if(event?.isTrusted===false)return;
  const now=performance.now();
  if(now-lastWakeLockGestureAt<800)return;
  lastWakeLockGestureAt=now;
  void syncAppWakeLock(true);
}
document.addEventListener('click',resumeWakeLockFromGesture,{capture:true,passive:true});
document.addEventListener('keydown',resumeWakeLockFromGesture,{capture:true});
window.addEventListener('focus',()=>scheduleAppWakeLockRetry(100));
window.addEventListener('pageshow',()=>scheduleAppWakeLockRetry(100));
window.addEventListener('pagehide',()=>{void releaseAppWakeLock()});
$('wakeLockBtn').onclick=async()=>{
  const intent=wakeLockButtonIntent({wanted:appWakeLockWanted,active:appWakeLockProtected(),supported:hasNativeWakeLock()});
  if(intent==='retry'){
    appWakeLockLastError='';
    if(!appWakeLockRequest)await syncAppWakeLock(true);
    renderAppWakeLockStatus();
    return;
  }
  appWakeLockWanted=intent==='enable';
  localStorage.setItem(APP_WAKE_LOCK_KEY,appWakeLockWanted?'1':'0');
  appWakeLockLastError='';
  renderAppWakeLockStatus();
  if(appWakeLockWanted)await syncAppWakeLock(true);else await releaseAppWakeLock();
  renderAppWakeLockStatus();
};
setInterval(()=>{
  const shouldRetryNative=shouldRequestNativeWakeLock({wanted:appWakeLockWanted,hidden:document.hidden,nativeSupported:hasNativeWakeLock(),nativeActive:nativeWakeLockActive(),requestPending:!!appWakeLockRequest,previouslyGranted:appWakeLockGranted});
  if(shouldRetryNative)void syncAppWakeLock();
},5000);
renderAppWakeLockStatus();
function nextSelectIndices(format){return normalizeMatchFormat(format)===MATCH_FORMAT_SINGLES?[0,2]:[0,1,2,3]}
function selectedNextLineup(format=state.match.format){return nextSelectIndices(format).map(index=>$('n'+index).value).filter(Boolean)}
function renderNextLineup(players,format=state.match.format){
  const singles=normalizeMatchFormat(format)===MATCH_FORMAT_SINGLES,indices=nextSelectIndices(format);
  $('nextMatchLayout').classList.toggle('singles-layout',singles);
  for(let i=0;i<4;i++){const select=$('n'+i),position=indices.indexOf(i),value=position<0?'':players[position]||'';select.innerHTML=options(value);select.value=value;select.onchange=updatePriority}
}
function renderFinishedMatchResult(){
  const m=state.match;
  const hasCurrentCall=!!m.matchId&&(state.matchRollback?.matchId===m.matchId||lastRoomSnapshotData?.match?.matchId===m.matchId);
  const singles=m.format==='singles',needed=singles?2:4,players=hasCurrentCall&&state.nextCall?.players?.length===needed?state.nextCall.players:m.players.flat(),indices=singles?[0,2]:[0,1,2,3];
  $('nextMatchLayout').classList.toggle('singles-layout',singles);
  for(let i=0;i<4;i++){const select=$('n'+i),position=indices.indexOf(i),value=position<0?'':players[position]||'';select.innerHTML=options(value);select.value=value;select.onchange=updatePriority}
  $('winnerTitle').textContent=winnerTitleText(m);
  $('finalScore').textContent=`${m.scores[0]}：${m.scores[1]}`;
  updateUseShuttleButtons();
}
function renderScore(){
  noteDisplayedMatch();
  const m=state.match;
  renderPracticeMatch();
  $('scoreView').classList.toggle('singles-match',normalizeMatchFormat(m.format)===MATCH_FORMAT_SINGLES);
  $('resultModal').classList.toggle('singles-result',normalizeMatchFormat(m.format)===MATCH_FORMAT_SINGLES);
  updateGenderGroupingToggle();
  $('scoreView').dataset.scoreFont=normalizeScoreFont(m.scoreFont);
  const scoreAEl=$('scoreA'),scoreBEl=$('scoreB');
  scoreAEl.textContent=m.scores[0];
  scoreBEl.textContent=m.scores[1];
  scoreAEl.classList.toggle('two-digit',m.scores[0]>=10);
  scoreBEl.classList.toggle('two-digit',m.scores[1]>=10);
  $('undo').disabled=!m.rallies.length;
  $('abandonMatch')?.classList.toggle('hidden',!(m.active&&m.winner===null&&isHost&&!requestedAndroidRemote));
  $('returnPreviousMatch')?.classList.toggle('hidden',!restorablePreviousMatch());
  const officialStartButton=$('officialStartScore');
  if(officialStartButton){
    const canStart=m.active&&m.winner===null&&!matchHasOfficiallyStarted(m)&&isHost&&!requestedAndroidRemote;
    officialStartButton.classList.toggle('hidden',!canStart);
    officialStartButton.disabled=!canStart;
  }

  const scoreNameClass=name=>{
    const cleanName=String(name||'').trim();
    if(cleanName==='Yoyo')return' score-name-yoyo';
    if(cleanName==='于萱Jr.'||cleanName==='于瑄Jr.')return' score-name-yuxuan-jr';
    return'';
  };
  const renderTeam=(t,box)=>{
    const ids=m.players[t]||[];
    const positions=m.positions[t]||[0,1];
    const serverSide=m.scores[t]%2===0?1:0;
    const singles=normalizeMatchFormat(m.format)===MATCH_FORMAT_SINGLES;
    const serverIndex=singles?0:(positions[serverSide]??0);
    // Team B faces Team A, so the same court side is the opposite row.
    const displaySides=singles?[0]:t===0?[0,1]:[1,0];
    box.innerHTML=displaySides.map(sideIndex=>{
      const i=singles?0:(positions[sideIndex]??sideIndex);
      const id=ids[i];
      const displayName=pname(id);
      const physicalSide=sideIndex===1?'右邊':'左邊';
      const serving=m.serving===t&&serverIndex===i&&m.winner===null;
      const nameClass=scoreNameClass(displayName);
      const positionLabel=singles&&serving?`<span class="court-position${nameClass}">${m.scores[t]%2===0?'右發球區':'左發球區'}</span>`:'';
      const positionSuffix=singles?'':`<span class="court-position-letter" aria-label="${physicalSide}">${sideIndex===0?'L':'R'}</span>`;
      return `<div class="court-name ${serving?'server':''}"><span class="score-player">${avatar(id,'score-large')}<span class="court-player-copy">${positionLabel}<span class="court-player-name${nameClass}">${esc(displayName)}${positionSuffix}</span></span></span></div>`;
    }).join('');
  };
  renderTeam(0,$('namesA'));
  renderTeam(1,$('namesB'));

  const serverButtons=$('serverButtons');
  if(serverButtons){
    serverButtons.innerHTML=[0,1].flatMap(t=>(m.players[t]||[]).map((id,i)=>{
      const serverSide=m.scores[t]%2===0?1:0;
      const serverIndex=m.positions[t]?.[serverSide]??0;
      const active=m.serving===t&&serverIndex===i&&m.winner===null;
      return `<button type="button" class="server-select-btn ${active?'active':''}" data-server-team="${t}" data-server-player="${i}">${t===0?'A':'B'} · ${esc(pname(id))}</button>`;
    })).join('');
    serverButtons.querySelectorAll('[data-server-player]').forEach(btn=>btn.onclick=()=>setServingPlayer(+btn.dataset.serverTeam,+btn.dataset.serverPlayer));
  }

  $('matchPoint').classList.toggle('hidden',!gamePoint());
  const side=m.scores[m.serving]%2===0?'右':'左';
  const sid=m.players[m.serving]?.[m.positions[m.serving]?.[m.scores[m.serving]%2===0?1:0]??0];
  const servingLabel=`${m.serving===0?'A隊':'B隊'} · ${pname(sid)} · ${side}發球區`;
  $('serveText').textContent=m.winner!==null?'比賽結束':servingLabel;
  // 比分畫面是否開啟只屬於這台裝置，另一位管理員登入或操作不會影響它。
  const scoreVisible=shouldShowScoreView({matchActive:m.active,isHost,androidRemote:requestedAndroidRemote,requested:scoreViewRequested});
  $('scoreView').classList.toggle('hidden',!scoreVisible);
  syncStatusBarColor();
  $('resumeScore')?.classList.toggle('hidden',!m.active||!isHost||requestedAndroidRemote||scoreVisible);
  updateUseShuttleButtons();
  const resultKey=currentResultKey();
  if(!isHost||requestedAndroidRemote||!scoreViewRequested){
    $('resultModal').classList.add('hidden');
  }else if(m.active&&m.winner!==null&&resultKey&&resultKey!==dismissedResultKey){
    renderFinishedMatchResult();
    $('resultModal').classList.remove('hidden');
  }else if(m.winner===null){
    $('resultModal').classList.add('hidden');
  }
}
function setMatchReplayFeedback(message='',kind=''){
  const feedback=$('matchReplayFeedback');
  if(!feedback)return;
  feedback.textContent=message;
  feedback.className=`match-replay-feedback ${kind}`.trim();
}
function renderMatchReplay(){
  const url=normalizeYouTubePlaylistUrl(state.matchReplayPlaylistUrl),title=normalizeMatchReplayTitle(state.matchReplayPlaylistTitle),card=$('matchReplayCard'),link=$('matchReplayLink'),input=$('matchReplayUrl'),titleInput=$('matchReplayTitle'),titleText=$('matchReplayTitleText'),clear=$('clearMatchReplay');
  card.classList.toggle('hidden',!url);
  link.href=url||'#';
  titleText.textContent=title||'比賽影片回放';
  if(document.activeElement!==input)input.value=url;
  if(document.activeElement!==titleInput)titleInput.value=title;
  clear.disabled=!url;
}
async function saveMatchReplayPlaylist(){
  if(!isHost)return;
  const input=$('matchReplayUrl'),titleInput=$('matchReplayTitle'),button=$('saveMatchReplay'),url=normalizeYouTubePlaylistUrl(input.value),title=normalizeMatchReplayTitle(titleInput.value);
  if(!url)return setMatchReplayFeedback('請貼上正確的 YouTube 播放清單網址。','error');
  const previous={title:state.matchReplayPlaylistTitle,url:state.matchReplayPlaylistUrl};
  button.disabled=true;setMatchReplayFeedback('正在同步播放清單…','pending');
  try{
    state.matchReplayPlaylistTitle=title;
    state.matchReplayPlaylistUrl=url;
    await saveNow();
    renderMatchReplay();
    setMatchReplayFeedback('播放清單已同步，所有球友都能在此開啟。','success');
  }catch(error){
    state.matchReplayPlaylistTitle=previous.title;
    state.matchReplayPlaylistUrl=previous.url;
    renderMatchReplay();
    setMatchReplayFeedback('儲存失敗：'+formatError(error),'error');
  }finally{
    button.disabled=false;
  }
}
async function clearMatchReplayPlaylist(){
  if(!isHost||!state.matchReplayPlaylistUrl)return;
  if(!confirm('確定移除比賽影片播放清單連結？'))return;
  const previous={title:state.matchReplayPlaylistTitle,url:state.matchReplayPlaylistUrl},button=$('clearMatchReplay');
  button.disabled=true;setMatchReplayFeedback('正在移除連結…','pending');
  try{
    state.matchReplayPlaylistTitle='';
    state.matchReplayPlaylistUrl='';
    await saveNow();
    renderMatchReplay();
    setMatchReplayFeedback('播放清單連結已移除。','success');
  }catch(error){
    state.matchReplayPlaylistTitle=previous.title;
    state.matchReplayPlaylistUrl=previous.url;
    renderMatchReplay();
    setMatchReplayFeedback('移除失敗：'+formatError(error),'error');
  }finally{
    button.disabled=!state.matchReplayPlaylistUrl;
  }
}
function cleanTimelineDates(value){return [...new Set((Array.isArray(value)?value:[]).map(item=>String(item||'')).filter(item=>/^\d{4}-\d{2}-\d{2}$/.test(item)))].slice(0,400)}
function historyDateLabel(dateKey){if(!/^\d{4}-\d{2}-\d{2}$/.test(dateKey))return dateKey;const d=new Date(`${dateKey}T12:00:00`);return `${d.getFullYear()} 年 ${d.getMonth()+1} 月 ${d.getDate()} 日（${'日一二三四五六'[d.getDay()]}）`}
function historyMonthLabel(monthKey){if(!/^\d{4}-\d{2}$/.test(monthKey))return monthKey;const [year,month]=monthKey.split('-');return `${year} 年 ${Number(month)} 月`}
function liveOfficialMatch(dateKey=''){
  const match=state.match;
  if(!match?.active||!match.startedAt||match.practice)return null;
  const started=new Date(match.startedAt);
  if(isNaN(started.getTime()))return null;
  const key=localDateKey(started);
  if(dateKey&&key!==dateKey)return null;
  return {matchId:match.matchId||'',startedAt:match.startedAt,endedAt:'',dateKey:key,teams:match.players,scores:match.scores||[0,0]};
}
function officialHistoryGroups(){return groupMatchHistoryByDate(state.history,historyDate).map(group=>({...group,matches:group.matches.filter(({match})=>!match.practice)})).filter(group=>group.matches.length)}
function renderHistory(){
  renderMatchReplay();
  const container=$('history'),openMonths=new Set(all('.history-month-group').filter(group=>group.open).map(group=>group.dataset.historyMonth)),openDates=new Set(all('.history-date-group').filter(group=>group.open).map(group=>group.dataset.historyDate));
  const live=liveOfficialMatch(),months=groupHistoryDatesByMonth(withLiveTimelineDate(officialHistoryGroups(),live));
  const renderDate=group=>{
    const open=openDates.has(group.dateKey);
    const countText=group.matches.length?`${group.matches.length} 場`:live?.dateKey===group.dateKey?'進行中':'0 場';
    const matches=group.matches.map(({match:h,index})=>`<div class="history-item"><div class="history-main"><strong><span class="match-format-badge">${historyFormat(h)===MATCH_FORMAT_SINGLES?'單打':'雙打'}</span>${esc((h.teams?.[0]||[]).map(pname).join('／'))} ${h.scores?.[0]??0}：${h.scores?.[1]??0} ${esc((h.teams?.[1]||[]).map(pname).join('／'))}</strong><div class="sub">${esc(h.time||'')}</div></div><div class="history-actions host-only"><button class="btn danger-outline" data-delete-history="${index}">刪除</button></div></div>`).join('');
    return `<details class="history-date-group" data-history-date="${esc(group.dateKey)}" ${open?'open':''}><summary><span>${esc(historyDateLabel(group.dateKey))}</span><span>${countText}</span></summary>${group.matches.length?`<div class="history-date-actions host-only"><button class="btn danger-outline" type="button" data-delete-history-date="${esc(group.dateKey)}">全部刪除</button></div>`:''}<div class="history-date-matches">${matches}</div></details>`;
  };
  container.innerHTML=months.map(month=>{
    const open=openMonths.has(month.monthKey),dates=month.dates.map(renderDate).join('');
    return `<details class="history-month-group" data-history-month="${esc(month.monthKey)}" ${open?'open':''}><summary><span>${esc(historyMonthLabel(month.monthKey))}</span><span>${month.dates.length} 次 · ${month.matchCount} 場</span></summary><div class="history-month-dates">${dates}</div></details>`;
  }).join('')||'<p class="sub">尚無比賽紀錄。</p>';
  all('[data-delete-history]').forEach(btn=>btn.onclick=()=>deleteHistoryRecord(+btn.dataset.deleteHistory));
  all('[data-delete-history-date]').forEach(btn=>btn.onclick=()=>deleteHistoryDate(btn.dataset.deleteHistoryDate));applyRole()
}
function forgetArchivedMatches(matchIds){
  const ids=new Set((matchIds||[]).filter(Boolean));if(!ids.size)return;
  ids.forEach(id=>removedMatchIds.add(id));state.deletedMatchIds=mergeDeletedMatchIds(state.deletedMatchIds,ids);
  archivedHistory=archivedHistory.filter(row=>!ids.has(row.matchId));
  const cache=readArchiveCache(localStorage,roomId);
  if(cache)writeArchiveCache(localStorage,roomId,{rows:cache.rows.filter(row=>!ids.has(row.matchId)),fullAt:cache.fullAt});
  writePendingArchives(localStorage,roomId,readPendingArchives(localStorage,roomId).filter(row=>!ids.has(row.matchId)));
}
// Lite sync skips room writes during an open match, so deletions must bypass saveSoon or a reload restores them.
function saveHistoryDeletion(){if(isHost&&roomRef)void saveNow().catch(()=>saveSoon())}
function saveGenderGrouping(attempt=0){
  if(!isHost||!roomRef||attempt>8)return;
  if(applying){setTimeout(()=>saveGenderGrouping(attempt+1),40);return}
  const commandId=String(state.rules.genderGroupingCommandId||'');
  const enabled=state.rules.genderGroupingEnabled!==false;
  const offDate=String(state.rules.genderGroupingOffDate||'');
  const epoch=Number(state.rules.genderGroupingEpoch)||0;
  persistHostSnapshot();
  if(liveScoreRef)setDoc(liveScoreRef,liveScorePayload(),{merge:true}).catch(()=>{});
  pendingRoomWrites++;updateSyncBadge();
  runTransaction(db,async tx=>{
    const snap=await tx.get(roomRef);
    const remote=snap.exists()&&snap.data()?.rules&&typeof snap.data().rules==='object'?{...snap.data().rules}:{};
    if(commandId&&remote.genderGroupingCommandId===commandId)return remote;
    const next={...remote,genderGroupingEnabled:enabled,genderGroupingOffDate:offDate,genderGroupingEpoch:epoch};
    if(commandId)next.genderGroupingCommandId=commandId;
    tx.set(roomRef,{rules:next,updatedAt:serverTimestamp()},{merge:true});
    return null;
  }).then(adopted=>{
    pendingRoomWrites=Math.max(0,pendingRoomWrites-1);updateSyncBadge();
    if(!adopted)return;
    state.rules.genderGroupingEnabled=adopted.genderGroupingEnabled!==false;
    state.rules.genderGroupingOffDate=String(adopted.genderGroupingOffDate||'');
    state.rules.genderGroupingEpoch=Number(adopted.genderGroupingEpoch)||0;
    if(adopted.genderGroupingCommandId)state.rules.genderGroupingCommandId=String(adopted.genderGroupingCommandId);
    updateGenderGroupingToggle();
  }).catch(()=>{
    pendingRoomWrites=Math.max(0,pendingRoomWrites-1);updateSyncBadge();
    setTimeout(()=>saveGenderGrouping(attempt+1),400);
  });
}
function deleteHistoryRecord(index){if(!isHost)return;const h=state.history[index];if(!h)return;const title=`${(h.teams?.[0]||[]).map(pname).join('／')} ${h.scores?.[0]??0}：${h.scores?.[1]??0} ${(h.teams?.[1]||[]).map(pname).join('／')}`;if(!confirm(`確定刪除這筆比賽紀錄？\n\n${title}\n${h.time||''}`))return;forgetArchivedMatches([h.matchId]);state.history.splice(index,1);renderAll();saveHistoryDeletion();if(roomId&&h.matchId)void deleteArchivedMatches([h.matchId]).catch(error=>console.warn('封存戰績刪除失敗',error))}
function deleteHistoryDate(dateKey){
  if(!isHost)return;
  const rows=(groupMatchHistoryByDate(state.history,historyDate).find(group=>group.dateKey===dateKey)?.matches||[]).map(item=>item.match);if(!rows.length)return;
  if(!confirm(`確定刪除 ${historyDateLabel(dateKey)} 全部 ${rows.filter(row=>!row.practice).length} 筆戰績？`))return;
  const ids=rows.map(row=>row.matchId).filter(Boolean);forgetArchivedMatches(ids);
  state.history=state.history.filter(h=>!rows.includes(h));renderAll();saveHistoryDeletion();
  if(roomId&&ids.length)void deleteArchivedMatches(ids).catch(error=>console.warn('封存戰績刪除失敗',error));
}
function clearAllHistory(){if(!isHost)return;const officialCount=scoredHistory().length;if(!officialCount)return alert('目前沒有比賽紀錄。');if(!confirm(`即將刪除全部 ${officialCount} 筆比賽紀錄。\n球員名單與目前比分不會被刪除。`))return;const text=prompt('為避免誤刪，請輸入「清空」：','');if(text!=='清空')return alert('輸入不正確，已取消清空。');const ids=state.history.map(row=>row.matchId).filter(Boolean);forgetArchivedMatches(ids);archivedHistory=[];writePendingArchives(localStorage,roomId,[]);state.history=[];renderAll();saveHistoryDeletion();if(roomId&&ids.length)void deleteArchivedMatches(ids).catch(error=>console.warn('封存戰績清空失敗',error));alert('全部比賽紀錄已清空。')}
function renderAll(){renderRoster();renderAttendance();renderCourt();renderHistory();renderScore();renderDashboard();renderStats();renderPoll();renderChat();if(!$('shuttleTubeModal')?.classList.contains('hidden'))renderShuttleTubeManager();applyRole();renderSystemInboxAccess();renderAndroidRemote()}
function winnerTitleText(m){return `${m.winner===0?'A隊':'B隊'}獲勝${m.practice?'（練習賽）':''}`}
function renderPracticeMatch(){$('practiceBadge')?.classList.toggle('hidden',!(state.match?.active&&state.match.practice))}
function startMatch({practice=false}={}){if(matchInProgress(state.match)&&!confirm('目前比賽進行中，確定放棄比分並重新開始？'))return;dismissedResultKey='';const format=normalizeMatchFormat(state.matchFormat),needed=matchPlayerCount(format),selected=state.court.filter(Boolean);if(selected.length!==needed||new Set(selected).size!==needed)return alert(`請選擇${needed===2?'兩':'四'}位不同球員。`);const ids=[...selected];state.court=[...ids];reconcileWaitingQueue(ids);state.queueDraftChosen=[];state.lastLoserReplayPlayerId=null;state.matchRollback=null;randomizeScoreThemeAtMatchStart(ids);rememberReplacedRemoteMatch();state.match={active:true,format,players:teamsForLineup(ids,format),scores:[0,0],rallies:[],serving:0,positions:format===MATCH_FORMAT_SINGLES?[[0],[0]]:[[0,1],[0,1]],winner:null,matchId:randomToken(),syncEpoch:nextMatchEpoch(state.match),scoreFont:randomScoreFont(state.match?.scoreFont),practice:!!practice,scorerDevice:scoreDeviceId,startedAt:''};scoreViewRequested=true;checkpointNewMatch();renderScore();renderDashboard();void enterScoreFullscreen()}
function finishMatch(){
  const m=state.match;if(!m.active||m.winner===null)return;
  const format=normalizeMatchFormat(m.format),needed=matchPlayerCount(format);
  m.matchId=m.matchId||randomToken();let lineup=[];
  const firstCompletion=!state.history.some(h=>h.matchId===m.matchId);
  if(firstCompletion){
    const now=new Date();
    state.matchRollback=createFinishedMatchRollback(state,m.matchId);
    state.history.push({matchId:m.matchId,time:now.toLocaleString('zh-TW'),startedAt:m.startedAt||'',endedAt:now.toISOString(),dateKey:localDateKey(now),monthKey:localMonthKey(now),format,teams:structuredClone(m.players),scores:[...m.scores],winner:m.winner,deficit:maxDeficit(m.rallies,m.winner),serveRuns:longestServeRuns({format,players:m.players,rallies:m.rallies}),...(m.practice?{practice:true}:{})});
    const winners=[...m.players[m.winner]],losers=[...m.players[1-m.winner]],previousCourt=m.players.flat();
    reconcileWaitingQueue(previousCourt);
    if(format===MATCH_FORMAT_SINGLES){
      const rotation=rotateSinglesAfterMatch({winner:winners[0],loser:losers[0],waitingQueue:state.waitingQueue,attendance:selectablePlayerIds()});
      lineup=m.winner===1?[...rotation.players].reverse():rotation.players;state.waitingQueue=rotation.waitingQueue;state.queueDraftChosen=lineup.filter(id=>!winners.includes(id)&&!losers.includes(id));state.priority=rotation.priority;state.lastLoserReplayPlayerId=null;
    }else{
      const randomValue=crypto.getRandomValues(new Uint32Array(1))[0],rotation=rotateAfterMatch({winners,losers,waitingQueue:state.waitingQueue,attendance:selectablePlayerIds(),lastLoserReplayPlayerId:state.lastLoserReplayPlayerId,randomValue}),chosen=rotation.chosen;
      state.waitingQueue=rotation.waitingQueue;state.queueDraftChosen=[...chosen];state.priority=rotation.priority;state.lastLoserReplayPlayerId=rotation.lastLoserReplayPlayerId;lineup=teammateSafeLineup(m.winner===0?[...winners,...chosen]:[...chosen,...winners],{randomize:true});
    }
    state.nextCall={players:[...lineup],createdAt:new Date().toISOString()};
  }else{
    lineup=state.nextCall?.players?.length===needed?[...state.nextCall.players]:m.players.flat();
  }
  renderNextLineup(lineup,format);
  updatePriority();
  $('winnerTitle').textContent=winnerTitleText(m);
  $('finalScore').textContent=`${m.scores[0]}：${m.scores[1]}`;
  if(isHost)$('resultModal').classList.remove('hidden');else $('resultModal').classList.add('hidden');
  resultShownAt=Date.now();
  renderAll();
  if(isHost)bumpLineupRevision();
  if(isHost)saveLiveScoreSoon();
  if(isHost&&firstCompletion&&roomId)rememberFailedArchives(state.history.filter(row=>row.matchId===m.matchId));
  if(isHost)persistHostSnapshot();
  if(firstCompletion){archiveUnsyncedHistory();void syncFinishedMatchNow(m.matchId,{lineup:isHost})}
  else if(isHost)void persistLineupNow();
}
function updatePriority(){
  const format=normalizeMatchFormat(state.match.format),needed=matchPlayerCount(format),selected=selectedNextLineup(format),vals=format===MATCH_FORMAT_SINGLES?selected:selected.length===needed&&new Set(selected).size===needed?teammateSafeLineup(selected):selected,projected=projectedQueueForLineup(vals);
  if(vals.length===needed&&selected.join('|')!==vals.join('|'))nextSelectIndices(format).forEach((index,position)=>{$('n'+index).value=vals[position]||''});
  state.priority=projected[0]||null;
  if(vals.length===needed&&new Set(vals).size===needed)state.nextCall={players:[...vals],createdAt:state.nextCall?.createdAt||new Date().toISOString()};
  renderDashboard()
}
function startNext({practice=false}={}){
  dismissedResultKey='';const format=normalizeMatchFormat(state.match.format),needed=matchPlayerCount(format),selected=selectedNextLineup(format);
  if(!state.match.active||state.match.winner===null)return alert('本場比分尚未結束，請先完成比賽。');
  if(selected.length!==needed||new Set(selected).size!==needed)return alert(`下一場需要${needed===2?'兩':'四'}位不同球員。`);
  const vals=[...selected];
  const winners=state.match.players[state.match.winner];if(!winners.every(id=>vals.includes(id)))return alert(format===MATCH_FORMAT_SINGLES?'勝方必須留場。':'勝方兩位必須留場。');
  const nextMatchId=randomToken();savePreviousMatchSnapshot(createPreviousMatchSnapshot(state,nextMatchId));
  state.waitingQueue=projectedQueueForLineup(vals);state.queueDraftChosen=[];state.priority=state.waitingQueue[0]||null;
  state.court=[...vals];state.nextCall=null;state.matchRollback=null;
  randomizeScoreThemeAtMatchStart(vals);rememberReplacedRemoteMatch();
  state.match={active:true,format,players:teamsForLineup(vals,format),scores:[0,0],rallies:[],serving:0,positions:format===MATCH_FORMAT_SINGLES?[[0],[0]]:[[0,1],[0,1]],winner:null,matchId:nextMatchId,syncEpoch:nextMatchEpoch(state.match),scoreFont:randomScoreFont(state.match?.scoreFont),practice:!!practice,scorerDevice:scoreDeviceId,startedAt:''};
  scoreViewRequested=true;$('resultModal').classList.add('hidden');checkpointNewMatch();renderAll();void enterScoreFullscreen()
}
function previousMatchKey(){return `bcmPreviousMatchV1:${roomId}`}
function savePreviousMatchSnapshot(snapshot){
  if(requestedAndroidRemote||!isHost||!roomId)return;
  try{if(snapshot)localStorage.setItem(previousMatchKey(),JSON.stringify(snapshot));else localStorage.removeItem(previousMatchKey())}catch{}
}
function restorablePreviousMatch(){
  if(requestedAndroidRemote||!isHost||!roomId)return null;
  let snapshot=null;try{snapshot=JSON.parse(localStorage.getItem(previousMatchKey())||'null')}catch{}
  return previousMatchToRestore(snapshot,state.match);
}
function returnToPreviousMatch(){
  const restore=restorablePreviousMatch();
  if(!restore)return;
  if(!confirm('放棄本場比分，回到上一場最後一分前？'))return;
  savePreviousMatchSnapshot(null);rememberReplacedRemoteMatch();
  state.match={...restore.match,scorerDevice:scoreDeviceId};state.matchRollback=restore.rollback;
  performScoreRemoteAction('undo');
  bumpLineupRevision();scoreViewRequested=true;dismissedResultKey='';$('resultModal').classList.add('hidden');
  checkpointNewMatch();renderAll();saveSoon();
}
function abandonMatch(){
  const m=state.match;
  if(!isHost||requestedAndroidRemote||!m.active||m.winner!==null)return;
  if(!confirm('確定放棄本場？目前比分不會記錄。'))return;
  rememberReplacedRemoteMatch();
  state.match={...initialState().match,format:normalizeMatchFormat(m.format),syncEpoch:nextMatchEpoch(m),scorerDevice:scoreDeviceId};
  state.matchRollback=null;
  scoreViewRequested=false;dismissedResultKey='';$('resultModal').classList.add('hidden');
  void exitScoreFullscreen().catch(()=>{});
  checkpointNewMatch();renderAll();
}

function backupsRef(){return collection(db,'badmintonRooms',roomId,'backups')}
function backupDocRef(id){return doc(db,'badmintonRooms',roomId,'backups',id)}
function backupCounts(data=state){return{players:data.roster?.length||0,history:data.history?.length||0,attendance:data.attendance?.length||0,pollOptions:data.schedulePoll?.options?.length||0}}
function backupCompleteness(data=state){const checks=[Array.isArray(data.roster),Array.isArray(data.history),Array.isArray(data.attendance),!!data.match,!!data.rules,!!data.schedulePoll];return Math.round(checks.filter(Boolean).length/checks.length*100)}
function backupId(type,custom=''){if(custom)return custom;const stamp=new Date().toISOString().replace(/[-:TZ.]/g,'').slice(0,14);return `${type}_${stamp}_${randomToken().slice(0,5)}`}
function backupLabel(type){return({genesis:'Genesis Backup',manual:'手動備份',auto:'賽後自動備份',daily:'每日備份',session:'結束球局備份',emergency:'還原前保護備份'})[type]||'備份'}
function makeBackupRecord(type='manual',id=''){const clean=encodeState(state),now=new Date();return{schemaVersion:1,appVersion:BCM_VERSION,roomId,type,label:backupLabel(type),createdAt:now.toISOString(),createdAtMs:now.getTime(),createdBy:type==='auto'||type==='daily'?'系統':'管理員',counts:backupCounts(state),completeness:backupCompleteness(state),data:clean}}
async function createCloudBackup(type='manual',opts={}){if(!roomId||!roomRef)throw new Error('尚未進入球局');if(!isHost&&!opts.system)throw new Error('只有管理員可以建立備份');const id=backupId(type,opts.id||'');const ref=backupDocRef(id);if(opts.id&&!opts.replace&&['genesis','daily','auto'].includes(type)){if(backupIndex('known').includes(id))return{id,skipped:true};const exists=await getDoc(ref);if(exists.exists()){rememberExistingBackup(id);return{id,skipped:true}}}const record=makeBackupRecord(type,id);await setDoc(ref,record);if(opts.id&&!opts.replace)rememberExistingBackup(id);if(type==='daily')await pruneAutomaticBackups();else if(type==='auto')trimAutoBackups(id);if(!opts.silent){alert(`${record.label}已建立`);await loadBackups()}return{id,record}}
// Every backup doc carries the whole room including player photos, so listing them during a session floods the
// Firestore stream that also delivers remote presses and the next match. Only the backup page lists them.
const AUTO_BACKUP_KEEP=10;
function backupIndex(name){try{const rows=JSON.parse(localStorage.getItem(`bcmBackupIds:${name}:${roomId}`)||'[]');return Array.isArray(rows)?rows.map(String):[]}catch{return[]}}
function saveBackupIndex(name,rows){try{localStorage.setItem(`bcmBackupIds:${name}:${roomId}`,JSON.stringify(rows))}catch{}}
function rememberExistingBackup(id){saveBackupIndex('known',[...backupIndex('known').filter(row=>row!==id),id].slice(-5))}
function trimAutoBackups(id){const ids=[...backupIndex('auto').filter(row=>row!==id),id];saveBackupIndex('auto',ids.slice(-AUTO_BACKUP_KEEP));for(const stale of ids.slice(0,-AUTO_BACKUP_KEEP))deleteDoc(backupDocRef(stale)).catch(()=>{})}
function refreshVisibleBackups(){return $('page7')?.classList.contains('hidden')===false?loadBackups():Promise.resolve()}
async function ensureGenesisAndDaily(){if(!isHost||!roomId)return;try{await createCloudBackup('genesis',{id:'genesis',silent:true,system:true});const day=localDateKey();await createCloudBackup('daily',{id:`daily_${day}`,silent:true,system:true});await refreshVisibleBackups()}catch(e){console.warn('自動備份未建立',e);setError('雲端備份尚未啟用：'+formatError(e))}}
async function pruneAutomaticBackups(){const snaps=await getDocs(query(backupsRef(),orderBy('createdAtMs','desc'),limit(60)));const autos=snaps.docs.filter(d=>['auto','daily'].includes(d.data().type));for(const d of autos.slice(10))await deleteDoc(d.ref)}
function backupTypeName(type){return({genesis:'Genesis',manual:'手動',auto:'自動',daily:'每日',session:'結束球局',emergency:'保護'})[type]||type}
function formatBackupTime(v){const d=new Date(v||0);return isNaN(d)?'—':d.toLocaleString('zh-TW')}
let backupRows=[];
async function loadBackups(){const box=$('backupList'),health=$('backupHealth');if(!box||!health)return;if(!roomId){box.innerHTML='<div class="backup-loading">請先進入球局。</div>';return}box.innerHTML='<div class="backup-loading">正在讀取備份紀錄…</div>';try{const snaps=await getDocs(query(backupsRef(),orderBy('createdAtMs','desc'),limit(50)));backupRows=snaps.docs.map(d=>({id:d.id,...d.data()}));renderBackupCenter()}catch(e){box.innerHTML=`<div class="error-box">${esc(formatError(e))}</div>`;health.innerHTML='<div class="health-box"><span>備份狀態</span><strong>無法讀取</strong></div>'}}
function renderBackupCenter(){const rows=backupRows,genesis=rows.find(x=>x.id==='genesis'),last=rows[0],autoCount=rows.filter(x=>['auto','daily'].includes(x.type)).length,manualCount=rows.filter(x=>x.type==='manual').length;$('backupHealth').innerHTML=`<div class="health-box"><span class="sub">最後備份</span><strong>${last?esc(formatBackupTime(last.createdAt)):'尚未建立'}</strong></div><div class="health-box"><span class="sub">Genesis</span><strong>${genesis?'存在 ✅':'尚未建立'}</strong></div><div class="health-box"><span class="sub">自動／每日</span><strong>${autoCount} 份</strong></div><div class="health-box"><span class="sub">資料完整度</span><strong>${backupCompleteness()}%</strong></div>`;$('backupList').innerHTML=rows.length?rows.map(b=>`<div class="backup-row"><div><div class="backup-title"><span class="backup-type ${esc(b.type)}">${esc(backupTypeName(b.type))}</span>${esc(b.label||b.id)}</div><div class="backup-meta">${esc(formatBackupTime(b.createdAt))} · BCM ${esc(b.appVersion||'—')} · 球員 ${b.counts?.players??0} · 紀錄 ${b.counts?.history??0} · 完整度 ${b.completeness??'—'}%</div></div><div class="backup-row-actions"><button class="btn" data-backup-export="${esc(b.id)}">匯出</button>${isHost?`<button class="btn blue" data-backup-restore="${esc(b.id)}">還原</button>${b.id!=='genesis'?`<button class="btn danger-outline" data-backup-delete="${esc(b.id)}">刪除</button>`:''}`:''}</div></div>`).join(''):'<div class="poll-empty">尚無雲端備份。管理員可建立第一份備份。</div>';all('[data-backup-export]').forEach(b=>b.onclick=()=>exportCloudBackup(b.dataset.backupExport));all('[data-backup-restore]').forEach(b=>b.onclick=()=>restoreCloudBackup(b.dataset.backupRestore));all('[data-backup-delete]').forEach(b=>b.onclick=()=>deleteCloudBackup(b.dataset.backupDelete))}
async function exportCloudBackup(id){try{const snap=await getDoc(backupDocRef(id));if(!snap.exists())throw new Error('找不到備份');downloadJson(snap.data(),`BCM_Cloud_${roomId}_${id}.json`)}catch(e){alert(formatError(e))}}
function downloadJson(obj,name){const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
async function restoreCloudBackup(id){if(!isHost)return alert('只有管理員可以還原。');const row=backupRows.find(x=>x.id===id);if(!row)return alert('找不到備份。');if(!confirm(`確定還原「${row.label||id}」？\n\n球員 ${row.counts?.players??0} 人\n紀錄 ${row.counts?.history??0} 場\n時間 ${formatBackupTime(row.createdAt)}\n\n系統會先建立目前資料的保護備份。`))return;const typed=prompt('為避免誤操作，請輸入「還原」：','');if(typed!=='還原')return alert('已取消還原。');try{setSync('建立保護備份');await createCloudBackup('emergency',{silent:true});const snap=await getDoc(backupDocRef(id));if(!snap.exists())throw new Error('備份不存在');const b=snap.data();if(!b.data)throw new Error('備份資料不完整');adoptRestoredState(b.data);await saveNewMatchCheckpointNow();renderAll();setSync('還原完成','online');alert('還原成功，所有裝置會即時同步。');await loadBackups()}catch(e){setSync('還原失敗','error');alert(formatError(e))}}
async function deleteCloudBackup(id){if(id==='genesis')return alert('Genesis Backup 不可刪除。');if(!confirm('確定刪除這份雲端備份？'))return;try{await deleteDoc(backupDocRef(id));saveBackupIndex('known',backupIndex('known').filter(row=>row!==id));await loadBackups()}catch(e){alert(formatError(e))}}


let profileRacketDraft=[];
function racketBrandOptions(selected){return `<option value="">品牌</option>${RACKET_BRANDS.map(brand=>`<option value="${esc(brand)}"${brand===selected?' selected':''}>${esc(brand)}</option>`).join('')}<option value="${RACKET_BRAND_OTHER}"${selected===RACKET_BRAND_OTHER?' selected':''}>${RACKET_BRAND_OTHER}</option>`}
function openRacketIndexes(){return [...($('racketEditorList')?.querySelectorAll('.racket-item')||[])].flatMap((item,index)=>item.open?[index]:[])}
function racketSummaryHtml(racket,index){return `<span class="racket-summary"><strong>🏸 球拍 ${index+1}</strong><span class="sub">${esc(formatPlayerRacket(racket)||'尚未填寫')}</span></span>`}
function syncRacketPanelCount(){const count=$('profileRacketCount');if(!count)return;count.textContent=profileRacketDraft.length?String(profileRacketDraft.length):'';count.classList.toggle('hidden',!profileRacketDraft.length)}
function setRacketPanelOpen(open){const panel=$('profileRacketPanel');if(panel)panel.open=!!open}
function toggleProfileDetails(event){const node=event.target instanceof Element?event.target:event.target?.parentElement;const summary=node?.closest?.('summary');if(!summary)return;const details=summary.parentElement;if(!details?.matches?.('#profileRacketPanel, .racket-item'))return;event.preventDefault();details.open=!details.open}
function renderProfileRackets(){renderRacketEditor({keepOpen:true})}
function renderRacketEditor({expandIndex=-1,keepOpen=false}={}){const list=$('racketEditorList');if(!list)return;const editable=canEditPlayer(player(editId)),opened=new Set(keepOpen?openRacketIndexes():[]);if(expandIndex>=0)opened.add(expandIndex);list.innerHTML=profileRacketDraft.length?profileRacketDraft.map((racket,index)=>{const item=normalizePlayerRacket(racket),open=opened.has(index)?' open':'';return `<details class="racket-item profile-racket-box"${open}><summary>${racketSummaryHtml(item,index)}</summary><div class="racket-fields"><label class="field"><span>品牌</span><select class="input viewer-enabled" data-racket-index="${index}" data-racket-field="brand"${editable?'':' disabled'}>${racketBrandOptions(item.brand)}</select></label><label class="field${item.brand===RACKET_BRAND_OTHER?'':' hidden'}" data-racket-other="${index}"><span>品牌名稱</span><input class="input viewer-enabled" data-racket-index="${index}" data-racket-field="brandOther" maxlength="40" value="${esc(item.brandOther)}"${editable?'':' disabled'}></label><label class="field"><span>型號</span><input class="input viewer-enabled" data-racket-index="${index}" data-racket-field="model" maxlength="60" value="${esc(item.model)}"${editable?'':' disabled'}></label><label class="field"><span>線種</span><input class="input viewer-enabled" data-racket-index="${index}" data-racket-field="string" maxlength="40" value="${esc(item.string)}"${editable?'':' disabled'}></label><label class="field"><span>磅數</span><span class="racket-tension"><input class="input viewer-enabled" data-racket-index="${index}" data-racket-field="tension" inputmode="decimal" maxlength="8" value="${esc(item.tension)}"${editable?'':' disabled'}><span>${RACKET_TENSION_UNIT}</span></span></label>${editable?`<div class="racket-item-actions"><button type="button" class="btn danger-outline viewer-enabled" data-racket-remove="${index}">移除</button><button type="button" class="btn primary viewer-enabled" data-racket-save="${index}">儲存</button></div>`:''}</div></details>`}).join(''):'<div class="profile-racket-box"><strong>🏸 球拍</strong><div class="sub">尚未填寫</div></div>';$('addRacketBtn')?.classList.toggle('hidden',!editable);if($('addRacketBtn'))$('addRacketBtn').disabled=!editable||profileRacketDraft.length>=MAX_PLAYER_RACKETS;syncRacketPanelCount()}
function markRacketsDirty(){profileDirty.rackets=true}
function updateRacketDraftField(index,field,value){if(!profileRacketDraft[index])return;profileRacketDraft[index]={...profileRacketDraft[index],[field]:value};if(field==='brand'&&value!==RACKET_BRAND_OTHER)profileRacketDraft[index].brandOther='';markRacketsDirty();const summary=$('racketEditorList')?.querySelectorAll('.racket-item > summary')[index];if(summary)summary.innerHTML=racketSummaryHtml(profileRacketDraft[index],index);const other=$('racketEditorList')?.querySelector(`[data-racket-other="${index}"]`);if(other)other.classList.toggle('hidden',profileRacketDraft[index].brand!==RACKET_BRAND_OTHER)}
function addProfileRacket(){if(!canEditPlayer(player(editId)))return;if(profileRacketDraft.length>=MAX_PLAYER_RACKETS)return;profileRacketDraft.push(emptyPlayerRacket());markRacketsDirty();renderRacketEditor({expandIndex:profileRacketDraft.length-1,keepOpen:true});setRacketPanelOpen(true)}
function removeProfileRacket(index){if(!canEditPlayer(player(editId)))return;profileRacketDraft.splice(index,1);markRacketsDirty();renderRacketEditor()}
let pendingAvatar=null;function refreshProfilePreview(){const p=player(editId),src=pendingAvatar!==null?pendingAvatar:(p?.avatar||'');$('editAvatarPreview').innerHTML=src?`<img src="${src}" alt="">`:esc(initials(p?.name));$('profileTitle').textContent=p?.name||'球員資料';const st=playerStats(editId),td=scopedStats(editId,'today'),mo=scopedStats(editId,'month'),status=playerStatus(editId),rel=relationshipStats(editId);$('statGames').textContent=st.games;$('statWins').textContent=st.wins;$('statRate').textContent=st.rate+'%';$('ringRate').textContent=st.rate+'%';$('profileWinRing').style.setProperty('--rate',st.rate);$('profileSummary').textContent=playerRacketSummary(p)?`🏸 ${playerRacketSummary(p)}`:'尚未填寫球拍資料';renderProfileRackets(p);$('profileStatus').textContent=status.label;$('profileHot').textContent=status.hot;$('profileHot').classList.toggle('hidden',!status.hot);$('profileToday').textContent=`${td.wins}勝 ${td.losses}敗`;$('profileMonth').textContent=`${mo.wins}勝 ${mo.losses}敗`;$('profileGender').textContent=playerGenderLabel(p?.gender);$('profileBirthday').textContent=playerBirthdayLabel(p);const birthdayMonth=isBirthdayMonth(p);$('profileBirthdayMark').classList.toggle('hidden',!birthdayMonth);$('editModal')?.querySelector('.player-profile-modal-card')?.classList.toggle('birthday-profile-card',birthdayMonth);$('editModal')?.querySelector('.hero-card')?.classList.toggle('birthday-hero',birthdayMonth);const badges=careerBadges(editId);profileBadgeList=badges;$('profileBadgeCount').textContent=`${badges.filter(([,,on])=>on).length}/${badges.length}`;$('profileBadges').innerHTML=badges.map(([icon,label,on],index)=>on?`<button type="button" class="career-badge" data-badge-index="${index}">${icon} ${esc(label)}</button>`:`<span class="career-badge locked">${icon} ${esc(label)}</span>`).join('');$('profilePartnerRanking').innerHTML=relationRows(partnerRanking(rel.partners),'尚無搭檔紀錄');const rivals=rivalLists(rel.opponents);$('profileNemesis').innerHTML=relationRows(rivals.nemeses,'尚無剋星','交手');$('profileVictim').innerHTML=relationRows(rivals.victims,'尚無苦主','交手');$('profileRecent').innerHTML=((td.list.slice().reverse().slice(0,5).map(x=>`<div class="recent-game">${x.won?'✅ 勝':'❌ 敗'} · ${esc(x.h.scores[0]+'：'+x.h.scores[1])} · ${esc(x.h.time||'')}</div>`).join(''))||'<div class="sub">今日尚無比賽。</div>')}
function canEditPlayer(p){return !!p&&(isHost||playerOwnerHashes(p).includes(selfHash))}
function updateProfilePermissions(){const p=player(editId),editable=canEditPlayer(p),ownerHashes=playerOwnerHashes(p),claimable=!!p&&!ownerHashes.includes(selfHash);const claimBtn=$('claimPlayer');claimBtn.classList.toggle('hidden',!claimable);claimBtn.textContent=ownerHashes.length?'這是我的資料／加入此裝置':'這是我／認領資料';$('saveEdit').classList.toggle('hidden',!editable);$('profileEditFields').classList.toggle('hidden',!editable);['editName','editGender','editBirthday','editNote','editPhoto','removePhoto','addRacketBtn'].forEach(id=>{const el=$(id);if(el)el.disabled=!editable});all('#racketEditorList input,#racketEditorList select,#racketEditorList button').forEach(el=>{el.disabled=!editable});$('addRacketBtn')?.classList.toggle('hidden',!editable);}
let playerModalScrollY=0;
function setPlayerModalOpen(open){
  const modal=$('editModal'),body=document.body;
  if(open){
    playerModalScrollY=window.scrollY||document.documentElement.scrollTop||0;
    body.style.top=`-${playerModalScrollY}px`;
    body.classList.add('player-modal-open');
    modal.classList.remove('hidden');
    const scroller=modal.querySelector('.player-modal-body');
    if(scroller){
      scroller.scrollTop=0;
      scroller.scrollLeft=0;
      if(scroller.dataset.scrollAxisLock!=='1'){
        scroller.dataset.scrollAxisLock='1';
        scroller.addEventListener('scroll',()=>{if(scroller.scrollLeft)scroller.scrollLeft=0},{passive:true});
      }
    }
    return;
  }
  modal.classList.add('hidden');
  if(!body.classList.contains('player-modal-open'))return;
  body.classList.remove('player-modal-open');body.style.top='';
  window.scrollTo(0,playerModalScrollY);
}
function collectRacketDraftFromDom(){const list=$('racketEditorList');if(!list)return;list.querySelectorAll('[data-racket-field]').forEach(el=>{const index=Number(el.dataset.racketIndex),field=el.dataset.racketField;if(!Number.isInteger(index)||!profileRacketDraft[index]||!field)return;profileRacketDraft[index]={...profileRacketDraft[index],[field]:el.value}})}
function racketDraftSignature(rows){return JSON.stringify((Array.isArray(rows)?rows:[]).map(normalizePlayerRacket).filter(playerRacketFilled))}
function syncRacketsDirtyFromDraft(){profileDirty.rackets=racketDraftSignature(profileRacketDraft)!==racketDraftSignature(profileOriginal?.rackets)}
function profileHasUnsavedChanges(){if(!editId||!profileOriginal)return false;collectRacketDraftFromDom();syncRacketsDirtyFromDraft();const name=($('editName')?.value||'').trim(),gender=normalizePlayerGender($('editGender')?.value),birthday=birthdayFromInputValue($('editBirthday')?.value),note=($('editNote')?.value||'').trim();return name!==(profileOriginal.name||'')||gender!==profileOriginal.gender||birthday.birthMonth!==profileOriginal.birthMonth||birthday.birthDay!==profileOriginal.birthDay||note!==(profileOriginal.note||'')||profileDirty.rackets||pendingAvatar!==null}
function requestClosePlayerModal(){if(profileHasUnsavedChanges()&&!confirm('尚未儲存，確定關閉？'))return;closePlayerModal()}
function closePlayerModal(){setPlayerModalOpen(false)}
function openEdit(id){editId=id;const p=player(id),birthday=normalizePlayerBirthday(p?.birthMonth,p?.birthDay);pendingAvatar=null;profileOriginal={name:p?.name||'',gender:normalizePlayerGender(p?.gender),birthMonth:birthday.birthMonth,birthDay:birthday.birthDay,rackets:normalizePlayerRackets(p),note:p?.note||''};profileDirty={name:false,gender:false,birthday:false,rackets:false,note:false};profileRacketDraft=profileOriginal.rackets.map(item=>({...item}));$('editName').value=profileOriginal.name;$('editGender').value=profileOriginal.gender;$('editBirthday').value=birthdayInputValue(birthday.birthMonth,birthday.birthDay);$('editNote').value=profileOriginal.note;renderRacketEditor();refreshProfilePreview();updateProfilePermissions();setRacketPanelOpen(false);setPlayerModalOpen(true)}
function compressPhoto(file){
  return new Promise((resolve,reject)=>{
    if(!file?.type?.startsWith('image/'))return reject(new Error('請選擇圖片檔案'));
    const img=new Image(),url=URL.createObjectURL(file),sizes=[448,384,320,256],qualities=[.82,.76,.7,.64,.58],formats=['image/webp','image/jpeg'],maxDataLength=44000;
    img.onload=()=>{
      try{
        let fallback='';
        for(const size of sizes){
          const canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;
          const ctx=canvas.getContext('2d');
          if(!ctx)throw new Error('裝置無法處理照片');
          ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
          ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);
          const scale=Math.max(size/img.width,size/img.height),w=img.width*scale,h=img.height*scale;
          ctx.drawImage(img,(size-w)/2,(size-h)/2,w,h);
          for(const format of formats){
            for(const quality of qualities){
              const candidate=canvas.toDataURL(format,quality);
              if(format==='image/webp'&&!candidate.startsWith('data:image/webp'))continue;
              fallback=candidate;
              if(candidate.length<=maxDataLength){URL.revokeObjectURL(url);return resolve(candidate)}
            }
          }
        }
        URL.revokeObjectURL(url);resolve(fallback);
      }catch(error){URL.revokeObjectURL(url);reject(error)}
    };
    img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('照片讀取失敗'))};
    img.src=url;
  });
}
async function saveSelfPlayer(updated){try{setSync('同步中');await runTransaction(db,async tx=>{const snap=await tx.get(roomRef);if(!snap.exists())throw new Error('房間不存在');const decoded=decodeState(snap.data()),idx=decoded.roster.findIndex(p=>p.id===updated.id);if(idx<0)throw new Error('找不到球員');decoded.roster[idx]={...decoded.roster[idx],...updated};tx.update(roomRef,{roster:encodeState(decoded).roster,updatedAt:serverTimestamp()})});setSync('已同步','online')}catch(e){setSync('同步失敗','error');setError(formatError(e));throw e}}
async function claimEditedPlayer(){
  const p=player(editId);
  if(!p)return;
  if(playerOwnerHashes(p).includes(selfHash))return alert(`這台裝置已經認領「${p.name}」。`);
  if(playerOwnerHashes(p).length&&!confirm(`確定「${p.name}」是你的資料？\n\n原本已認領的裝置會保留，不會被這台裝置登出。`))return;
  const updated=addPlayerOwnerHash(p,selfHash);
  try{
    await saveSelfPlayer(updated);
    state.roster=state.roster.map(item=>item.id===p.id?updated:item);
    $('selfNote').textContent=`你已認領「${p.name}」，現在可以切換出席、修改自己的資料並使用聊天室。`;
    $('selfNote').classList.remove('hidden');
    updateProfilePermissions();renderRoster();renderAttendance();renderChat();
    reconcilePushSubscription().catch(()=>{});
  }catch(error){alert(`認領失敗：${formatError(error)}`)}
}
async function saveEdit(){const p=player(editId);if(!canEditPlayer(p))return alert('你只能修改自己的資料。');const n=$('editName').value.trim(),currentGender=normalizePlayerGender($('editGender').value),birthdayRaw=$('editBirthday').value,birthday=birthdayFromInputValue(birthdayRaw);if(profileDirty.name&&!n)return alert('姓名不可空白');if(String(birthdayRaw||'').trim()&&!birthday.birthMonth)return alert('生日不正確');if(profileDirty.name&&state.roster.some(x=>x.id!==editId&&x.name===n))return alert('已有相同姓名');const updated={id:p.id};if(profileDirty.name)updated.name=n;if(profileDirty.gender||currentGender!==profileOriginal?.gender)updated.gender=currentGender;if(profileDirty.birthday||birthday.birthMonth!==profileOriginal?.birthMonth||birthday.birthDay!==profileOriginal?.birthDay){updated.birthMonth=birthday.birthMonth;updated.birthDay=birthday.birthDay}collectRacketDraftFromDom();syncRacketsDirtyFromDraft();if(profileDirty.rackets)Object.assign(updated,applyPlayerRackets({},profileRacketDraft.filter(playerRacketFilled)));if(profileDirty.note)updated.note=$('editNote').value.trim();if(pendingAvatar!==null)updated.avatar=pendingAvatar;if(Object.keys(updated).length===1){closePlayerModal();return}try{if(isHost){Object.assign(p,updated);renderAll();await saveNow()}else{await saveSelfPlayer(updated);Object.assign(p,updated);renderAll()}closePlayerModal();alert('球員資料已儲存。');if(ownedPlayerId()===p.id)checkBirthdayWish()}catch(e){alert('球員資料儲存失敗：'+formatError(e))}}
async function addPlayerRecord(){
  const input=$('newName'),button=$('addPlayer'),name=input.value.trim(),gender=normalizePlayerGender($('newPlayerGender')?.value),birthdayRaw=$('newPlayerBirthday')?.value,birthday=birthdayFromInputValue(birthdayRaw);
  if(!name)return;
  if(String(birthdayRaw||'').trim()&&!birthday.birthMonth)return alert('生日不正確');
  if(state.roster.some(p=>p.name===name))return alert('已有相同姓名');
  const syncedName=(localStorage.getItem(DEVICE_SYNC_PLAYER_KEY)||localStorage.getItem(DEVICE_SYNC_NAME_KEY)||'').trim(),record={id:randomToken(),name,gender,memberType:normalizePlayerType('member'),birthMonth:birthday.birthMonth,birthDay:birthday.birthDay,voiceName:defaultVoiceName(name),avatar:'',racket:'',racketTension:'',racketString:'',backupRacket:'',backupTension:'',backupString:'',rackets:[],note:'',favorite:false,ownerHash:name===syncedName?selfHash:'',ownerHashes:name===syncedName?[selfHash]:[]};
  button.disabled=true;
  try{
    if(isHost){state.roster.push(record);await saveNow()}
    else await runTransaction(db,async tx=>{const snapshot=await tx.get(roomRef);if(!snapshot.exists())throw new Error('球局不存在');const remote=decodeState(snapshot.data());if(remote.roster.some(p=>p.name===name))throw new Error('已有相同姓名');remote.roster.push(record);tx.update(roomRef,{roster:encodeState(remote).roster,updatedAt:serverTimestamp()})});
    if(!state.roster.some(p=>p.id===record.id))state.roster.push(record);
    input.value='';if($('newPlayerGender'))$('newPlayerGender').value='';if($('newPlayerBirthday'))$('newPlayerBirthday').value='';renderAll();alert(`已新增「${name}」。${record.ownerHash?'三台裝置都可修改這份資料。':'本人可再點選球員卡認領資料。'}`);
  }catch(error){alert(error.message||'新增球員失敗。')}finally{button.disabled=false}
}
const shuttleClickGuard=createShuttleClickGuard();
function freshShuttleClick(handler){return event=>{if(shuttleClickGuard.blocked())return;handler(event)}}
function shuttleTubeTime(value){
  const date=new Date(value||'');
  return isNaN(date)?'未記錄日期':date.toLocaleDateString('zh-TW',{year:'numeric',month:'numeric',day:'numeric'});
}
function sessionPlayedParticipantIds(dateKey=localDateKey()){return playedParticipantIds((state.history||[]).filter(match=>historyDate(match)===dateKey))}
function shuttleParticipantCount(){return sessionPlayedParticipantIds().length}
function activeShuttleTube(){return normalizeShuttleTubes(state.shuttleTubes).find(tube=>tube.status==='active')||null}
function eventShuttleQuery(event){
  return shuttleSessionKeys(event?.id||'',event?.date||localDateKey());
}
function shuttleSessionQuery(){return eventShuttleQuery(currentSessionEvent()||{date:localDateKey()})}
function currentSessionShuttleUsage(tube){const {key,aliases}=shuttleSessionQuery();return sessionShuttleUsage(tube,key,aliases)}
function currentSessionShuttleTotals(){const {key,aliases}=shuttleSessionQuery();return sessionShuttleTotals(state.shuttleTubes,key,aliases)}
function adjustCurrentSessionShuttle(tube,delta){const {key,aliases}=shuttleSessionQuery();return adjustSessionShuttleUsage(tube,delta,key,aliases)}
function currentSessionEvent(){return normalizeNextEvents(state).find(event=>event.date===localDateKey())||null}
function sessionCombinedCosts(event=currentSessionEvent()){
  const today=localDateKey();
  const applies=!!event?.date&&event.date<=today;
  const query=eventShuttleQuery(event||{date:today});
  const {used,cost:shuttleTotal}=sessionShuttleTotals(state.shuttleTubes,query.key,query.aliases);
  const played=sessionPlayedParticipantIds(event?.date||today).length;
  const frozenPlayers=event?.date&&event.date<today&&Array.isArray(event.sessionFee?.playerIds)?event.sessionFee.playerIds.filter(id=>String(id||'').trim()).length:0;
  const players=frozenPlayers||played;
  const rentalTotal=wholeAmount(event?.rentalTotal),share=calculateCombinedPerPersonFee(rentalTotal,shuttleTotal,players);
  const tube=activeShuttleTube(),tubeKey=String(tube?.sessionUsageKey||'');
  const editable=!!(applies&&tube&&(tubeKey===query.key||query.aliases.includes(tubeKey)||(!tubeKey&&event?.date===today)));
  const showShuttle=!!(applies&&(event?.date===today||used>0||editable));
  return{applies,editable,showShuttle,rentalTotal,shuttleTotal,used,players,share,query};
}
function updateUseShuttleButtons(){
  const tube=activeShuttleTube(),disabled=!isHost||!tube||tube.remainingShuttles<=0;
  for(const id of['scoreUseShuttle','resultUseShuttle'])if($(id)){
    $(id).disabled=disabled;
    $(id).title=tube?`${tube.name}｜剩餘 ${tube.remainingShuttles} 顆`:'請先啟用球桶';
  }
  if($('resultReturnShuttle'))$('resultReturnShuttle').disabled=!isHost||!tube||currentSessionShuttleUsage(tube)<=0||tube.remainingShuttles>=tube.totalShuttles;
  refreshResultShuttleEditor();
}
function sessionShuttleEditState(event=currentSessionEvent()){
  const tube=activeShuttleTube();
  if(!tube)return null;
  const query=eventShuttleQuery(event||{date:localDateKey()});
  const {used}=sessionShuttleTotals(state.shuttleTubes,query.key,query.aliases),activeUsed=sessionShuttleUsage(tube,query.key,query.aliases),otherUsed=Math.max(0,used-activeUsed),maxActive=Math.min(100,activeUsed+tube.remainingShuttles);
  return{tube,used,activeUsed,otherUsed,min:otherUsed,max:otherUsed+maxActive,remaining:tube.remainingShuttles,total:tube.totalShuttles,query};
}
let shuttleInputRenderLock=0;
function syncShuttleNumberInput(input,value){
  if(!input||(input.dataset.shuttleEdited==='1'&&input.value!==input.dataset.shuttleRendered))return;
  shuttleInputRenderLock++;
  input.value=String(value);
  input.dataset.shuttleRendered=input.value;
  delete input.dataset.shuttleEdited;
  shuttleInputRenderLock--;
}
function refreshResultShuttleEditor(){
  const bar=$('resultShuttleBar');
  if(!bar)return;
  const edit=sessionShuttleEditState();
  bar.classList.toggle('is-off',!isHost||!edit);
  if(!edit)return;
  const usedInput=$('resultShuttleUsed'),remainInput=$('resultShuttleRemaining');
  if(usedInput){
    usedInput.min=String(edit.min);usedInput.max=String(edit.max);usedInput.disabled=!isHost;
    syncShuttleNumberInput(usedInput,edit.used)
  }
  if(remainInput){
    remainInput.min='0';remainInput.max=String(edit.total);remainInput.disabled=!isHost;
    syncShuttleNumberInput(remainInput,edit.remaining)
  }
}
function commitSessionShuttle(tube,nextTube,event){
  state.shuttleTubes=normalizeShuttleTubes(state.shuttleTubes.map(row=>row.id===tube.id?nextTube:row));
  if(event)rememberSessionFee(event);
  syncShuttleCostNotice(activeShuttleTube());updateUseShuttleButtons();renderShuttleTubeManager();saveShuttleChange();
}
function applySessionShuttleUsed(input){
  if(shuttleInputRenderLock||!input?.isConnected)return;
  if(!isHost)return;
  if(input.dataset.shuttleEdited!=='1'||input.value===input.dataset.shuttleRendered){delete input.dataset.shuttleEdited;return}
  delete input.dataset.shuttleEdited;
  const eventId=String(input.dataset.eventId||'');
  const event=eventId?normalizeNextEvents(state).find(item=>item.id===eventId)||null:currentSessionEvent();
  const edit=sessionShuttleEditState(event);
  if(!edit)return;
  const raw=String(input.value).trim(),next=Number(raw);
  if(!/^\d+$/.test(raw)||next<edit.min||next>edit.max){input.value=String(edit.used);return alert('本場使用可設為 '+edit.min+'～'+edit.max+' 顆。');}
  if(next===edit.used)return;
  commitSessionShuttle(edit.tube,setSessionShuttleUsage(edit.tube,next-edit.otherUsed,edit.query.key,edit.query.aliases),event);
}
function applyResultShuttleUsed(){applySessionShuttleUsed($('resultShuttleUsed'))}
function applyResultShuttleRemaining(){
  if(shuttleInputRenderLock)return;
  if(!isHost)return;
  const input=$('resultShuttleRemaining');
  if(!input?.isConnected)return;
  if(input.dataset.shuttleEdited!=='1'||input.value===input.dataset.shuttleRendered){delete input.dataset.shuttleEdited;return}
  delete input.dataset.shuttleEdited;
  const edit=sessionShuttleEditState();
  if(!edit)return;
  const raw=String(input.value).trim(),next=Number(raw);
  if(!/^\d+$/.test(raw)||next<0||next>edit.total){input.value=String(edit.remaining);return alert('剩餘可設為 0～'+edit.total+' 顆。');}
  if(next===edit.remaining)return;
  commitSessionShuttle(edit.tube,setSessionShuttleRemaining(edit.tube,next,edit.query.key,edit.query.aliases),currentSessionEvent());
}
function useOneShuttle({source='button'}={}){
  if(!isHost)return false;
  const tube=activeShuttleTube();
  if(!tube||tube.remainingShuttles<=0){
    if(source==='remote')showScoreRemoteIndicator(tube?'目前球桶已用完':'請先啟用球桶');
    return false;
  }
  state.shuttleTubes=normalizeShuttleTubes(state.shuttleTubes.map(row=>row.id===tube.id?adjustCurrentSessionShuttle(row,-1):row));
  const updated=activeShuttleTube();
  syncShuttleCostNotice(updated);updateUseShuttleButtons();renderShuttleTubeManager();saveShuttleChange();
  showScoreRemoteIndicator(`已使用 1 顆球｜剩餘 ${updated.remainingShuttles} 顆`,{duration:2500,icon:'🏸',emphasis:'official'});
  return true;
}
function returnOneShuttle({source='button'}={}){
  if(!isHost)return false;
  const tube=activeShuttleTube(),used=currentSessionShuttleUsage(tube);
  if(!tube||used<=0||tube.remainingShuttles>=tube.totalShuttles){
    if(source==='remote')showScoreRemoteIndicator('本場沒有可加回的球',{duration:2000,icon:'🏸'});
    return false;
  }
  state.shuttleTubes=normalizeShuttleTubes(state.shuttleTubes.map(row=>row.id===tube.id?adjustCurrentSessionShuttle(row,1):row));
  const updated=activeShuttleTube();
  syncShuttleCostNotice(updated);updateUseShuttleButtons();renderShuttleTubeManager();saveShuttleChange();
  showScoreRemoteIndicator(`已加回 1 顆球｜剩餘 ${updated.remainingShuttles} 顆`,{duration:2500,icon:'↩️🏸',emphasis:'official'});
  return true;
}
// Lite sync skips room writes during an open match, and the next room snapshot would restore the old shuttle count.
function saveShuttleChange(attempt=0){if(!isHost||!roomRef||attempt>4)return;if(applying){setTimeout(()=>saveShuttleChange(attempt),50);return}void saveNow().catch(()=>setTimeout(()=>saveShuttleChange(attempt+1),400))}
function refreshSessionFeeAmount(){rememberSessionFee(currentSessionEvent())}
function rememberSessionFee(event){
  if(!event?.sessionFee)return;
  const {share}=sessionCombinedCosts(event);
  if(!share||share===event.sessionFee.amount)return;
  const updated=cleanNextEvent({...event,sessionFee:{...event.sessionFee,amount:share}});
  state.nextEvents=upsertNextEvent(normalizeNextEvents(state),updated);
  if(state.nextEvent&&nextEventIdentity(state.nextEvent)===updated.id)state.nextEvent=updated;
}
function syncShuttleCostNotice(tube){
  setAdminNotices(ensureShuttleCostNotice(normalizeAdminNotices(state),new Date().toISOString()));
  refreshSessionFeeAmount();
  renderDashboard();
}
function renderShuttleTubeManager(){
  const list=$('shuttleTubeList');
  if(!list)return;
  renderShuttlePresets();
  const tubes=normalizeShuttleTubes(state.shuttleTubes);
  const active=tubes.find(tube=>tube.status==='active');
  const pending=tubes.find(tube=>tube.status==='pending');
  const finished=tubes.filter(tube=>tube.status==='finished');
  const deleted=tubes.filter(tube=>tube.status==='deleted');
  if(!tubes.length){
    list.innerHTML='<div class="shuttle-tube-empty"><strong>尚未建立球桶</strong></div>';
    return;
  }
  const costPanel=()=>{
    const {used,cost}=currentSessionShuttleTotals(),players=shuttleParticipantCount(),share=players?cost/players:0;
    return `<div class="shuttle-cost-panel"><div><span>該場次已使用</span><strong>${used} 顆</strong></div><div><span>實際出賽人數</span><strong>${players} 人</strong><small>完成比賽即計入，退席後不扣除；購球者若參與也計入</small></div><div class="shuttle-share-total"><span>該場次每人分攤</span><strong>${players?`${formatMoney(share)} 元`:'等待完成比賽'}</strong></div></div>`;
  };
  const activeMarkup=active?`<article class="shuttle-tube-current">
    <div class="shuttle-current-head"><div><span class="shuttle-current-label active">正在使用</span><h3>${esc(active.name)}</h3><p>${esc(shuttleTubeTime(active.activatedAt||active.createdAt))} · ${formatMoney(active.price)} 元 · 12 顆 · 每顆 ${formatMoney(shuttleUnitPrice(active.price))} 元</p></div><div class="shuttle-head-actions"><button class="btn" type="button" data-edit-shuttle-tube="${esc(active.id)}">編輯球桶</button><button class="btn danger-outline" type="button" data-finish-shuttle-tube="${esc(active.id)}">結束此球桶</button></div></div>
    <div class="shuttle-stock ${active.remainingShuttles===0?'empty':''}">
      <div><span>目前剩餘</span><strong>${active.remainingShuttles}<small> / ${active.totalShuttles} 顆</small></strong></div>
      <div class="shuttle-stock-actions"><button class="btn primary" type="button" aria-label="使用一顆球" title="使用一顆球" data-shuttle-delta="-1" data-shuttle-tube="${esc(active.id)}" ${active.remainingShuttles===0?'disabled':''}>−1</button><button class="btn" type="button" aria-label="加回一顆球" title="加回一顆球" data-shuttle-delta="1" data-shuttle-tube="${esc(active.id)}" ${active.remainingShuttles>=active.totalShuttles?'disabled':''}>+1</button><button class="btn" type="button" data-set-shuttle-remaining="${esc(active.id)}">直接設定</button></div>
    </div>
    ${costPanel()}
  </article>`:'<div class="shuttle-status-note"><strong>目前沒有正在使用的球桶</strong></div>';
  const pendingMarkup=pending?`<article class="shuttle-tube-current shuttle-tube-pending">
    <div class="shuttle-current-head"><div><span class="shuttle-current-label pending">待開始使用</span><h3>${esc(pending.name)}</h3><p>${esc(shuttleTubeTime(pending.createdAt))} · ${formatMoney(pending.price)} 元 · 12 顆 · 每顆 ${formatMoney(shuttleUnitPrice(pending.price))} 元</p></div><div class="shuttle-head-actions"><button class="btn primary" type="button" id="activatePendingShuttleTube">開始使用新球桶</button><button class="btn" type="button" data-edit-shuttle-tube="${esc(pending.id)}">編輯球桶</button><button class="btn danger-outline" type="button" data-delete-shuttle-tube="${esc(pending.id)}">刪除此桶</button></div></div>
  </article>`:'';
  const previous=finished.map(tube=>{
    return `<article class="shuttle-history-wrap"><div class="shuttle-tube-history"><div><strong>${esc(tube.name)}</strong><span>${esc(shuttleTubeTime(tube.activatedAt||tube.createdAt))} · ${formatMoney(tube.price)} 元 / 12 顆 · 每顆 ${formatMoney(shuttleUnitPrice(tube.price))} 元</span></div><span>剩餘 ${tube.remainingShuttles} 顆</span><div class="shuttle-history-actions"><button class="btn" type="button" data-edit-shuttle-tube="${esc(tube.id)}">編輯球桶</button><button class="btn danger-outline" type="button" data-delete-shuttle-tube="${esc(tube.id)}">刪除</button></div></div></article>`;
  }).join('');
  const deletedMarkup=deleted.map(tube=>`<article class="shuttle-tube-history shuttle-tube-deleted"><div><strong>${esc(tube.name)}</strong><span>${esc(shuttleTubeTime(tube.activatedAt||tube.createdAt))} · ${formatMoney(tube.price)} 元</span></div><span>刪除日期：${esc(shuttleTubeTime(tube.deletedAt))}</span><button class="btn" type="button" data-restore-shuttle-tube="${esc(tube.id)}">恢復球桶</button></article>`).join('');
  list.innerHTML=`${activeMarkup}${pendingMarkup}${previous?`<details class="shuttle-history-section"><summary>過往球桶（${finished.length}）</summary>${previous}</details>`:''}${deletedMarkup?`<details class="shuttle-deleted-section"><summary>已刪除球桶（${deleted.length}）</summary>${deletedMarkup}</details>`:''}`;
  all('[data-shuttle-delta]').forEach(button=>button.onclick=freshShuttleClick(()=>{
    if(!isHost)return;
    const tubeId=button.dataset.shuttleTube,delta=Number(button.dataset.shuttleDelta)||0;
    state.shuttleTubes=normalizeShuttleTubes(tubes.map(tube=>tube.id===tubeId?adjustCurrentSessionShuttle(tube,delta):tube));
    const updated=state.shuttleTubes.find(tube=>tube.id===tubeId);
    syncShuttleCostNotice(updated);updateUseShuttleButtons();renderShuttleTubeManager();saveShuttleChange();
  }));
  all('[data-set-shuttle-remaining]').forEach(button=>button.onclick=freshShuttleClick(()=>{
    if(!isHost)return;
    const tubeId=button.dataset.setShuttleRemaining,tube=tubes.find(row=>row.id===tubeId);
    if(!tube)return;
    const input=prompt(`請輸入「${tube.name}」目前剩餘球數（0～${tube.totalShuttles} 顆）：`,String(tube.remainingShuttles));
    if(input===null)return;
    const remaining=Number(input);
    if(!Number.isInteger(remaining)||remaining<0||remaining>tube.totalShuttles)return alert(`請輸入 0～${tube.totalShuttles} 的整數。`);
    state.shuttleTubes=normalizeShuttleTubes(tubes.map(row=>row.id===tubeId?setShuttleRemaining(row,remaining):row));
    syncShuttleCostNotice(state.shuttleTubes.find(row=>row.id===tubeId));updateUseShuttleButtons();renderShuttleTubeManager();saveShuttleChange();
  }));
  all('[data-toggle-shuttle-details]').forEach(button=>button.onclick=freshShuttleClick(()=>{
    expandedShuttleTubeId=expandedShuttleTubeId===button.dataset.toggleShuttleDetails?'':button.dataset.toggleShuttleDetails;
    renderShuttleTubeManager();
  }));
  all('[data-edit-shuttle-tube]').forEach(button=>button.onclick=freshShuttleClick(()=>{
    if(!isHost)return;
    const tubeId=button.dataset.editShuttleTube,tube=tubes.find(row=>row.id===tubeId);
    if(!tube)return;
    const name=prompt('用球名稱：',tube.name);
    if(name===null)return;
    const priceInput=prompt('球桶價格（元）：',String(tube.price));
    if(priceInput===null)return;
    const total=12,price=Number(priceInput);
    if(!name.trim())return alert('用球名稱不可空白。');
    if(!Number.isFinite(price)||price<=0)return alert('請輸入正確的球桶價格。');
    const remainingInput=prompt(`目前剩餘球數（0～${total} 顆）：`,String(Math.min(tube.remainingShuttles,total)));
    if(remainingInput===null)return;
    const remaining=Number(remainingInput);
    if(!Number.isInteger(remaining)||remaining<0||remaining>total)return alert(`目前剩餘球數請輸入 0～${total} 的整數。`);
    state.shuttleTubes=normalizeShuttleTubes(tubes.map(row=>row.id===tubeId?updateShuttleTube(row,{name:name.trim(),price:Math.round(price),totalShuttles:total,remainingShuttles:remaining}):row));
    syncShuttleCostNotice(state.shuttleTubes.find(row=>row.id===tubeId));renderShuttleTubeManager();saveShuttleChange();
  }));
  $('activatePendingShuttleTube')?.addEventListener('click',()=>{
    if(!isHost||!pending)return;
    const message=active
      ?`確定開始使用「${pending.name}」？目前的「${active.name}」會移到過往球桶，啟用前的比賽不會算入新桶。`
      :`確定開始使用「${pending.name}」？啟用前的比賽不會算入新桶。`;
    if(!confirm(message))return;
    shuttleClickGuard.arm();
    state.shuttleLegacyActiveTubeId='';
    state.shuttleTubes=activateShuttleTube(tubes,pending.id,{activatedAt:new Date().toISOString(),historyCount:state.history.length});
    syncShuttleCostNotice(state.shuttleTubes.find(row=>row.id===pending.id));updateUseShuttleButtons();renderShuttleTubeManager();
    void saveNow().catch(()=>saveSoon());
  });
  all('[data-delete-shuttle-tube]').forEach(button=>button.onclick=freshShuttleClick(()=>{
    if(!isHost)return;
    const tube=tubes.find(row=>row.id===button.dataset.deleteShuttleTube);
    if(!tube||!confirm(`確定刪除球桶「${tube.name}」？\n刪除後仍可從「已刪除球桶」恢復。`))return;
    shuttleClickGuard.arm();
    if(state.shuttleLegacyActiveTubeId===tube.id)state.shuttleLegacyActiveTubeId='';
    state.shuttleTubes=softDeleteShuttleTube(tubes,tube.id,new Date().toISOString());
    if(expandedShuttleTubeId===tube.id)expandedShuttleTubeId='';
    updateUseShuttleButtons();renderShuttleTubeManager();saveShuttleChange();
  }));
  all('[data-finish-shuttle-tube]').forEach(button=>button.onclick=freshShuttleClick(()=>{
    if(!isHost)return;
    const tube=tubes.find(row=>row.id===button.dataset.finishShuttleTube);
    if(!tube||!confirm(`確定結束球桶「${tube.name}」？\n結束後會保留價格、剩餘顆數與該場次球費記錄。`))return;
    shuttleClickGuard.arm();
    state.shuttleLegacyActiveTubeId='';
    state.shuttleTubes=finishShuttleTube(tubes,tube.id,new Date().toISOString());
    updateUseShuttleButtons();renderShuttleTubeManager();saveShuttleChange();
  }));
  all('[data-restore-shuttle-tube]').forEach(button=>button.onclick=freshShuttleClick(()=>{
    if(!isHost)return;
    const tube=tubes.find(row=>row.id===button.dataset.restoreShuttleTube);
    if(!tube||!confirm(`恢復球桶「${tube.name}」？`))return;
    shuttleClickGuard.arm();
    state.shuttleTubes=restoreShuttleTube(tubes,tube.id);
    updateUseShuttleButtons();renderShuttleTubeManager();saveShuttleChange();
  }));
}
function openShuttleTubeManager(){
  if(!isHost)return;
  renderShuttleTubeManager();
  $('shuttleTubeModal').classList.remove('hidden');
}
function addPendingShuttleTube(name,price,totalShuttles=12){
  if(normalizeShuttleTubes(state.shuttleTubes).some(tube=>tube.status==='pending')){alert('已有一桶等待開始使用，請先啟用或刪除後再建立。');return false}
  const tube=createShuttleTube({id:randomToken(),name,price,totalShuttles,status:'pending',createdAt:new Date().toISOString()});
  state.shuttleTubes=normalizeShuttleTubes([tube,...state.shuttleTubes]);
  state.shuttlePresets=rememberShuttlePreset(state.shuttlePresets,{name,price});
  syncShuttleCostNotice(tube);renderShuttleTubeManager();saveShuttleChange();
  return true;
}
function createNewShuttleTube(){
  if(!isHost)return;
  const name=$('shuttleTubeName').value.trim(),price=wholeAmount($('shuttleTubePrice').value),totalShuttles=wholeAmount($('shuttleTubeCount').value);
  if(!name)return alert('請填寫要購買的用球名稱。');
  if(!price)return alert('請填寫球桶價格。');
  if(!totalShuttles||totalShuttles>100)return alert('請填寫每桶球數（1～100 顆）。');
  if(!addPendingShuttleTube(name,price,totalShuttles))return;
  $('shuttleTubeName').value='';$('shuttleTubePrice').value='';$('shuttleTubeCount').value='12';
}
function renderShuttlePresets(){
  const box=$('shuttlePresetList');
  if(!box)return;
  const presets=seedShuttlePresets(state.shuttlePresets,state.shuttleTubes);
  box.classList.toggle('hidden',!presets.length);
  box.innerHTML=presets.length?`<details class="shuttle-preset-section"><summary>常用（${presets.length}）</summary><div class="shuttle-preset-list">${presets.map((preset,index)=>`<span class="shuttle-preset"><button class="btn" type="button" data-shuttle-preset="${index}">${esc(preset.name)} · ${formatMoney(preset.price)} 元</button><button class="shuttle-preset-remove" type="button" aria-label="移除常用 ${esc(preset.name)}" title="移除" data-remove-shuttle-preset="${index}">✕</button></span>`).join('')}</div></details>`:'';
  all('[data-shuttle-preset]').forEach(button=>button.onclick=freshShuttleClick(()=>{
    const preset=presets[Number(button.dataset.shuttlePreset)];
    if(isHost&&preset)addPendingShuttleTube(preset.name,preset.price);
  }));
  all('[data-remove-shuttle-preset]').forEach(button=>button.onclick=freshShuttleClick(()=>{
    const preset=presets[Number(button.dataset.removeShuttlePreset)];
    if(!isHost||!preset||!confirm(`從常用移除「${preset.name}」？`))return;
    state.shuttlePresets=forgetShuttlePreset(presets,preset.name);
    renderShuttlePresets();saveShuttleChange();
  }));
}
let editingAdminNoticeId='';
function setAdminNoticeFeedback(message='',kind=''){
  const feedback=$('adminNoticeFeedback');
  feedback.textContent=message;
  feedback.className=`admin-notice-feedback${message?'':' hidden'}${kind?` ${kind}`:''}`;
}
function renderAdminNoticeManager(){
  const list=$('adminNoticeManagerList'),notices=normalizeAdminNotices(state);
  if(!list)return;
  list.innerHTML=notices.map((notice,index)=>{
    const date=new Date(notice.publishedAt||''),time=!isNaN(date)?date.toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
    return `<article class="admin-notice-manage-item"><div class="admin-notice-manage-copy"><strong>${esc(notice.title)}</strong>${time?`<time>${esc(time)}</time>`:''}<p>${esc(notice.body)}</p></div><div class="admin-notice-manage-actions"><button class="btn notice-order-btn" type="button" data-move-admin-notice="${esc(notice.id)}" data-direction="-1" aria-label="上移" title="上移" ${index===0?'disabled':''}>↑</button><button class="btn notice-order-btn" type="button" data-move-admin-notice="${esc(notice.id)}" data-direction="1" aria-label="下移" title="下移" ${index===notices.length-1?'disabled':''}>↓</button><button class="btn" type="button" data-edit-admin-notice="${esc(notice.id)}">編輯</button><button class="btn danger-outline" type="button" data-delete-admin-notice="${esc(notice.id)}">刪除</button></div></article>`;
  }).join('')||'<div class="admin-notice-empty">目前還沒有事務公告，可直接在下方發布。</div>';
  all('[data-edit-admin-notice]').forEach(button=>button.onclick=()=>loadAdminNoticeEditor(button.dataset.editAdminNotice));
  all('[data-delete-admin-notice]').forEach(button=>button.onclick=()=>deleteAdminNotice(button.dataset.deleteAdminNotice));
  all('[data-move-admin-notice]').forEach(button=>button.onclick=()=>reorderAdminNotice(button.dataset.moveAdminNotice,Number(button.dataset.direction)));
}
function resetAdminNoticeEditor(focus=false){
  editingAdminNoticeId='';
  $('adminNoticeEditorTitle').textContent='發布新公告';
  $('adminNoticeTitle').value='事務通知';
  $('adminNoticeBody').value='';
  $('saveAdminNotice').textContent='發布公告';
  $('cancelAdminNoticeEdit').classList.add('hidden');
  setAdminNoticeFeedback();
  if(focus)setTimeout(()=>$('adminNoticeTitle').focus(),50);
}
function loadAdminNoticeEditor(id,focus=true){
  const old=normalizeAdminNotices(state).find(notice=>notice.id===id);
  if(!old)return alert('找不到這則公告，可能已由其他裝置刪除。');
  editingAdminNoticeId=old.id;
  $('adminNoticeEditorTitle').textContent='編輯公告';
  $('adminNoticeTitle').value=old.title;
  $('adminNoticeBody').value=old.body;
  $('saveAdminNotice').textContent='儲存修改';
  $('cancelAdminNoticeEdit').classList.remove('hidden');
  setAdminNoticeFeedback('正在編輯這則公告。','editing');
  $('adminNoticeEditorPanel').scrollIntoView({block:'nearest',behavior:'smooth'});
  if(focus)setTimeout(()=>$('adminNoticeTitle').focus(),50);
}
function openAdminNoticeManager(id=''){
  if(!isHost)return alert('只有管理員可以發布公告。');
  renderAdminNoticeManager();
  if(id)loadAdminNoticeEditor(id,false);else resetAdminNoticeEditor();
  $('adminNoticeModal').classList.remove('hidden');
}
function closeAdminNoticeManager(){editingAdminNoticeId='';$('adminNoticeModal').classList.add('hidden')}
async function publishAdminNotice(){
  if(!isHost)return alert('只有管理員可以發布公告。');
  const title=$('adminNoticeTitle').value.trim(),body=$('adminNoticeBody').value.trim(),button=$('saveAdminNotice');
  if(button.disabled)return;
  if(!title){$('adminNoticeTitle').focus();return alert('請輸入公告標題。')}
  if(!body){$('adminNoticeBody').focus();return alert('請輸入公告內容。')}
  const notices=normalizeAdminNotices(state),editedId=editingAdminNoticeId,old=editedId?notices.find(notice=>notice.id===editedId):null,wasEditing=!!editedId,record={...old,id:editedId||randomToken(),title:title.slice(0,40),body:body.slice(0,500),publishedAt:old?.publishedAt||new Date().toISOString()};
  if(wasEditing&&!old)return alert('這則公告已由其他裝置刪除，請取消編輯後重新新增。');
  setAdminNotices(wasEditing?notices.map(notice=>notice.id===editedId?record:notice):[record,...notices]);
  renderDashboard();
  button.disabled=true;button.textContent=wasEditing?'儲存中…':'新增中…';
  try{
    await saveNow();
    resetAdminNoticeEditor();
    renderAdminNoticeManager();
    setAdminNoticeFeedback(wasEditing?'公告已修改並同步到所有裝置。':'公告已發布並同步到所有裝置。','success');
  }catch(error){
    saveSoon();
    setAdminNoticeFeedback(`公告已保留，正在等待重新同步：${formatError(error)}`,'error');
  }finally{
    button.disabled=false;button.textContent=editingAdminNoticeId?'儲存修改':'發布公告';
  }
}
async function reorderAdminNotice(id,direction){
  if(!isHost)return;
  const before=normalizeAdminNotices(state),moved=moveAdminNotice(before,id,direction);
  if(moved.every((notice,index)=>notice.id===before[index]?.id))return;
  setAdminNotices(moved);renderDashboard();renderAdminNoticeManager();
  try{await saveNow();setAdminNoticeFeedback('公告順序已更新。','success')}
  catch(error){setAdminNotices(before);renderDashboard();renderAdminNoticeManager();setAdminNoticeFeedback(`排序失敗：${formatError(error)}`,'error')}
}
async function deleteAdminNotice(id=''){
  if(!isHost)return alert('只有管理員可以刪除公告。');
  const notices=normalizeAdminNotices(state),target=notices.find(notice=>notice.id===(id||notices[0]?.id));
  if(!target)return alert('目前沒有可刪除的公告。');
  if(!confirm(`確定刪除公告「${target.title}」？`))return;
  const before=notices,wasEditing=editingAdminNoticeId===target.id;
  setAdminNotices(notices.filter(notice=>notice.id!==target.id));renderDashboard();renderAdminNoticeManager();
  try{
    await saveNow();
    if(wasEditing)resetAdminNoticeEditor();
    renderAdminNoticeManager();
    setAdminNoticeFeedback('公告已刪除。','success');
  }catch(error){
    setAdminNotices(before);renderDashboard();renderAdminNoticeManager();
    if(wasEditing)loadAdminNoticeEditor(target.id,false);
    setAdminNoticeFeedback(`刪除失敗，公告已保留：${formatError(error)}`,'error');
  }
}
function snapshotSessionFee(){
  const event=currentSessionEvent(),playerIds=sessionPlayedParticipantIds(),costs=sessionCombinedCosts(event);
  if(!event||!costs.share||!playerIds.length)return null;
  const updated=cleanNextEvent({...event,sessionFee:{amount:costs.share,playerIds,noticeAt:new Date().toISOString()}});
  state.nextEvents=upsertNextEvent(normalizeNextEvents(state),updated);
  if(state.nextEvent&&nextEventIdentity(state.nextEvent)===updated.id)state.nextEvent=updated;
  return{eventId:updated.id,noticeAt:updated.sessionFee.noticeAt};
}
async function sessionFeePushMessage(notice){
  if(!notice)return'';
  try{
    const result=await pushApi('session-fee-notice',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({roomId,hostToken,noticeId:notice.noticeAt})});
    if(result.failed)return `\n繳費通知已送達 ${result.sent} 台裝置，另有 ${result.failed} 台暫時未送達。`;
    return result.sent?`\n已推送繳費通知給 ${result.sent} 台裝置。`:'\n出賽球員目前沒有已開啟通知的裝置。';
  }catch(error){return `\n繳費通知暫時未送出：${error.message||'請稍後再試。'}`}
}
async function syncCompletedSession(){
  if(!isHost||!roomRef)return;
  const buttons=['syncSessionScore','resultSyncSessionBtn','roomSyncSessionBtn'].map(id=>$(id)).filter(Boolean);
  if(buttons.some(button=>button.disabled))return;
  for(const button of buttons){button.disabled=true;button.textContent='同步中'}
  try{
    await slimRoomHistoryIfNeeded();
    await saveNow();
    archiveUnsyncedHistory();
    setSync('已同步','online');
    showScoreRemoteIndicator('已同步',{duration:1200,icon:'✓'});
  }catch{
    setSync('同步失敗','error');
    showScoreRemoteIndicator('同步失敗',{duration:1600,icon:'⚠'});
  }finally{
    for(const button of buttons){button.disabled=false;button.textContent='同步'}
  }
}
async function endTodaySession(triggerButton=null){
  if(!isHost)return;
  if(!confirm('確定結束今日球局？\n\n系統會先同步並建立完整備份，再清除目前比分、下一場叫號、出席與候場；已完成的比賽紀錄會保留。'))return;
  const button=triggerButton||$('endSessionBtn'),originalText=button?.textContent||'結束今日球局',beforeEnd=structuredClone(state);
  let backupCreated=false;
  if(button){button.disabled=true;button.textContent='同步與備份中…'}
  try{
    setSync('同步與備份中');
    const feeNotice=snapshotSessionFee();
    await slimRoomHistoryIfNeeded();
    await saveNow();
    await createCloudBackup('session',{silent:true,system:true});
    backupCreated=true;
    state.match={...initialState().match,syncEpoch:nextMatchEpoch(state.match),scorerDevice:scoreDeviceId};
    state.matchRollback=null;
    state.nextCall=null;
    state.attendance=[];
    state.court=[];
    state.waitingQueue=[];
    state.queueDraftChosen=[];
    state.priority=null;
    state.lastLoserReplayPlayerId=null;
    $('resultModal').classList.add('hidden');
    renderAll();
    await saveNewMatchCheckpointNow();
    setSync('已結束並備份','online');
    await loadBackups().catch(()=>{});
    const feeMessage=await sessionFeePushMessage(feeNotice);
    alert(`今日球局已結束並完成同步備份，總覽已顯示目前沒有進行中的比賽。${feeMessage}`);
  }catch(error){
    state=beforeEnd;
    rememberLatestLiveMatch();
    renderAll();
    setSync('結束球局失敗','error');
    alert(`結束球局未完成，今日資料仍完整保留。${backupCreated?'備份已建立，但清除同步失敗。':'同步或備份失敗。'}\n\n${formatError(error)}`);
  }finally{
    if(button){button.textContent=originalText;button.disabled=false}
    renderDashboard();
  }
}

$('clearHistory').onclick=clearAllHistory;$('addPollOption').onclick=addPollOption;$('submitVote').onclick=submitPollVote;$('confirmNextEvent').onclick=confirmNextEvent;$('clearNextEvent').onclick=clearNextEvent;$('monthPick').value=localMonthKey();$('monthPick').onchange=renderStats;$('thisMonthBtn').onclick=()=>{$('monthPick').value=localMonthKey();renderStats()};$('createRoom').onclick=createRoom;$('joinRoom').onclick=()=>enterRoom($('joinCode').value);$('favoriteRoomBtn').onclick=()=>{const r=roomRecord(roomId)||rememberRoom(roomId,isHost);updateRoomRecord(roomId,{favorite:!r.favorite})};$('renameRoomBtn').onclick=()=>{const r=roomRecord(roomId)||rememberRoom(roomId,isHost),name=prompt('替這台裝置上的球局取一個名稱：',r.name||'7B 羽球團');if(name===null)return;updateRoomRecord(roomId,{name:name.trim().slice(0,30)})};$('autoReturnRoom').checked=localStorage.getItem(ROOM_AUTO_KEY)==='1';$('autoReturnRoom').onchange=()=>localStorage.setItem(ROOM_AUTO_KEY,$('autoReturnRoom').checked?'1':'0');$('adminLoginBtn').onclick=async()=>{const pin=prompt('輸入管理員 PIN：');if(pin===null)return;const h=await sha256(pin.trim());if(!adminPinHash||h!==adminPinHash)return alert('PIN 不正確。');hostToken=(await getDoc(roomRef)).data().hostToken;localStorage.setItem(hostKey(roomId),hostToken);isHost=true;$('roleBadge').textContent='管理員';$('roleBadge').className='pill host';$('viewerNote').classList.add('hidden');applyRole();broadcastScorerTab();renderAll();alert('已切換為管理員模式。')};$('qrBtn').onclick=()=>{const url=currentUrl();$('qrImage').src='https://api.qrserver.com/v1/create-qr-code/?size=300x300&data='+encodeURIComponent(url);$('qrRoomCode').textContent='房間代碼：'+roomId;$('qrModal').classList.remove('hidden')};$('closeQr').onclick=()=>$('qrModal').classList.add('hidden');$('claimPlayer').onclick=async()=>{const p=player(editId);if(!p)return;if(p.ownerHash&&p.ownerHash!==selfHash&&!confirm(`「${p.name}」目前綁定在另一台裝置。確定這是你的資料，並改綁到目前裝置嗎？`))return;const updated={...p,ownerHash:selfHash};await saveSelfPlayer(updated);$('selfNote').textContent=`你已認領「${p.name}」，現在可在這台裝置修改姓名、球拍與備註。`;$('selfNote').classList.remove('hidden');state.roster=state.roster.map(x=>x.id===p.id?updated:x);updateProfilePermissions();renderRoster()};$('joinCode').onkeydown=e=>{if(e.key==='Enter')enterRoom(e.target.value)};$('leaveBtn').onclick=()=>{if(unsubscribe)unsubscribe();sessionStorage.setItem(ROOM_SKIP_AUTO_ONCE,'1');history.replaceState(null,'',location.pathname);location.reload()};$('shareBtn').onclick=async()=>{const url=currentUrl();try{await navigator.clipboard.writeText(url);alert(`觀看網址已複製。\n房間代碼：${roomId}`)}catch{prompt('複製觀看網址：',url)}};$('openPollReminder').onclick=()=>page(6);all('.tab').forEach(b=>b.onclick=()=>page(+b.dataset.page));$('addPlayer').onclick=()=>{const n=$('newName').value.trim();if(!n)return;if(state.roster.some(p=>p.name===n))return alert('已有相同姓名');state.roster.push({id:randomToken(),name:n,voiceName:defaultVoiceName(n),avatar:'',racket:'',racketTension:'',racketString:'',backupRacket:'',backupTension:'',backupString:'',rackets:[],note:'',favorite:false,ownerHash:''});$('newName').value='';renderAll();saveSoon()};$('allAttend').onclick=()=>{state.attendance=state.roster.map(p=>p.id);reconcileWaitingQueue();renderAll();saveSoon()};$('clearAttend').onclick=()=>{state.attendance=[];state.court=[];state.waitingQueue=[];state.queueDraftChosen=[];state.priority=null;renderAll();saveSoon()};$('goCourt').onclick=()=>{if(state.attendance.length<4)return alert('至少需要四位出席球員');if(state.court.length<4)state.court=state.attendance.slice(0,4);reconcileWaitingQueue(state.court);renderAll();page(3);saveSoon()};$('randomCourt').onclick=()=>{state.court=shuffle(state.attendance).slice(0,4);reconcileWaitingQueue(state.court);renderAll();saveSoon()};$('target').onchange=()=>{state.rules.target=Math.max(1,+$('target').value||11);saveSoon()};$('cap').onchange=()=>{state.rules.cap=Math.max(state.rules.target,+$('cap').value||15);saveSoon()};$('deuce').onchange=()=>{state.rules.deuce=$('deuce').value==='1';saveSoon()};$('startMatch').onclick=()=>startMatch();$('startPracticeMatch').onclick=()=>startMatch({practice:true});$('resumeScore').onclick=()=>{if(!isHost||!state.match.active)return;claimScoring()};function addPoint(team){if(!isHost||state.match.winner!==null)return;dismissOfficialStartIndicator();state.match.rallies.push(team);replay()}const scoreSideA=$('namesA').closest('.score-side'),scoreSideB=$('namesB').closest('.score-side');scoreSideA.classList.add('clickable');scoreSideB.classList.add('clickable');scoreSideA.onclick=()=>addPoint(0);scoreSideB.onclick=()=>addPoint(1);$('scoreA').onclick=e=>{e.stopPropagation();addPoint(0)};$('scoreB').onclick=e=>{e.stopPropagation();addPoint(1)};$('undo').onclick=()=>{if(state.match.rallies.length){state.match.rallies.pop();replay()}};$('minusA').onclick=()=>{const i=state.match.rallies.lastIndexOf(0);if(i>=0){state.match.rallies.splice(i,1);replay()}};$('minusB').onclick=()=>{const i=state.match.rallies.lastIndexOf(1);if(i>=0){state.match.rallies.splice(i,1);replay()}};$('exitScore').onclick=()=>{scoreViewRequested=false;renderScore()};$('abandonMatch').onclick=abandonMatch;$('shuffleNext').onclick=()=>{const vals=shuffle([0,1,2,3].map(i=>$('n'+i).value));vals.forEach((v,i)=>{$('n'+i).value=v});updatePriority()};$('startNext').onclick=()=>startNext({practice:!!state.match.practice});$('startNextPractice').onclick=()=>startNext({practice:true});$('closeResult').onclick=()=>{dismissedResultKey=currentResultKey();$('resultModal').classList.add('hidden')};$('editName').addEventListener('input',()=>profileDirty.name=true);$('editNote').addEventListener('input',()=>profileDirty.note=true);$('addRacketBtn').onclick=addProfileRacket;$('racketEditorList').addEventListener('input',event=>{const el=event.target;if(!el?.dataset?.racketField)return;updateRacketDraftField(Number(el.dataset.racketIndex),el.dataset.racketField,el.value)});$('racketEditorList').addEventListener('change',event=>{const el=event.target;if(!el?.dataset?.racketField)return;updateRacketDraftField(Number(el.dataset.racketIndex),el.dataset.racketField,el.value)});$('racketEditorList').addEventListener('click',event=>{const save=event.target.closest('[data-racket-save]');if(save){event.preventDefault();void saveEdit();return}const btn=event.target.closest('[data-racket-remove]');if(!btn)return;event.preventDefault();removeProfileRacket(Number(btn.dataset.racketRemove))});$('editPhoto').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;try{pendingAvatar=await compressPhoto(file);refreshProfilePreview()}catch(err){alert(err.message||'照片處理失敗')}e.target.value=''};$('removePhoto').onclick=()=>{pendingAvatar='';refreshProfilePreview()};$('saveEdit').onclick=saveEdit;$('deletePlayer').onclick=()=>{if(!confirm('刪除這位球員？'))return;state.roster=state.roster.filter(p=>p.id!==editId);state.attendance=state.attendance.filter(x=>x!==editId);state.court=state.court.filter(x=>x!==editId);state.waitingQueue=state.waitingQueue.filter(x=>x!==editId);state.queueDraftChosen=state.queueDraftChosen.filter(x=>x!==editId);$('editModal').classList.add('hidden');renderAll();saveSoon()};$('closeEdit').onclick=()=>$('editModal').classList.add('hidden');$('playerSearch').addEventListener('input',renderRoster);$('playerSort').addEventListener('change',renderRoster);document.addEventListener('dblclick',e=>e.preventDefault(),{passive:false});
function replaceGenderControl(button,label,enabled,action,scoreButton){
  const view=$('scoreView');
  const immersive=!!view&&(view.classList.contains('immersive-mode')||document.fullscreenElement===view||document.webkitFullscreenElement===view);
  const next=document.createElement('button');
  next.id=button.id;
  next.type='button';
  next.className='btn'+(button.classList.contains('host-only')?' host-only':'')+(enabled?' gender-on':'')+(button.classList.contains('hidden')?' hidden':'');
  next.dataset.painted=enabled?'on':'off';
  next.setAttribute('aria-pressed',enabled?'true':'false');
  next.setAttribute('aria-label',action);
  next.title=action;
  next.textContent=label;
  next.onclick=toggleGenderGrouping;
  if(scoreButton){
    next.style.color=enabled?'#17120e':'#fff';
    next.style.backgroundColor=enabled?'#ffe14f':'rgba(12,18,24,.72)';
    next.style.transform='none';
    next.style.webkitTransform='none';
    next.style.backdropFilter='none';
    next.style.webkitBackdropFilter='none';
    if(immersive){
      next.style.position='absolute';
      next.style.left='0';
      next.style.right='0';
      next.style.bottom='calc(10px + env(safe-area-inset-bottom))';
      next.style.marginInline='auto';
      next.style.zIndex='130';
      next.style.width='max-content';
    }
  }
  button.replaceWith(next);
}
function updateGenderGroupingToggle(){
  const enabled=genderGroupingActive(state.rules,localDateKey());
  const select=$('genderGrouping');
  if(select)select.value=enabled?'1':'0';
  const label=enabled?'性別開':'性別關';
  const action=enabled?'關閉性別分組':'開啟性別分組';
  const view=$('scoreView');
  if(view)view.dataset.gender=enabled?'on':'off';
  const center=document.querySelector('#scoreView .score-center');
  if(center)center.dataset.gender=enabled?'on':'off';
  const live=$('scoreGenderLive');
  const bindLive=node=>{if(node)node.onclick=event=>{event.stopPropagation();toggleGenderGrouping()};};
  if(live&&live.textContent!==label){
    const next=document.createElement('button');
    next.type='button';
    next.id='scoreGenderLive';
    next.textContent=label;
    bindLive(next);
    live.replaceWith(next);
  }else if(live){live.textContent=label;bindLive(live)}
  for(const id of ['scoreGenderGrouping','resultGenderGrouping']){
    const button=$(id);
    if(!button)continue;
    const immersive=id==='scoreGenderGrouping'&&!!view&&(view.classList.contains('immersive-mode')||document.fullscreenElement===view||document.webkitFullscreenElement===view);
    const placed=!immersive||button.style.position==='absolute';
    if(button.dataset.painted===(enabled?'on':'off')&&button.textContent===label&&placed)continue;
    replaceGenderControl(button,label,enabled,action,id==='scoreGenderGrouping');
  }
}
function applyGenderGrouping(enabled){
  state.rules.genderGroupingEnabled=!!enabled;
  state.rules.genderGroupingOffDate=enabled?'':localDateKey();
  state.rules.genderGroupingEpoch=(Number(state.rules.genderGroupingEpoch)||0)+1;
  const court=uniqueIds(state.court.filter(Boolean));
  if(enabled&&normalizeMatchFormat(state.matchFormat)!==MATCH_FORMAT_SINGLES&&court.length===4&&!matchInProgress(state.match)){
    const safe=teammateSafeLineup(court);
    if(safe.join('|')!==state.court.join('|')){state.court=safe;reconcileWaitingQueue(state.court);bumpLineupRevision();renderCourt();void persistLineupNow()}
  }
  const resultOpen=!!state.match?.active&&state.match.winner!==null&&!$('resultModal').classList.contains('hidden');
  if(resultOpen&&normalizeMatchFormat(state.match.format)!==MATCH_FORMAT_SINGLES){
    const selected=selectedNextLineup(state.match.format);
    if(selected.length===4&&new Set(selected).size===4){
      const before=selected.join('|');
      updatePriority();
      if(isHost&&selectedNextLineup(state.match.format).join('|')!==before){bumpLineupRevision();void persistLineupNow()}
    }
  }
  updateGenderGroupingToggle();
  if(state.match?.active)renderScore();
  requestAnimationFrame(()=>updateGenderGroupingToggle());
  saveGenderGrouping();
}
function hostCanApplyGenderToggle(){
  if(!isHost||requestedAndroidRemote)return false;
  const showing=!$('scoreView').classList.contains('hidden')||!$('resultModal').classList.contains('hidden');
  return showing||ownsScoring(state.match,scoreDeviceId);
}
function applyRemoteGenderGrouping(command,{initial=false,skipAge=false}={}){
  if(initial||requestedAndroidRemote||!isHost||!hostCanApplyGenderToggle())return false;
  if(!skipAge){
    const pressed=timestampMillis(command?.clientCreatedAt)||timestampMillis(command?.createdAt);
    if(!Number.isFinite(pressed)||pressed<Date.now()-REMOTE_COMMAND_MAX_AGE_MS||pressed>Date.now()+180000)return false;
  }
  const commandId=String(command?.id||'');
  const label=()=>genderGroupingActive(state.rules,localDateKey())?'性別開':'性別關';
  if(commandId&&(commandId===genderRemoteToggleSeen||state.rules.genderGroupingCommandId===commandId)){updateGenderGroupingToggle();showScoreRemoteIndicator(label(),{duration:1200});return true}
  toggleGenderGrouping(commandId);
  showScoreRemoteIndicator(label(),{duration:1200});
  return true;
}
function toggleGenderGrouping(commandId=''){if(!isHost)return;if(commandId){state.rules.genderGroupingCommandId=commandId;genderRemoteToggleSeen=commandId;genderRemoteToggleArmed=true}applyGenderGrouping(!genderGroupingActive(state.rules,localDateKey()))}
$('genderGrouping').onchange=()=>applyGenderGrouping($('genderGrouping').value==='1');
$('scoreGenderGrouping').onclick=toggleGenderGrouping;
$('resultGenderGrouping').onclick=toggleGenderGrouping;
if($('scoreGenderLive'))$('scoreGenderLive').onclick=toggleGenderGrouping;
const fastTapGuard=createFastTapGuard();
document.addEventListener('pointerdown',event=>{fastTapGuard.pointerDown(event)},{capture:true,passive:true});
document.addEventListener('pointercancel',()=>{fastTapGuard.pointerCancel()},{capture:true,passive:true});
document.addEventListener('pointerup',event=>{
  const button=fastTapGuard.pointerUp(event);if(!button)return;
  fastTapGuard.beginDispatch();try{button.click()}finally{fastTapGuard.endDispatch()}
},{capture:true,passive:true});
document.addEventListener('click',event=>{
  if(!fastTapGuard.consumeClick())return;
  event.preventDefault();event.stopImmediatePropagation();
},{capture:true,passive:false});
$('leaveBtn').addEventListener('click',()=>{localStorage.setItem(ROOM_STAY_LOGGED_OUT_KEY,'1');localStorage.setItem(ROOM_AUTO_KEY,'0');liveScoreUnsubscribe?.();stopRemoteControlChannels();chatUnsubscribe?.()},{capture:true});
$('sendChat').onclick=sendChatMessage;
$('claimPlayer').onclick=claimEditedPlayer;
$('chatClaimHelp').onclick=()=>{
  page(1);
  alert('請點選自己的球員卡，再按「這是我／認領資料」。認領完成後，聊天室會固定使用該身分。');
};
$('chatMentionToggle').onclick=()=>{
  const panel=$('chatMentionPanel'),opening=panel.classList.contains('hidden');
  panel.classList.toggle('hidden',!opening);
  $('chatMentionToggle').setAttribute('aria-expanded',opening?'true':'false');
  if(opening)renderChatMentionList();
};
$('chatMediaFile').addEventListener('change',event=>{
  const file=event.target.files?.[0];event.target.value='';
  if(file)void chooseChatMedia(file);
});
$('chatComposer').addEventListener('input',()=>{
  resizeChatComposer();syncChatMentionIdsFromComposer();renderChatMentionList();renderChatAutocomplete();updateChatSendButton();syncChatKeyboardViewport();
});
$('chatComposer').addEventListener('focus',()=>setTimeout(syncChatKeyboardViewport,80));
$('chatComposer').addEventListener('blur',()=>setTimeout(syncChatKeyboardViewport,180));
$('chatComposer').addEventListener('keydown',event=>{
  const autocomplete=$('chatAutocomplete'),suggestion=autocomplete.querySelector('[data-chat-autocomplete]');
  if(!autocomplete.classList.contains('hidden')&&suggestion&&!event.ctrlKey&&!event.metaKey&&(event.key==='Enter'||event.key==='Tab')){
    event.preventDefault();suggestion.click();return;
  }
  if(event.key==='Escape'&&!autocomplete.classList.contains('hidden')){event.preventDefault();closeChatAutocomplete();return}
  if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();sendChatMessage()}
});
window.visualViewport?.addEventListener('resize',syncChatKeyboardViewport);
window.visualViewport?.addEventListener('scroll',syncChatKeyboardViewport);
$('editGender').addEventListener('change',()=>profileDirty.gender=true);
$('editBirthday').addEventListener('input',()=>profileDirty.birthday=true);
$('addPlayer').onclick=addPlayerRecord;
$('closeEdit').onclick=requestClosePlayerModal;
$('closeEditTop').onclick=requestClosePlayerModal;
$('editModal').addEventListener('click',event=>{if(event.target===$('editModal'))requestClosePlayerModal()});
$('editModal').addEventListener('click',toggleProfileDetails);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('editModal').classList.contains('hidden'))requestClosePlayerModal()});
$('deletePlayer').onclick=()=>{
  const record=player(editId),result=deletePlayerFromState(state,editId);
  if(result.reason==='active-match')return alert('這位球員正在未結束的比賽中，請先完成或撤銷該場比賽後再刪除。');
  if(!result.deleted||!record)return;
  if(!confirm(`刪除「${record.name}」？\n\n球員會從名單、出席與候場移除；既有比賽仍會保留姓名。`))return;
  state=result.state;closePlayerModal();renderAll();saveSoon();
};
$('clearAttend').onclick=()=>{state.attendance=[];state.court=[];state.waitingQueue=[];state.queueDraftChosen=[];state.priority=null;state.lastLoserReplayPlayerId=null;bumpLineupRevision();renderAll();void persistLineupNow();saveSoon()};
$('goCourt').onclick=()=>{
  const eligible=selectablePlayerIds(),needed=matchPlayerCount(state.matchFormat),countText=needed===2?'兩':'四';
  if(eligible.length<needed)return alert(`至少需要${countText}位出席球員`);
  const current=uniqueIds(state.court.length>=needed?state.court:eligible.slice(0,needed)).slice(0,needed);
  state.court=needed===2?current:teammateSafeLineup(current,{randomize:state.court.length<needed});
  reconcileWaitingQueue(state.court);renderAll();page(3);saveSoon();
};
$('randomCourt').onclick=()=>{
  const needed=matchPlayerCount(state.matchFormat),players=shuffle(selectablePlayerIds()).slice(0,needed);
  state.court=needed===2?players:teammateSafeLineup(players,{randomize:true});
  reconcileWaitingQueue(state.court);renderAll();saveSoon();
};
$('regroupCourt').onclick=()=>{
  const court=uniqueIds(state.court.filter(Boolean));
  if(normalizeMatchFormat(state.matchFormat)===MATCH_FORMAT_SINGLES||court.length!==4||matchInProgress(state.match))return;
  state.court=teammateSafeLineup(court,{randomize:true,regroup:true});
  reconcileWaitingQueue(state.court);bumpLineupRevision();renderAll();void persistLineupNow();saveSoon();
};
$('shuffleNext').onclick=()=>{
  const format=state.match.format,indices=nextSelectIndices(format),selected=selectedNextLineup(format),vals=normalizeMatchFormat(format)===MATCH_FORMAT_SINGLES?shuffle(selected):teammateSafeLineup(selected,{randomize:true});
  vals.forEach((value,index)=>{$('n'+indices[index]).value=value});
  updatePriority();
};
$('formatDoubles').onclick=()=>setMatchFormat('doubles');
$('formatSingles').onclick=()=>setMatchFormat('singles');
$('statsFormat').onchange=renderStats;
async function returnFromResultToCourt(){
  dismissedResultKey=currentResultKey();
  $('resultModal').classList.add('hidden');
  scoreViewRequested=false;
  await exitScoreFullscreen();
  renderScore();
  page(3);
}
async function endFinishedMatchAndReturnToCourt(){
  const m=state.match;
  if(isHost&&!requestedAndroidRemote&&m?.active&&m.winner!==null){
    rememberReplacedRemoteMatch();
    state.match={...initialState().match,format:normalizeMatchFormat(m.format),syncEpoch:nextMatchEpoch(m),scorerDevice:scoreDeviceId};
    state.matchRollback=null;
    dismissedResultKey='';
  }
  $('resultModal').classList.add('hidden');
  scoreViewRequested=false;
  await exitScoreFullscreen();
  if(isHost&&!requestedAndroidRemote)checkpointNewMatch();
  renderAll();
  page(3);
}
$('closeResult').onclick=returnFromResultToCourt;
$('endMatchBtn').onclick=endFinishedMatchAndReturnToCourt;
$('returnPreviousMatch').onclick=returnToPreviousMatch;
$('undoFinishedMatch').onclick=()=>{if(state.match.rallies.length)performScoreRemoteAction('undo',{announce:false})};
$('closeAchievement').onclick=closeAchievement;$('closeBirthdayWish').onclick=closeBirthdayWish;
$('profileBadges').onclick=event=>{const button=event.target.closest('[data-badge-index]');if(button)showAchievementDetail(Number(button.dataset.badgeIndex))};
$('saveMatchReplay').onclick=saveMatchReplayPlaylist;
$('clearMatchReplay').onclick=clearMatchReplayPlaylist;
$('matchReplayUrl').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();saveMatchReplayPlaylist()}});
$('matchReplayTitle').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();saveMatchReplayPlaylist()}});
$('newRoomMenuBtn').onclick=()=>{if(confirm('建立另一個全新球局房間？\n目前房間不會被刪除。'))createRoom()};
$('backupCenterBtn').onclick=()=>page(7);
$('deviceSyncBtn').onclick=()=>setupDeviceSync().catch(error=>alert(formatError(error)));
$('landingDeviceSyncBtn').onclick=()=>setupDeviceSync().catch(error=>showRoomCreationError(formatError(error)));
$('copyDeviceSyncBtn').onclick=copyDeviceSyncCode;
$('systemInboxBtn').onclick=()=>openSystemInbox();
$('closeSystemInbox').onclick=closeSystemInbox;
$('systemInboxModal').addEventListener('click',event=>{if(event.target===$('systemInboxModal'))closeSystemInbox()});
$('adminNoticeManagerBtn').onclick=()=>openAdminNoticeManager();
$('recruitingMessageBtn').onclick=()=>openRecruitingDialog();
$('closeRecruitingMessage').onclick=closeRecruitingDialog;
$('copyRecruitingMessage').onclick=copyRecruitingMessage;
$('shuttleTubeManagerBtn').onclick=openShuttleTubeManager;
$('eventPackingMemoBtn').onclick=openEventPackingMemo;
$('closeEventPackingMemo').onclick=()=>$('eventPackingMemoModal').classList.add('hidden');
$('eventPackingMemoModal').addEventListener('click',event=>{if(event.target===$('eventPackingMemoModal'))$('eventPackingMemoModal').classList.add('hidden')});
$('eventPackingMemoList').addEventListener('change',event=>{const input=event.target.closest('[data-packing-index]');if(!input)return;const memo=loadEventPackingMemo(),item=memo.items[Number(input.dataset.packingIndex)],checked=new Set(memo.checked);input.checked?checked.add(item):checked.delete(item);saveEventPackingMemo({...memo,checked:[...checked]});renderEventPackingMemo();void syncPackingReminderItems()});
$('eventPackingMemoList').addEventListener('click',event=>{const edit=event.target.closest('[data-edit-packing-index]'),remove=event.target.closest('[data-delete-packing-index]');if(edit){const memo=loadEventPackingMemo(),index=Number(edit.dataset.editPackingIndex),before=memo.items[index],name=prompt('編輯物品名稱：',before);if(name===null)return;const next=name.trim();if(!next)return alert('物品名稱不能留白。');if(memo.items.some((item,i)=>i!==index&&item.toLocaleLowerCase('zh-Hant')===next.toLocaleLowerCase('zh-Hant')))return alert('清單已有相同物品。');memo.items[index]=next.slice(0,30);memo.checked=memo.checked.map(item=>item===before?memo.items[index]:item);saveEventPackingMemo(memo);renderEventPackingMemo();void syncPackingReminderItems();return}if(remove){const memo=loadEventPackingMemo(),index=Number(remove.dataset.deletePackingIndex),item=memo.items[index];if(!confirm(`移除「${item}」？`))return;memo.items.splice(index,1);memo.checked=memo.checked.filter(value=>value!==item);saveEventPackingMemo(memo);renderEventPackingMemo();void syncPackingReminderItems()}});
$('addPackingItem').onclick=()=>{const input=$('newPackingItem'),name=input.value.trim(),memo=loadEventPackingMemo();if(!name)return;if(memo.items.some(item=>item.toLocaleLowerCase('zh-Hant')===name.toLocaleLowerCase('zh-Hant')))return alert('清單已有相同物品。');memo.items.push(name.slice(0,30));saveEventPackingMemo(memo);input.value='';renderEventPackingMemo();void syncPackingReminderItems()};
$('newPackingItem').onkeydown=event=>{if(event.key==='Enter')$('addPackingItem').click()};
$('resetEventPackingMemo').onclick=()=>{const memo=loadEventPackingMemo();saveEventPackingMemo({...memo,checked:[]});renderEventPackingMemo();void syncPackingReminderItems()};
$('packingReminderToggle').onchange=event=>updatePackingReminder(event.target.checked);
$('packingReminderMinutes').onchange=event=>updatePackingReminder(true,Number(event.target.value));
$('scoreUseShuttle').onclick=()=>useOneShuttle();
$('resultUseShuttle').onclick=()=>useOneShuttle();
$('resultReturnShuttle').onclick=()=>returnOneShuttle();
$('resultShuttleUsed')?.addEventListener('input',event=>{event.currentTarget.dataset.shuttleEdited='1'});
$('resultShuttleUsed')?.addEventListener('change',applyResultShuttleUsed);
$('resultShuttleRemaining')?.addEventListener('input',event=>{event.currentTarget.dataset.shuttleEdited='1'});
$('resultShuttleRemaining')?.addEventListener('change',applyResultShuttleRemaining);
for(const id of ['resultShuttleUsed','resultShuttleRemaining'])$(id)?.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur()}});
$('closeShuttleTubeManager').onclick=()=>$('shuttleTubeModal').classList.add('hidden');
$('createShuttleTube').onclick=createNewShuttleTube;
$('shuttleTubePrice').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();createNewShuttleTube()}});
$('shuttleTubeModal').addEventListener('click',event=>{if(event.target===$('shuttleTubeModal'))$('shuttleTubeModal').classList.add('hidden')});
$('newAdminNotice').onclick=()=>resetAdminNoticeEditor(true);
$('saveAdminNotice').onclick=publishAdminNotice;
$('cancelAdminNoticeEdit').onclick=()=>resetAdminNoticeEditor(true);
$('closeAdminNotice').onclick=closeAdminNoticeManager;
$('adminNoticeBody').addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter')publishAdminNotice()});
$('endSessionBtn').onclick=()=>endTodaySession($('endSessionBtn'));
$('resultEndSessionBtn').onclick=()=>endTodaySession($('resultEndSessionBtn'));
$('syncSessionScore').onclick=()=>syncCompletedSession();
$('resultSyncSessionBtn').onclick=()=>syncCompletedSession();
$('roomSyncSessionBtn').onclick=()=>syncCompletedSession();
$('closeSessionFee').onclick=closeSessionFeeModal;
if($('editNextEventFromPoll'))$('editNextEventFromPoll').onclick=()=>openNextEventEditor(primaryNextEvent()?.id||'');
$('closeNextEventEditor').onclick=closeNextEventEditor;
$('cancelNextEventEdits').onclick=closeNextEventEditor;
$('saveNextEventEdits').onclick=saveNextEventEdits;
$('editNextEventRentalTotal').addEventListener('input',updateNextEventEditFeePreview);
initTime24Picker('editNextEventTime');
initTime24Picker('editNextEventEndTime');
$('editNextEventParticipants').addEventListener('input',updateNextEventCreateDefaults);
$('editNextEventParticipants').addEventListener('change',clampParticipantCountToChoices);
$('editNextEventTime').addEventListener('change',updateNextEventCreateEndTimeDefault);
for(const id of ['editNextEventTransferBankCode','editNextEventTransferAccount'])for(const type of ['input','change'])$(id).addEventListener(type,()=>syncNextEventTransferPanel());
$('editNextEventLocation').addEventListener('input',()=>updateMapPreview('editNextEventLocation','editNextEventLocationMap'));
$('savePollVenue').onclick=()=>saveFavoriteVenue('pollNote');
$('saveConfirmVenue').onclick=()=>saveFavoriteVenue('confirmLocation');
$('saveEditVenue').onclick=()=>saveFavoriteVenue('editNextEventLocation');
$('saveConfirmTransferDetails').onclick=()=>saveFavoriteTransferDetailsFromInputs('confirmTransferBankCode','confirmTransferAccount');
$('saveEditTransferDetails').onclick=()=>saveFavoriteTransferDetailsFromInputs('editNextEventTransferBankCode','editNextEventTransferAccount');
renderFavoriteVenues();
for(const[inputId,panelId]of VENUE_PICKERS)bindVenuePicker(inputId,panelId);
renderFavoriteTransferOptions();
for(const[bankCodeId,accountId,panelId]of TRANSFER_PICKERS)bindTransferPicker(bankCodeId,accountId,panelId);
document.addEventListener('click',event=>{if(!event.target.closest('.venue-picker'))closeVenueOptions();if(!event.target.closest('.transfer-picker'))closeTransferOptions()});
$('enablePushPrompt').onclick=enablePushFromPrompt;
$('dismissPushPrompt').onclick=()=>closePushPrompt();
const originalAdminLoginHandler=$('adminLoginBtn').onclick;
$('adminLoginBtn').onclick=async()=>{
  if(isHost){
    if(!confirm('確定登出管理員並切換為一般使用者模式？'))return;
    localStorage.setItem(adminLogoutKey(roomId),'1');
    hostToken='';
    isHost=false;
    $('roleBadge').textContent='觀看者';
    $('roleBadge').className='pill';
    $('viewerNote')?.classList.remove('hidden');
    renderAll();
    alert('已登出管理員。此裝置目前為一般使用者模式，可隨時使用 PIN 再登入。');
    return;
  }
  await originalAdminLoginHandler();
  if(isHost){
    localStorage.removeItem(adminLogoutKey(roomId));
    updateRoomRecord(roomId,{lastRole:'host',hostToken,lastUsed:Date.now()});
  }
};
$('confirmPollOption').addEventListener('change',updateConfirmOptionDetails);
$('editNextEventPollOption').addEventListener('change',applyHistoricalPollChoice);
$('confirmRentalTotal').addEventListener('input',updateConfirmFeePreview);
$('confirmParticipants').addEventListener('input',()=>{updateConfirmEndTimeDefault();updateConfirmFeePreview()});
$('pollNote').addEventListener('input',()=>updateMapPreview('pollNote','pollLocationMap'));
$('confirmLocation').addEventListener('input',()=>{$('confirmLocation').dataset.autoVenue='0';updateMapPreview('confirmLocation','confirmLocationMap')});
$('statsSort').onchange=renderStats;
$('statsOrder').onchange=renderStats;
$('savePollDeadline').onclick=savePollDeadline;
$('clearPollDeadline').onclick=clearPollDeadline;
$('newPollBtn').onclick=startNewPoll;
$('directNewEventBtn').onclick=openDirectNextEventCreator;
$('pollDeadline').onfocus=()=>{$('pollDeadline').min=pollDeadlineInputValue(new Date().toISOString())};
$('pushNotificationBtn').onclick=setPushNotificationEnabled;
$('pushTestBtn').onclick=testPushNotification;
updatePushNotificationButton();
$('androidRemoteAPlus').onclick=()=>handleAndroidRemoteAction('teamAPlus');
$('androidRemoteBPlus').onclick=()=>handleAndroidRemoteAction('teamBPlus');
$('androidRemoteUndo').onclick=()=>handleAndroidRemoteAction('undo');
$('androidRemoteLogin').onclick=()=>$('adminLoginBtn').click();
$('androidRemoteKeyAccessBtn').onclick=()=>{
  try{window.BcmAndroid?.openRemoteKeyAccessSettings?.()}catch{setAndroidRemoteFeedback('請到 Android 設定開啟按鍵存取權限','error')}
};
$('androidRemoteOpenBroadcast').onclick=()=>{
  if(!isHost){setAndroidRemoteFeedback('請先完成管理員登入','error');return}
  if(!isAndroidRemoteKeyAccessEnabled()){setAndroidRemoteFeedback('請先開啟按鍵存取權限','error');return}
  try{window.BcmAndroid?.openBroadcastCamera?.()}catch{setAndroidRemoteFeedback('無法開啟比分轉播錄影','error')}
};
$('androidRemoteOpenRecordings').onclick=()=>{
  try{window.BcmAndroid?.openRecordings?.()}catch{setAndroidRemoteFeedback('無法開啟錄影上傳','error')}
};
$('androidRemoteRefresh').onclick=()=>location.reload();
$('scoreRemoteBtn')?.addEventListener('click',openScoreRemoteSettings);
$('scoreRemoteQuickBtn')?.addEventListener('click',openScoreRemoteSettings);
$('closeScoreRemote').onclick=closeScoreRemoteSettings;
$('scoreRemoteToggle').onclick=()=>{scoreRemoteEnabled=!scoreRemoteEnabled;localStorage.setItem(SCORE_REMOTE_ENABLED_KEY,scoreRemoteEnabled?'1':'0');scoreRemoteStatusKind='';scoreRemoteStatusMessage=scoreRemoteEnabled?'已開啟，等待遙控器按鍵':'遙控計分已關閉';updateScoreRemoteUi()};
$('resetScoreRemote').onclick=()=>{if(!confirm('恢復預設按鍵設定？'))return;scoreRemoteBindings={...DEFAULT_SCORE_REMOTE_BINDINGS};saveScoreRemoteBindings();scoreRemoteLearningAction='';scoreRemoteStatusMessage='已恢復預設按鍵';updateScoreRemoteUi()};
all('[data-remote-learn]').forEach(button=>button.onclick=()=>startScoreRemoteLearning(button.dataset.remoteLearn));
$('scoreRemoteModal').addEventListener('click',event=>{if(event.target===$('scoreRemoteModal'))closeScoreRemoteSettings()});
document.addEventListener('keydown',handleScoreRemoteKeyboard,true);
document.addEventListener('keypress',handleScoreRemoteKeyboard,true);
document.addEventListener('keyup',handleScoreRemoteKeyboard,true);
document.addEventListener('click',handleScoreRemoteVirtualClick,true);
updateScoreRemoteUi();
if(!$('pollTime').value)$('pollTime').value='01:00';
if(!$('pollEndTime').value)$('pollEndTime').value=suggestedEventEndTime($('pollTime').value,0);
$('pollTime').addEventListener('change',()=>{$('pollEndTime').value=suggestedEventEndTime($('pollTime').value,0)});
updateDeviceSyncControls();
initializeDeviceProfileSync().catch(error=>console.warn('Device profile initialization failed',error));
const APP_THEME_KEY='bcmAppThemeV1';
const APP_RANDOM_THEME_KEY='bcmRandomAppThemeV1';
const APP_THEMES=new Set(['default','court','ocean','sunset','lavender','rose','midnight','dawn','mint','peach','lagoon','starlight','sand']);
const APP_THEME_COLORS={default:'#031523',court:'#072a24',ocean:'#05263a',sunset:'#2d1b23',lavender:'#1d1936',rose:'#301b2b',midnight:'#02111f',dawn:'#302617',mint:'#082a25',peach:'#321f22',lagoon:'#062a2b',starlight:'#11102b',sand:'#2b2419'};
const appThemeSelect=$('appThemeSelect');
const randomAppThemeToggle=$('randomAppThemeToggle');
let randomAppThemeEnabled=localStorage.getItem(APP_RANDOM_THEME_KEY)==='1',appThemeWasHidden=false;
function syncStatusBarColor(){
  const meta=document.querySelector('meta[name="theme-color"]');
  if(!meta)return;
  const score=$('scoreView');
  if(score&&!score.classList.contains('hidden')){
    const court=getComputedStyle(score).getPropertyValue('--score-court-bg').trim();
    if(court){meta.setAttribute('content',court);return}
  }
  const theme=APP_THEMES.has(document.documentElement.dataset.appTheme)?document.documentElement.dataset.appTheme:'default';
  meta.setAttribute('content',APP_THEME_COLORS[theme]);
}
function applyAppTheme(value){
  const theme=APP_THEMES.has(value)?value:'default';
  document.documentElement.dataset.appTheme=theme;
  if(appThemeSelect)appThemeSelect.value=theme;
  syncStatusBarColor();
  localStorage.setItem(APP_THEME_KEY,theme);
}
function randomAppTheme(){const current=localStorage.getItem(APP_THEME_KEY)||'default',themes=[...APP_THEMES].filter(theme=>theme!==current),value=crypto.getRandomValues(new Uint32Array(1))[0];return themes[value%themes.length]}
function updateRandomAppThemeButton(){if(!randomAppThemeToggle)return;randomAppThemeToggle.setAttribute('aria-pressed',randomAppThemeEnabled?'true':'false');randomAppThemeToggle.textContent=randomAppThemeEnabled?'🎲 隨機背景已開啟':'🎲 開啟隨機背景';randomAppThemeToggle.title=randomAppThemeEnabled?'點擊關閉每次開啟隨機背景':'點擊開啟每次開啟隨機背景'}
applyAppTheme(randomAppThemeEnabled?randomAppTheme():localStorage.getItem(APP_THEME_KEY)||'default');
updateRandomAppThemeButton();
if(appThemeSelect)appThemeSelect.onchange=()=>applyAppTheme(appThemeSelect.value);
if(randomAppThemeToggle)randomAppThemeToggle.onclick=()=>{randomAppThemeEnabled=!randomAppThemeEnabled;localStorage.setItem(APP_RANDOM_THEME_KEY,randomAppThemeEnabled?'1':'0');if(randomAppThemeEnabled)applyAppTheme(randomAppTheme());updateRandomAppThemeButton()};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){appThemeWasHidden=true;return}if(appThemeWasHidden){appThemeWasHidden=false;if(randomAppThemeEnabled)applyAppTheme(randomAppTheme())}});
const roomMoreBtn=$('roomMoreBtn'),roomMoreMenu=$('roomMoreMenu');
function setRoomMoreOpen(open){roomMoreMenu.classList.toggle('hidden',!open);roomMoreBtn.setAttribute('aria-expanded',open?'true':'false');roomMoreBtn.textContent=open?'收起':'⋯ 更多';if(!open)all('.room-more-advanced').forEach(section=>{section.open=false})}
roomMoreBtn.onclick=e=>{e.stopPropagation();setRoomMoreOpen(roomMoreMenu.classList.contains('hidden'))};
roomMoreMenu.addEventListener('click',e=>{const button=e.target.closest('button');if(button&&button.id!=='wakeLockBtn')setRoomMoreOpen(false)});
document.addEventListener('click',e=>{if(!roomMoreMenu.classList.contains('hidden')&&!e.target.closest('.roombar'))setRoomMoreOpen(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')setRoomMoreOpen(false)});

const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+7);$('pollDate').value=localDateKey(tomorrow);$('backupExportBtn').onclick=exportBackup;$('backupImportBtn').onclick=()=>$('backupImportFile').click();$('backupImportFile').onchange=e=>{if(e.target.files?.[0])importBackup(e.target.files[0]);e.target.value=''};$('createCloudBackup').onclick=()=>createCloudBackup('manual').catch(e=>alert(formatError(e)));$('syncModeLite').onclick=()=>setSyncMode('lite');$('syncModeFull').onclick=()=>setSyncMode('full');renderSyncMode();$('refreshBackups').onclick=loadBackups;renderRoomLibrary();$('autoReturnRoom').checked=localStorage.getItem(ROOM_AUTO_KEY)==='1';const q=new URLSearchParams(location.search),rid=(q.get('room')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);const skipAutoOnce=sessionStorage.getItem(ROOM_SKIP_AUTO_ONCE)==='1';if(skipAutoOnce)sessionStorage.removeItem(ROOM_SKIP_AUTO_ONCE);if(sessionStorage.getItem(SCORER_TAB_SUPERSEDED_KEY)){sessionStorage.removeItem(SCORER_TAB_SUPERSEDED_KEY);setLandingError('此球局已在其他分頁開啟')}if(rid)connectRoom(rid);else if(!skipAutoOnce&&localStorage.getItem(ROOM_AUTO_KEY)==='1'){const lastId=lastRoomId();if(lastId)setTimeout(()=>openSavedRoom(lastId),180)}
function exportBackup(){const data={schemaVersion:1,appVersion:BCM_VERSION,createdAt:new Date().toISOString(),roomId,counts:backupCounts(),data:encodeState(state)};downloadJson(data,`BCM_Backup_${roomId||'LOCAL'}_${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.json`)}
function importBackup(file){const fr=new FileReader();fr.onload=async()=>{try{const b=JSON.parse(fr.result),data=b.data||b;if(!data||!Array.isArray(data.roster)||!Array.isArray(data.history))throw new Error('備份檔缺少球員或歷史資料');if(!roomRef||!isHost)throw new Error('請先以管理員身分進入球局');if(!confirm(`準備還原本機備份：\n球員 ${data.roster.length} 人\n紀錄 ${data.history.length} 場\n\n還原前會先建立 Emergency Backup。`))return;const typed=prompt('請輸入「還原」：','');if(typed!=='還原')return;await createCloudBackup('emergency',{silent:true});adoptRestoredState(data);await saveNewMatchCheckpointNow();renderAll();alert('本機備份還原成功。');await loadBackups()}catch(e){alert('無法還原：'+(e.message||e))}};fr.readAsText(file)}
const refreshAppButtons=all('[data-refresh-app]');
refreshAppButtons.forEach(button=>button.onclick=()=>{refreshAppButtons.forEach(item=>{item.disabled=true;item.setAttribute('aria-busy','true');item.textContent=item.id==='refreshApp'?'↻':'↻ 重新載入…'});const url=new URL(location.href);url.searchParams.set('_refresh',Date.now().toString());setTimeout(()=>location.replace(url.toString()),50)});

const fullscreenScoreBtn=$('fullscreenScore'),fullscreenScoreView=$('scoreView');
const officialStartScoreBtn=$('officialStartScore');
officialStartScoreBtn.onclick=()=>{if(!markMatchOfficialStarted())showScoreRemoteIndicator('目前無法正式開始',{duration:1600,icon:'▶️'})};
const SCORE_THEME_KEY='bcmScoreThemeV1';
const SCORE_RANDOM_THEME_KEY='bcmRandomScoreThemeV1';
const SCORE_THEMES=new Set(['suisei-2023-09','suisei-2024-07','suisei-2026-01','gbc-grass','pudding-pattern','pudding-hug','pudding-collection','sanrio-party','three-eyed-pattern','vspo-hbl','blue-stage','the-star','vspo','vspo-snut','happy-panda','pudding-puppy','bow-kitty','girls-band','girls-band-fashion','jujutsu']);
const scoreThemeSelect=$('scoreTheme');
const randomThemeToggle=$('randomThemeToggle');
let randomScoreThemeEnabled=localStorage.getItem(SCORE_RANDOM_THEME_KEY)==='1';
function applyScoreTheme(value){
  if(value==='tricolor-girls')value='vspo-hbl';
  if(value==='idol-group')value='vspo';
  const theme=SCORE_THEMES.has(value)?value:'happy-panda';
  fullscreenScoreView.dataset.scoreTheme=theme;
  if(scoreThemeSelect)scoreThemeSelect.value=theme;
  localStorage.setItem(SCORE_THEME_KEY,theme);
  syncStatusBarColor();
}
function updateRandomThemeButton(){
  if(!randomThemeToggle)return;
  const action=randomScoreThemeEnabled?'關閉下一場隨機背景':'開啟下一場隨機背景';
  randomThemeToggle.setAttribute('aria-pressed',randomScoreThemeEnabled?'true':'false');
  randomThemeToggle.setAttribute('aria-label',action);
  randomThemeToggle.title=action;
  randomThemeToggle.textContent='🎲';
}
function randomizeScoreThemeAtMatchStart(playerIds=[]){
  if(!randomScoreThemeEnabled)return;
  const current=fullscreenScoreView.dataset.scoreTheme;
  applyScoreTheme(chooseScoreTheme({themes:[...SCORE_THEMES],current,playerNames:playerIds.map(pname)}));
}
applyScoreTheme(localStorage.getItem(SCORE_THEME_KEY)||'happy-panda');
if(scoreThemeSelect)scoreThemeSelect.onchange=()=>applyScoreTheme(scoreThemeSelect.value);
updateRandomThemeButton();
if(randomThemeToggle)randomThemeToggle.onclick=()=>{
  randomScoreThemeEnabled=!randomScoreThemeEnabled;
  localStorage.setItem(SCORE_RANDOM_THEME_KEY,randomScoreThemeEnabled?'1':'0');
  updateRandomThemeButton();
};
function currentFullscreenElement(){return document.fullscreenElement||document.webkitFullscreenElement||null}
function isScoreFullscreen(){return !!currentFullscreenElement()||fullscreenScoreView?.classList.contains('immersive-mode')}
function updateFullscreenButton(){
  if(!fullscreenScoreBtn)return;
  const fullscreen=isScoreFullscreen();
  fullscreenScoreBtn.textContent='⛶';
  fullscreenScoreBtn.setAttribute('aria-label',fullscreen?'離開全螢幕':'進入全螢幕');
  fullscreenScoreBtn.title=fullscreen?'離開全螢幕':'進入全螢幕';
}
async function exitScoreFullscreen(){fullscreenScoreView?.classList.remove('immersive-mode');if(currentFullscreenElement()){const exit=document.exitFullscreen||document.webkitExitFullscreen;if(exit)await exit.call(document)}updateFullscreenButton()}
async function enterScoreFullscreen(){
  if(isScoreFullscreen())return updateFullscreenButton();
  appWakeLockWanted=true;
  localStorage.setItem(APP_WAKE_LOCK_KEY,'1');
  appWakeLockLastError='';
  const enter=fullscreenScoreView?.requestFullscreen||fullscreenScoreView?.webkitRequestFullscreen;
  if(enter){try{await enter.call(fullscreenScoreView);void syncAppWakeLock(true);scheduleAppWakeLockRetry(350);return updateFullscreenButton()}catch{}}
  fullscreenScoreView?.classList.add('immersive-mode');
  void syncAppWakeLock(true);
  scheduleAppWakeLockRetry(350);
  updateFullscreenButton()
}
async function toggleScoreFullscreen(){
  if(isScoreFullscreen())return exitScoreFullscreen();
  return enterScoreFullscreen()
}
if(fullscreenScoreBtn)fullscreenScoreBtn.onclick=toggleScoreFullscreen;
let nativeScoreFullscreen=false;
function syncScoreFullscreenChrome(){
  const active=currentFullscreenElement()===fullscreenScoreView;
  if(active){nativeScoreFullscreen=true;fullscreenScoreView.classList.add('immersive-mode')}
  else if(nativeScoreFullscreen){nativeScoreFullscreen=false;fullscreenScoreView?.classList.remove('immersive-mode')}
  updateFullscreenButton();
  updateGenderGroupingToggle();
  if(isScoreFullscreen())void syncAppWakeLock(true);
}
document.addEventListener('fullscreenchange',syncScoreFullscreenChrome);
document.addEventListener('webkitfullscreenchange',syncScoreFullscreenChrome);
const exitScoreBtn=$('exitScore');if(exitScoreBtn)exitScoreBtn.addEventListener('click',exitScoreFullscreen);

window.bcmMarkBooted?.();
if(navigator.serviceWorker)navigator.serviceWorker.addEventListener('message',event=>{
  if(event.data?.type==='bcm-open-notification'&&event.data.url)openNotificationTarget(event.data.url);
});
if('serviceWorker'in navigator&&location.protocol.startsWith('http')){
  const swRevision=BCM_VERSION;
  navigator.serviceWorker.register(`./sw.js?v=${swRevision}`,{updateViaCache:'none'}).then(registration=>registration.update()).catch(()=>{});
}
let pendingAppVersion='',appUpdateTimer=null,lastUserInputAt=Date.now();
for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>{lastUserInputAt=Date.now()},{capture:true,passive:true});
async function checkForAppUpdate(){
  if(pendingAppVersion||!location.protocol.startsWith('http')||!navigator.onLine||matchInPlay(state.match))return;
  try{
    const response=await fetch('./version.json',{cache:'no-cache'});
    if(!response.ok)return;
    const {version}=await response.json();
    if(!shouldAdoptVersion(version,BCM_VERSION,sessionStorage.getItem(APP_UPDATE_ATTEMPT_KEY)))return;
    pendingAppVersion=String(version);
    reloadForUpdateWhenIdle();
  }catch{}
}
// Pages left open would otherwise keep running old remote-command code against newer devices.
async function reloadForUpdateWhenIdle(){
  clearTimeout(appUpdateTimer);appUpdateTimer=null;
  if(!pendingAppVersion)return;
  const ready=navigator.onLine&&canReloadForUpdate({matchInPlay:matchInPlay(state.match),scoreVisible:!$('scoreView').classList.contains('hidden'),modalOpen:!!document.querySelector('.modal:not(.hidden)'),editing:isEditableRemoteTarget(document.activeElement),hidden:document.visibilityState==='hidden',idleMs:Date.now()-lastUserInputAt});
  const flushed=ready&&await Promise.race([waitForPendingWrites(db).then(()=>true,()=>false),wait(5000).then(()=>false)]);
  if(!flushed){appUpdateTimer=setTimeout(reloadForUpdateWhenIdle,APP_UPDATE_RETRY_MS);return}
  sessionStorage.setItem(APP_UPDATE_ATTEMPT_KEY,pendingAppVersion);
  location.reload();
}
setInterval(checkForAppUpdate,APP_UPDATE_CHECK_MS);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkForAppUpdate();else if(pendingAppVersion)reloadForUpdateWhenIdle()});
window.addEventListener('online',checkForAppUpdate);
setTimeout(checkForAppUpdate,30_000);
