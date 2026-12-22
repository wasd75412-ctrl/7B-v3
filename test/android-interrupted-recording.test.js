import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL(`../android-remote/app/${path}`,import.meta.url),'utf8');
const javaDir='src/main/java/tw/club7b/scoreremote/';
const camera=read(`${javaDir}LoopCameraActivity.java`);
const recovery=read(`${javaDir}InterruptedRecording.java`);
const store=read(`${javaDir}RecordingUploadStore.java`);
const worker=read(`${javaDir}YouTubeUploadWorker.java`);
const app=read(`${javaDir}SevenBRemoteApp.java`);
const activity=read(`${javaDir}MainActivity.java`);
const recordings=read(`${javaDir}RecordingsActivity.java`);

test('persists an in-progress broadcast so a crash can recover the gallery file',()=>{
  assert.match(camera,/InterruptedRecording\.prepare\(this, displayName, capturedAt, RemoteSessionStore\.getSession\(this\)\.roomId\)/);
  assert.match(camera,/InterruptedRecording\.begin\(this, null, broadcastDisplayName,/);
  assert.match(camera,/InterruptedRecording\.saveProgress\(this, pauses, true, pauseStartedAt\)/);
  assert.match(camera,/InterruptedRecording\.clearQueued\(app, savedUri, startedAt\)/);
  assert.match(camera,/InterruptedRecording\.recover\(app\)/);
});

test('scans unqueued broadcast files on startup and queues playable clips',()=>{
  assert.match(recovery,/MediaStore\.Video\.Media\.DISPLAY_NAME \+ " LIKE \?"/);
  assert.match(recovery,/QUERY_ARG_MATCH_PENDING/);
  assert.match(recovery,/IS_PENDING, 0/);
  assert.match(recovery,/RecordingUploadStore\.add\(app, Uri\.parse\(clip\.uri\), roomId, startMs, endMs, pauses\)/);
  assert.match(recovery,/Mp4LargeOffsetRepair\.repair/);
  assert.match(store,/if \(alreadyQueued\(entries, entry\.uri, startMs\)\) return true;/);
  assert.match(app,/InterruptedRecording\.recover\(this\)/);
  assert.match(activity,/InterruptedRecording\.recoverAsync\(this\)/);
  assert.match(recordings,/InterruptedRecording\.recoverAsync\(this\)/);
});

test('does not upload a recording until match history can rebuild the timeline',()=>{
  assert.match(worker,/if \(built\.historyFailed\)/);
  assert.match(worker,/mark\(entry, RecordingUploadStore\.Status\.WAITING, "比賽紀錄讀取失敗"\)/);
  assert.match(worker,/60, TimeUnit\.SECONDS/);
  assert.match(worker,/if \(built\.historyFailed\) return;/);
});
