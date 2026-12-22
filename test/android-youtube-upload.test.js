import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL(`../android-remote/app/${path}`,import.meta.url),'utf8');
const javaDir='src/main/java/tw/club7b/scoreremote/';
const manifest=read('src/main/AndroidManifest.xml');
const gradle=read('build.gradle');
const worker=read(`${javaDir}YouTubeUploadWorker.java`);
const uploader=read(`${javaDir}YouTubeUploader.java`);
const scheduler=read(`${javaDir}YouTubeUploadScheduler.java`);
const wifi=read(`${javaDir}HomeWifi.java`);
const activity=read(`${javaDir}MainActivity.java`);
const recordings=read(`${javaDir}RecordingsActivity.java`);
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');

test('Android 9 and older ask for storage before recording into the gallery',()=>{
  const camera=read(`${javaDir}LoopCameraActivity.java`);
  assert.match(manifest,/android\.permission\.WRITE_EXTERNAL_STORAGE"\s*android:maxSdkVersion="28"/);
  assert.match(camera,/Build\.VERSION\.SDK_INT <= Build\.VERSION_CODES\.P\s*&& !hasPermission\(Manifest\.permission\.WRITE_EXTERNAL_STORAGE\)/);
  assert.match(camera,/String\[\] missing = missingRecordingPermissions\(\);\s*if \(missing\.length == 0\) startCamera\(\);\s*else requestPermissions\(missing, CAMERA_PERMISSION_REQUEST\);/);
  assert.match(camera,/needsLegacyStoragePermission\(\)\) \{\s*Toast\.makeText\(this, "需要儲存權限才能保存影片"/);
});

test('uploads on Wi-Fi that is not a personal hotspot',()=>{
  assert.match(wifi,/TRANSPORT_WIFI/);
  assert.match(wifi,/NET_CAPABILITY_VALIDATED/);
  assert.match(wifi,/NET_CAPABILITY_NOT_METERED/);
  assert.match(wifi,/isHotspotOnly/);
  assert.match(wifi,/isWifiInternet\(capabilities\) && !isHotspot\(connectivity, network, capabilities\)/);
  assert.match(wifi,/a == 172 && b == 20 && c == 10 && d < 16/);
  assert.match(wifi,/a == 192 && b == 168 && c == 43/);
  assert.doesNotMatch(wifi,/AAA-5G/);
  assert.match(worker,/if \(!HomeWifi\.isConnected\(context\)\) \{[\s\S]*?個人熱點不上傳" : "等待 Wi-Fi/);
  assert.match(worker,/if \(LoopCameraActivity\.isRecordingSessionOpen\(\)\) \{[\s\S]*?錄影結束後上傳/);
  assert.match(worker,/return !isStopped\(\) && !LoopCameraActivity\.isRecordingSessionOpen\(\) && HomeWifi\.isConnected\(context\);/);
  assert.match(worker,/if \(!mayUpload\(context\)\) break;\s*upload\(entry, auth\);/);
  assert.match(worker,/public boolean keepGoing\(\) \{\s*return mayUpload\(context\) && RecordingUploadStore\.contains\(context, entry\);/);
  assert.match(scheduler,/NetworkType\.CONNECTED/);
  assert.match(scheduler,/addTransportType\(NetworkCapabilities\.TRANSPORT_WIFI\)/);
  assert.doesNotMatch(scheduler,/NET_CAPABILITY_NOT_METERED/);
  assert.match(read(`${javaDir}SevenBRemoteApp.java`),/YouTubeUploadScheduler\.scheduleIfPending\(this\)/);
  assert.match(read(`${javaDir}SevenBRemoteApp.java`),/InterruptedRecording\.recover\(this\)/);
  assert.match(scheduler,/ExistingPeriodicWorkPolicy\.UPDATE/);
  assert.match(scheduler,/PeriodicWorkRequest\.Builder\(YouTubeUploadWorker\.class, 15, TimeUnit\.MINUTES\)/);
  assert.match(recordings,/連上 Wi-Fi 自動上傳今日影片/);
  assert.match(recordings,/個人熱點不上傳/);
  assert.doesNotMatch(recordings,/AAA-5G/);
  assert.match(worker,/RecordingUploadStore\.markOlderWaiting\(context, nowMs\)/);
  assert.match(worker,/RecordingUploadStore\.pendingAuto\(context\)/);
  assert.match(scheduler,/RecordingUploadStore\.pendingAuto\(app\)/);
  assert.match(read(`${javaDir}RecordingUploadStore.java`),/boolean mayAutoUpload\(long nowMs\)/);
  assert.match(read(`${javaDir}RecordingUploadStore.java`),/僅今日自動上傳/);
  assert.match(recordings,/RecordingUploadStore\.forceUpload\(this, entry\.id\)/);
  assert.match(recordings,/button\("上傳"/);
  for(const permission of ['ACCESS_WIFI_STATE','ACCESS_NETWORK_STATE','FOREGROUND_SERVICE_DATA_SYNC'])assert.match(manifest,new RegExp(`android.permission.${permission}`));
  assert.match(manifest,/SystemForegroundService"\s*android:foregroundServiceType="dataSync"/);
});

test('uploads unlisted videos titled by date with the timeline as description',()=>{
  assert.match(uploader,/"privacyStatus", "unlisted"/);
  assert.match(uploader,/uploadType=resumable/);
  assert.match(uploader,/videos\?part=snippet/);
  assert.match(worker,/entry\.title = RecordingTimeline\.title\(entry\.startMs, RecordingUploadStore\.ordinal\(context, entry\)\);/);
  assert.match(worker,/if \(!RecordingTimeline\.hasGameChapter\(entry\.description\)\) \{[\s\S]*?built\.historyFailed[\s\S]*?比賽紀錄讀取失敗[\s\S]*?entry\.description = built\.text;/);
  assert.doesNotMatch(read(`${javaDir}RecordingUploadStore.java`),/hasValidChapters/);
  assert.match(worker,/gameCount\(fresh\) < RecordingTimeline\.gameCount\(entry\.description\)\) return;/);
  assert.match(worker,/MatchHistoryRooms\.load\(\s*BackgroundScoreController\.firestore\(getApplicationContext\(\)\), entry\.roomId, entry\.startMs\)/);
  assert.match(read(`${javaDir}MatchHistoryRooms.java`),/whereGreaterThanOrEqualTo\("endedAt"/);
  assert.match(scheduler,/timelineRefresh\(app, System\.currentTimeMillis\(\)\)/);
  assert.match(worker,/if \(!entry\.audioBalanced\) \{[\s\S]*?RecordingAudioBalance\.balance\(context, Uri\.parse\(entry\.uri\)\)/);
  assert.match(worker,/RecordingUploadStore\.repairLargeFiles\(context\)/);
  assert.match(read(`${javaDir}RecordingUploadStore.java`),/Mp4LargeOffsetRepair\.repair\(context\.getContentResolver\(\), uri\)/);
  assert.match(read(`${javaDir}RecordingAudioBalance.java`),/Mp4LargeOffsetRepair\.repair\(AudioClockAligner\.descriptorStorage/);
  assert.match(worker,/YouTubeUploader\.createSession\(token, entry\.title, entry\.description, length\)/);
  assert.match(worker,/MatchHistoryRooms\.load/);
  assert.match(worker,/YouTubeUploader\.updateDescription\(token, entry\.videoId, title, fresh\)/);
  assert.match(read(`${javaDir}MatchHistoryRooms.java`),/collection\("matchHistory"\)/);
  assert.match(recordings,/MatchHistoryRooms\.load/);
  assert.doesNotMatch(recordings,/if \(!entry\.description\.isEmpty\(\)\) return entry\.description;/);
});

test('adds each upload to the 7B羽球社 playlist once',()=>{
  assert.match(uploader,/PLAYLIST_TITLE = "7B羽球社"/);
  assert.match(uploader,/playlists\?part=snippet&mine=true/);
  assert.match(uploader,/playlistItems\?part=snippet/);
  assert.match(worker,/if \(!entry\.playlistAdded\) \{\s*addToPlaylist\(entry, auth\);\s*entry\.playlistAdded = true;/);
});

test('the Android remote opens the native recording upload screen',()=>{
  assert.match(gradle,/androidx\.work:work-runtime/);
  assert.match(gradle,/play-services-auth/);
  assert.match(manifest,/android:name="\.RecordingsActivity"/);
  assert.match(activity,/public void openRecordings\(\)[\s\S]*?RecordingsActivity\.class/);
  assert.match(activity,/YouTubeUploadScheduler\.scheduleIfPending\(this\)/);
  assert.match(recordings,/"複製時間軸"/);
  assert.match(recordings,/entry\.pauses\)/);
  assert.match(recordings,/preferTimeline\(built, entry\.description\)/);
  assert.match(recordings,/gameCount\(built\) >= RecordingTimeline\.gameCount\(saved\)/);
  assert.match(recordings,/for \(RecordingUploadStore\.Entry entry : entries\) reloadRoomIfStale\(entry\.roomId\);[\s\S]*?if \(!force && signature\.toString\(\)\.equals\(renderedSignature\)\) return;/);
  assert.match(recordings,/preferMoreCompleteMatches\(roomMatches\.get\(roomId\), fresh\)/);
  assert.doesNotMatch(recordings,/roomMatches\.put\(roomId, RecordingTimeline\.matchesFromRoom\(task\.isSuccessful\(\)/);
  assert.match(recordings,/"刪除"/);
  assert.match(recordings,/RecordingUploadStore\.remove\(this, entry\.id\)/);
  assert.match(read(`${javaDir}RecordingUploadStore.java`),/static synchronized void remove\(Context context, String id\)/);
  assert.match(index,/id="androidRemoteOpenRecordings" class="btn hidden"/);
  assert.match(main,/\$\('androidRemoteOpenRecordings'\)\.classList\.toggle\('hidden',typeof window\.BcmAndroid\?\.openRecordings!=='function'\)/);
  assert.match(main,/window\.BcmAndroid\?\.openRecordings\?\.\(\)/);
});

test('an uploaded recording can be uploaded again with its saved title and timeline',()=>{
  const store=read(`${javaDir}RecordingUploadStore.java`);
  const reupload=store.match(/static synchronized void reupload\([\s\S]*?\n    \}/)?.[0]||'';
  assert.match(reupload,/entry\.videoId = "";\s*entry\.sessionUrl = "";\s*entry\.playlistAdded = false;/);
  assert.match(reupload,/entry\.status = Status\.WAITING;\s*entry\.forceUpload = true;/);
  assert.doesNotMatch(reupload,/entry\.title =|entry\.description =/);
  assert.match(recordings,/if \(entry\.status == RecordingUploadStore\.Status\.UPLOADED\) actions\.addView\(button\("重新上傳", v -> confirmReupload\(entry\)\)\)/);
  assert.match(recordings,/RecordingUploadStore\.reupload\(this, entry\.id\);\s*YouTubeUploadScheduler\.schedule\(this\);/);
  assert.match(uploader,/\.put\("privacyStatus", "unlisted"\)/);
});

test('auto-upload only queues today recordings unless forced or already in progress',()=>{
  const store=read(`${javaDir}RecordingUploadStore.java`);
  const timeline=read(`${javaDir}RecordingTimeline.java`);
  assert.match(timeline,/static boolean sameDay\(long startMs, long nowMs\)/);
  assert.match(store,/if \(forceUpload\) return true;/);
  assert.match(store,/if \(status == Status\.UPLOADING\) return true;/);
  assert.match(store,/if \(!videoId\.isEmpty\(\)\) return true;/);
  assert.doesNotMatch(store,/if \(!sessionUrl\.isEmpty\(\) \|\| !videoId\.isEmpty\(\)\) return true;/);
  assert.match(store,/return RecordingTimeline\.sameDay\(startMs, nowMs\);/);
  assert.match(store,/static synchronized List<Entry> pendingAuto\(Context context\)/);
  assert.match(store,/entry\.message = "僅今日自動上傳"/);
  assert.match(worker,/entry\.forceUpload = false;\s*mark\(entry, RecordingUploadStore\.Status\.UPLOADED, ""\);/);
});

test('a daily YouTube upload limit waits instead of staying failed',()=>{
  assert.match(uploader,/code == 400 \|\| code == 403/);
  assert.match(uploader,/uploadLimitExceeded/);
  assert.doesNotMatch(worker,/reopenHttpFailures/);
  assert.doesNotMatch(read(`${javaDir}RecordingUploadStore.java`),/reopenHttpFailures/);
  assert.match(worker,/reason\.isEmpty\(\) \? "HTTP " \+ error\.code : "HTTP " \+ error\.code \+ " " \+ reason/);
});
