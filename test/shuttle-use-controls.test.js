import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const styles=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
const activity=readFileSync(new URL('../android-remote/app/src/main/java/tw/club7b/scoreremote/MainActivity.java',import.meta.url),'utf8');
const service=readFileSync(new URL('../android-remote/app/src/main/java/tw/club7b/scoreremote/RemoteKeyAccessibilityService.java',import.meta.url),'utf8');
const controller=readFileSync(new URL('../android-remote/app/src/main/java/tw/club7b/scoreremote/BackgroundScoreController.java',import.meta.url),'utf8');
const interpreter=readFileSync(new URL('../android-remote/app/src/main/java/tw/club7b/scoreremote/VolumeKeyInterpreter.java',import.meta.url),'utf8');
const cameraActivity=readFileSync(new URL('../android-remote/app/src/main/java/tw/club7b/scoreremote/LoopCameraActivity.java',import.meta.url),'utf8');

test('shows one-shuttle controls in scoring and next-match result views plus dashboard summary',()=>{
  for(const id of ['homeShuttleSummary','scoreUseShuttle','resultUseShuttle','resultReturnShuttle'])assert.match(html,new RegExp(`id="${id}"`));
  assert.match(html,/id="resultUseShuttle"[^>]*>−1<\/button>/);
  assert.match(html,/id="resultReturnShuttle"[^>]*>\+1<\/button>/);
  assert.doesNotMatch(html,/id="result(?:Use|Return)Shuttle"[^>]*>[^<]*🏸/);
  assert.match(main,/function useOneShuttle\(/);
  assert.match(main,/id="homeShuttleManagerBtn"[^>]*>球桶管理<\/button>/);
  assert.match(main,/\$\('homeShuttleManagerBtn'\)\?\.addEventListener\('click',openShuttleTubeManager\)/);
  assert.match(main,/adjustCurrentSessionShuttle\(row,-1\)/);
  assert.match(main,/adjustCurrentSessionShuttle\(row,1\)/);
  assert.match(main,/adjustCurrentSessionShuttle\(tube,delta\)/);
  assert.match(main,/if\(\(roomWriteScheduled\|\|pendingRoomWrites>0\)&&!snapshotHasPendingWrites\)\{applyQueuedGenderToggle\(s\.data\(\)\);adoptLiveGender\(s\.data\(\)\?\.rules\);updateSyncBadge\(\);return\}/);
  assert.match(main,/function returnOneShuttle\(/);
  assert.match(main,/if\(!confirm\(message\)\)return;\s*shuttleClickGuard\.arm\(\);\s*state\.shuttleLegacyActiveTubeId='';\s*state\.shuttleTubes=activateShuttleTube\(tubes,pending\.id,/);
  assert.match(main,/all\('\[data-finish-shuttle-tube\]'\)\.forEach\(button=>button\.onclick=freshShuttleClick\(\(\)=>\{/);
  assert.match(main,/activateShuttleTube\(tubes,pending\.id,[^\n]+\);\s*syncShuttleCostNotice\([^\n]+\);updateUseShuttleButtons\(\);renderShuttleTubeManager\(\);\s*void saveNow\(\)\.catch\(\(\)=>saveSoon\(\)\)/);
  assert.match(main,/data-shuttle-delta="-1"[^>]*>−1<\/button>/);
  assert.match(main,/data-shuttle-delta="1"[^\n]*?>\+1<\/button>/);
  assert.match(main,/已加回 1 顆球｜剩餘/);
  assert.match(main,/showScoreRemoteIndicator\(`已使用 1 顆球｜剩餘 \$\{updated\.remainingShuttles\} 顆`,\{duration:2500,icon:'🏸',emphasis:'official'\}\)/);
  assert.match(main,/showScoreRemoteIndicator\(`已加回 1 顆球｜剩餘 \$\{updated\.remainingShuttles\} 顆`,\{duration:2500,icon:'↩️🏸',emphasis:'official'\}\)/);
  assert.match(main,/resultModal&&!resultModal\.classList\.contains\('hidden'\)\?resultModal:\(currentFullscreenElement\(\)\|\|\$\('scoreView'\)\)/);
  assert.match(main,/overlayHost\.append\(indicator\)/);
  assert.match(styles,/\.score-remote-indicator\{[^}]*z-index:1000/);
  assert.doesNotMatch(main,/if\(source==='remote'\)showScoreRemoteIndicator\(`已使用 1 顆/);
  assert.match(main,/class="home-shuttle-fee-amount">\$\{players\?`每人 \$\{formatMoney\(share\)\} 元`/);
  assert.match(main,/ensureShuttleCostNotice/);
  assert.match(main,/sessionCombinedCosts\(e\)/);
  assert.match(main,/next-event-payment">場租及球費 <strong class="next-event-fee-amount">\$\{formatMoney\(perPersonFee\)\} 元/);
  assert.match(styles,/\.home-shuttle-fee-amount\{[^}]*font-size:1\.16rem/);
  assert.match(styles,/\.next-event-fee-amount\{[^}]*font-size:1\.18em/);
  assert.doesNotMatch(html,/勝方兩人保留，候場隊首兩人上場/);
  assert.doesNotMatch(html,/id="priorityText"/);
  assert.doesNotMatch(main,/\$\('priorityText'\)/);
  assert.match(styles,/#resultModal \.next-team/);
  assert.match(html,/id="resultShuttleBar"[^>]*class="result-shuttle host-only is-off"/);
  assert.match(html,/id="resultShuttleUsed"/);
  assert.match(html,/id="resultShuttleRemaining"/);
  assert.match(main,/function applySessionShuttleUsed\(/);
  assert.match(main,/function applyResultShuttleUsed\(\)\{applySessionShuttleUsed\(\$\('resultShuttleUsed'\)\)\}/);
  assert.match(main,/data-session-shuttle-used/);
  assert.match(main,/input\.addEventListener\('change',\(\)=>applySessionShuttleUsed\(input\)\)/);
  assert.match(styles,/#app \.next-event-card \.next-event-shuttle-usage input\{[^}]*min-height:40px/);
  assert.match(styles,/#app \.next-event-card label\.next-event-shuttle-usage\{[^}]*white-space:nowrap/);
  assert.match(main,/function applyResultShuttleRemaining\(/);
  assert.match(main,/setSessionShuttleUsage\(edit\.tube,next-edit\.otherUsed,edit\.query\.key,edit\.query\.aliases\)/);
  assert.match(main,/setSessionShuttleRemaining\(edit\.tube,next,edit\.query\.key,edit\.query\.aliases\)/);
  assert.match(main,/function syncShuttleNumberInput\(input,value\)/);
  assert.match(main,/if\(shuttleInputRenderLock\|\|!input\?\.isConnected\)return/);
  assert.match(main,/input\.value===input\.dataset\.shuttleRendered/);
  assert.match(main,/\$\('resultShuttleUsed'\)\?\.addEventListener\('change',applyResultShuttleUsed\)/);
  assert.match(styles,/#resultModal \.result-shuttle\{[^}]*display:flex/);
  assert.match(styles,/#resultModal \.result-shuttle\.is-off\{display:none\}/);
});

test('persists shuttle changes during lite-sync matches and refreshes the session fee',()=>{
  assert.match(main,/function saveShuttleChange\(attempt=0\)\{if\(!isHost\|\|!roomRef\|\|attempt>4\)return;if\(applying\)\{setTimeout\(\(\)=>saveShuttleChange\(attempt\),50\);return\}void saveNow\(\)\.catch\(\(\)=>setTimeout\(\(\)=>saveShuttleChange\(attempt\+1\),400\)\)\}/);
  for(const name of ['useOneShuttle','returnOneShuttle','renderShuttleTubeManager','createNewShuttleTube','addPendingShuttleTube','renderShuttlePresets']){
    const body=main.slice(main.indexOf(`function ${name}(`),main.indexOf('\nfunction ',main.indexOf(`function ${name}(`)+1));
    assert.doesNotMatch(body,/saveSoon\(\);/,`${name} must not rely on saveSoon`);
  }
  assert.match(main,/adjustCurrentSessionShuttle\(row,-1\):row\)\);\s*const updated=activeShuttleTube\(\);\s*syncShuttleCostNotice\(updated\);updateUseShuttleButtons\(\);renderShuttleTubeManager\(\);saveShuttleChange\(\);/);
  assert.match(main,/function syncShuttleCostNotice\(tube\)\{[^}]*refreshSessionFeeAmount\(\);\s*renderDashboard\(\);/);
  assert.match(main,/function refreshSessionFeeAmount\(\)\{[\s\S]*?sessionFee:\{\.\.\.event\.sessionFee,amount:share\}/);
});

test('tube manager keeps one finish action and offers saved tubes as one-tap presets',()=>{
  assert.doesNotMatch(main,/data-reset-shuttle-session|用球顆數歸零/);
  assert.match(main,/data-finish-shuttle-tube="\$\{esc\(active\.id\)\}">結束此球桶<\/button>/);
  assert.doesNotMatch(main,/<span>每顆單價<\/span>|<span>球桶價格 \/ 顆數<\/span>/);
  assert.match(html,/class="shuttle-tube-create">\s*<div id="shuttlePresetList" class="shuttle-preset-box hidden"><\/div>/);
  assert.match(main,/<details class="shuttle-preset-section"><summary>常用（\$\{presets\.length\}）<\/summary>/);
  assert.match(main,/<details class="shuttle-history-section"><summary>過往球桶（\$\{finished\.length\}）<\/summary>/);
  assert.match(main,/<details class="shuttle-deleted-section"><summary>已刪除球桶/);
  assert.doesNotMatch(main,/openShuttleSections|shuttleSectionOpen/);
  assert.doesNotMatch(main,/<h3>過往球桶<\/h3>/);
  assert.match(main,/data-shuttle-preset="\$\{index\}"/);
  assert.match(main,/if\(isHost&&preset\)addPendingShuttleTube\(preset\.name,preset\.price\)/);
  assert.match(main,/state\.shuttlePresets=rememberShuttlePreset\(state\.shuttlePresets,\{name,price\}\)/);
  assert.match(main,/shuttlePresets:seedShuttlePresets\(src\.shuttlePresets,src\.shuttleTubes\)/);
  assert.match(main,/shuttlePresets:seedShuttlePresets\(d\.shuttlePresets,d\.shuttleTubes\)/);
});

test('routes remote keys directly without multi-press delay',()=>{
  for(const source of [activity,service]){
    assert.match(source,/Action previousAction = \w+Keys\.onMissingKeyUp\(keyCode\);[\s\S]*?handleResolved\w+Action\(previousAction, keyCode, event\.getEventTime\(\)\);/);
    assert.match(source,/SHUTTLE_PRESS_COOLDOWN_MS = 2000L/);
    assert.match(source,/Action\.USE_SHUTTLE[\s\S]*?Action\.RETURN_SHUTTLE/);
    assert.doesNotMatch(source,/pendingShortPressCount|SHUTTLE_SEQUENCE_MS/);
    assert.match(source,/action == VolumeKeyInterpreter\.Action\.UNDO/);
  }
  assert.match(interpreter,/KEYCODE_VOLUME_UP:[\s\S]*?TEAM_A_PLUS/);
  assert.match(interpreter,/KEYCODE_VOLUME_DOWN:[\s\S]*?TEAM_B_PLUS/);
  assert.match(interpreter,/KEYCODE_CAMERA:\s*return Action\.OFFICIAL_START/);
  assert.match(interpreter,/KEYCODE_CAMERA\) return Action\.OFFICIAL_START/);
  assert.match(interpreter,/longPressAction[\s\S]*?KEYCODE_VOLUME_UP[\s\S]*?Action\.UNDO[\s\S]*?Action\.RETURN_SHUTTLE/);
  assert.match(activity,/scoreController\(\)\.useOneShuttle/);
  assert.match(activity,/scoreController\(\)\.returnOneShuttle/);
  assert.match(service,/useOneShuttle/);
  assert.match(service,/returnOneShuttle/);
  assert.match(activity,/sendRemoteOfficialStartCommand\(\).*backgroundScoreController\.startOfficialMatch/s);
  assert.match(controller,/startOfficialMatch\(FullscreenCallback callback\)[\s\S]*?officialStartUpdates\(matchId, clientCreatedAt\)[\s\S]*?remoteControl\.set\(updates, SetOptions\.merge\(\)\)/);
  assert.match(controller,/officialStartUpdates\(String matchId, long clientCreatedAt\)[\s\S]*?updates\.put\("officialStartCommand", command\)/);
  assert.match(controller,/sendShuttleCommand\(VolumeKeyInterpreter\.Action\.USE_SHUTTLE, "已使用 1 顆球"/);
  assert.match(controller,/sendShuttleCommand\(VolumeKeyInterpreter\.Action\.RETURN_SHUTTLE, "已加回 1 顆球"/);
  assert.match(controller,/sendShuttleCommand[\s\S]*?sendAction\(new Request\(action/);
  assert.match(controller,/case USE_SHUTTLE:[\s\S]*?return "useShuttle"/);
  assert.match(controller,/case RETURN_SHUTTLE:[\s\S]*?return "returnShuttle"/);
  assert.doesNotMatch(controller,/remoteActionCommand/);
  assert.match(controller,/startOfficialMatch[\s\S]*?if \(!session\.isAuthorized\(\)\)[\s\S]*?remoteControl\.set\(updates, SetOptions\.merge\(\)\)/);
  assert.doesNotMatch(controller,/transaction\.get\(liveScore\)/);
  assert.match(controller,/private void sendAction\(Request request\).*knownMatchId\(\).*deliverAction\(remoteControl, request, cachedMatchId\)/s);
  assert.match(controller,/remoteControl\.getParent\(\)\.document\("score-" \+ id\)\.set\(command\)/);
  assert.match(main,/\['teamAPlus','teamBPlus','undo','useShuttle','returnShuttle'\]/);
  assert.match(main,/if\(!scoreVisible&&!resultVisible\)\{\s*if\(\(action==='useShuttle'\|\|action==='returnShuttle'\)&&\(state\.match\?\.active\|\|state\.match\?\.winner!==null\)\)return action==='useShuttle'\?useOneShuttle\(\{source:'remote'\}\):returnOneShuttle\(\{source:'remote'\}\);\s*if\(courtVisible&&\['teamAPlus','teamBPlus'\]\.includes\(action\)\)/);
  assert.match(main,/if\(action==='useShuttle'\)return useOneShuttle/);
  assert.match(main,/if\(action==='returnShuttle'\)return returnOneShuttle/);
  assert.match(main,/if\(\(action==='useShuttle'\|\|action==='returnShuttle'\)&&\(state\.match\?\.active\|\|state\.match\?\.winner!==null\)\)return action==='useShuttle'\?useOneShuttle\(\{source:'remote'\}\):returnOneShuttle\(\{source:'remote'\}\)/);
  assert.match(main,/keepNewerShuttleUsage\(remoteTubes,outgoingTubes\)/);
  assert.match(main,/shouldShowNextEventAnnouncement\(event\.date,today\)\|\|sessionCombinedCosts\(event\)\.editable/);
  assert.match(main,/input\.dataset\.shuttleEdited!=='1'/);
  assert.match(main,/activeShuttleInput\?\.dataset\.shuttleEdited==='1'&&activeShuttleInput\.value!==activeShuttleInput\.dataset\.shuttleRendered/);
  assert.match(main,/return shuttleSessionKeys\(event\?\.id\|\|'',event\?\.date\|\|localDateKey\(\)\)/);
  assert.match(main,/if\(resultVisible\)\{\s*if\(action==='undo'\)performScoreRemoteAction\('undo',\{announce:false\}\);\s*else if\(isResultScreenBurstPress\(command\)\)showScoreRemoteIndicator\('本場已結束'[^\n]*\n\s*else if\(isResultScreenNextMatchPress\(command,action\)\)startNextFromRemote\(\);\s*return true;\s*\}/);
});

test('YUNTENG remote support is removed and the camera key only starts the match',()=>{
  assert.equal(existsSync(new URL('../android-remote/app/src/main/java/tw/club7b/scoreremote/YuntengGestureInterpreter.java',import.meta.url)),false);
  assert.equal(existsSync(new URL('../android-remote/app/src/main/java/tw/club7b/scoreremote/CameraButtonGesture.java',import.meta.url)),false);
  for(const source of [activity,service,cameraActivity,controller]){
    assert.doesNotMatch(source,/yunteng/i);
    assert.doesNotMatch(source,/CameraButtonGesture/);
  }
  assert.match(activity,/sendScoreAction[\s\S]*?scoreController\(\)\.submit\(action/);
  assert.match(controller,/synchronized boolean consumeCameraAsOfficialStart\(FullscreenCallback callback\)/);
  assert.match(controller,/synchronized boolean consumeCameraAsOfficialStart\(FullscreenCallback callback\)[\s\S]*?beginOfficialStart\(callback\);/);
  assert.doesNotMatch(controller,/本場已正式開始/);
  assert.match(activity,/action == VolumeKeyInterpreter\.Action\.OFFICIAL_START[\s\S]*?consumeCameraAsOfficialStart/);
  assert.doesNotMatch(activity,/cameraButtonCallbacks/);
  assert.match(service,/action == VolumeKeyInterpreter\.Action\.OFFICIAL_START[\s\S]*?consumeCameraAsOfficialStart/);
  assert.doesNotMatch(service,/cameraButtonCallbacks/);
  assert.match(cameraActivity,/if \(action == VolumeKeyInterpreter\.Action\.OFFICIAL_START\) sendRecordingOfficialStart\(\)/);
  assert.match(cameraActivity,/if \(keyCode == android\.view\.KeyEvent\.KEYCODE_CAMERA\) \{\s*handleRecordingCameraKey\(event\);/);
  assert.doesNotMatch(cameraActivity,/sendRecordingCameraAction|recordingCameraCallbacks/);
});










