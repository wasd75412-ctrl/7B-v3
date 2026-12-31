import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const timeline = read('ios-score-recorder/Sources/RecordingTimeline.swift');
const history = read('ios-score-recorder/Sources/MatchHistoryClient.swift');
const network = read('ios-score-recorder/Sources/UploadNetwork.swift');
const account = read('ios-score-recorder/Sources/YouTubeAccount.swift');
const uploader = read('ios-score-recorder/Sources/YouTubeUploader.swift');
const queue = read('ios-score-recorder/Sources/RecordingUploadQueue.swift');
const recorder = read('ios-score-recorder/Sources/MatchRecorder.swift');
const burner = read('ios-score-recorder/Sources/ScoreBurner.swift');
const root = read('ios-score-recorder/Sources/SevenBScoreRecorderApp.swift');

test('iPhone timeline uses the same game chapters as the console upload', () => {
  assert.match(timeline, /00:00:00  準備與熱身/);
  assert.match(timeline, /Game\\\(index \+ 1\)/);
  assert.match(timeline, /：/);
  assert.match(timeline, /錄影結束/);
  assert.match(timeline, /testMode/);
  assert.match(timeline, /if started <= 0 \{ return \[\] \}/);
  assert.match(timeline, /practice/);
  assert.match(timeline, /en_US_POSIX/);
  assert.match(timeline, /end >= match\.startMs/);
  assert.match(timeline, /Asia\/Taipei/);
  assert.match(timeline, /僅今日自動上傳|sameDay/);
  assert.match(history, /matchHistory/);
  assert.match(history, /endedAt/);
  assert.match(history, /GREATER_THAN_OR_EQUAL/);
});

test('iPhone uploads today\'s clip to the unlisted 7B playlist on Wi-Fi', () => {
  assert.match(uploader, /privacyStatus": "unlisted"/);
  assert.match(uploader, /uploadType=resumable/);
  assert.match(uploader, /7B羽球社/);
  assert.match(uploader, /quotaExceeded/);
  assert.match(uploader, /uploadLimitExceeded/);
  assert.match(network, /172 && parts\[1\] == 20 && parts\[2\] == 10 && parts\[3\] < 16/);
  assert.match(network, /192 && parts\[1\] == 168 && parts\[2\] == 43/);
  assert.match(queue, /僅今日自動上傳/);
  assert.match(queue, /等待 Wi-Fi/);
  assert.match(queue, /個人熱點不上傳/);
  assert.match(queue, /今日上傳額度已滿/);
  assert.match(recorder, /RecordingUploadQueue\.shared\.take/);
  assert.match(root, /連結 YouTube/);
  assert.match(root, /複製時間軸/);
  assert.match(queue, /entry\.details\.isEmpty/);
  assert.match(queue, /visibleTimeline/);
  assert.match(queue, /hasGameChapter\(entry\.details\)/);
  assert.match(account, /https:\/\/www\.googleapis\.com\/auth\/youtube/);
  assert.match(account, /883534015507-sjm09ds6ejoqmtld65apceeg701d0jq8.apps.googleusercontent.com/);
  assert.match(read('ios-score-recorder/Sources/Info.plist'), /com.googleusercontent.apps.883534015507-sjm09ds6ejoqmtld65apceeg701d0jq8/);
  assert.match(read('ios-score-recorder/project.yml'), /com.googleusercontent.apps.883534015507-sjm09ds6ejoqmtld65apceeg701d0jq8/);
  for (const source of [timeline, history, network, account, uploader, queue, recorder, burner]) {
    assert.doesNotMatch(source, /(?<!\.)\basync\b|\bawait\b|@MainActor/);
  }
});



test('iPhone save keeps the camera bitrate and draws a smaller scoreboard', () => {
  assert.match(recorder, /hd1920x1080/);
  assert.match(burner, /estimatedDataRate/);
  assert.match(burner, /AVAssetWriter/);
  assert.match(burner, /expectsMediaDataInRealTime = false/);
  assert.match(burner, /canvas\.width \* 0\.24/);
  assert.match(burner, /saveGState/);
  assert.match(burner, /clip\(to: rect\)/);
  assert.match(burner, /restoreGState/);
  assert.doesNotMatch(burner, /AVAssetExportPresetHighestQuality/);
  assert.doesNotMatch(burner, /AVVideoCompositionCoreAnimationTool/);
});

test('iPhone opens past yesterday\'s clip and saves a YouTube mp4', () => {
  assert.match(queue, /entry\.videoId\.isEmpty && !RecordingTimeline\.sameDay/);
  assert.match(burner, /fileType: \.mp4/);
  assert.match(burner, /shouldOptimizeForNetworkUse = true/);
  assert.match(burner, /lastVideo == CMTime\.negativeInfinity/);
});

test('iPhone save releases each scored frame and keeps the original clip if the burn fails', () => {
  assert.match(burner, /autoreleasepool/);
  assert.match(burner, /preparedOverlays/);
  assert.match(burner, /DispatchQueue\.main\.sync/);
  assert.match(burner, /kCVPixelBufferMetalCompatibilityKey/);
  assert.match(recorder, /RecordingVault\.keep/);
  assert.match(recorder, /saveOriginalThenBurn/);
  assert.match(recorder, /movieFragmentInterval = CMTime\(seconds: 10/);
  assert.doesNotMatch(recorder, /movieFragmentInterval = \.invalid/);
  assert.match(read('ios-score-recorder/Sources/RecordingVault.swift'), /photosSaved/);
  assert.match(root, /RecordingVault\.recover\(\)/);
});

test('iPhone saves the original clip before burning scores or uploading', () => {
  const persist = recorder.slice(recorder.indexOf('private func persist'), recorder.indexOf('private func exportSamples'));
  assert.match(persist, /RecordingVault\.keep/);
  assert.match(persist, /saveOriginalThenBurn/);
  assert.ok(persist.indexOf('saveOriginalThenBurn') < persist.indexOf('ScoreBurner.export'));
  assert.match(recorder, /func leaveIfIdle\(\) \{[\s\S]*stopSaving\(\)/);
  assert.match(read('ios-score-recorder/Sources/RecorderViewController.swift'), /didEnterBackgroundNotification/);
});

test('iPhone keeps recorded audio and uses official match start times', () => {
  assert.match(recorder, /需要允許麥克風權限/);
  assert.match(recorder, /setCategory\(\.playAndRecord, mode: \.videoRecording/);
  assert.match(recorder, /connection\(with: \.audio\)/);
  assert.match(recorder, /endedAt: self\.endedAt \?\? Date\(\)/);
  assert.match(recorder, /endedAt: ended/);
  assert.match(burner, /kAudioFormatMPEG4AAC/);
  assert.match(burner, /kAudioFormatLinearPCM/);
  assert.match(burner, /sourceHasAudio/);
  assert.doesNotMatch(burner, /outputSettings: nil/);
  assert.match(timeline, /practice/);
  assert.match(read('ios-score-recorder/Sources/RecordingVault.swift'), /endedAt/);
});
