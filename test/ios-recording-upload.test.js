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
const encoder = read('ios-score-recorder/Sources/LiveScoreEncoder.swift');
const overlay = read('ios-score-recorder/Sources/ScoreOverlay.swift');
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
  for (const source of [timeline, history, network, account, uploader, queue, recorder, burner, encoder, overlay]) {
    assert.doesNotMatch(source, /(?<!\.)\basync\b|\bawait\b|@MainActor/);
  }
});



test('iPhone records 1080p and draws the scoreboard while encoding', () => {
  assert.match(recorder, /hd1920x1080/);
  assert.match(recorder, /AVCaptureVideoDataOutput/);
  assert.match(recorder, /AVCaptureAudioDataOutput/);
  assert.match(recorder, /LiveScoreEncoder/);
  assert.match(encoder, /AVVideoCodecType\.hevc/);
  assert.match(encoder, /canvas\.width \* canvas\.height \* 8/);
  assert.match(encoder, /12_000_000/);
  assert.match(encoder, /expectsMediaDataInRealTime = true/);
  assert.match(encoder, /movieFragmentInterval = CMTime\(seconds: 10/);
  assert.match(overlay, /canvas\.width \* 0\.24/);
  assert.match(overlay, /saveGState/);
  assert.match(overlay, /clip\(to: rect\)/);
  assert.match(overlay, /restoreGState/);
  assert.doesNotMatch(recorder, /AVCaptureMovieFileOutput/);
  assert.doesNotMatch(recorder, /寫入比分/);
  assert.doesNotMatch(encoder, /AVAssetExportPresetHighestQuality/);
});

test('iPhone opens past yesterday\'s clip and saves a YouTube mp4', () => {
  assert.match(queue, /entry\.videoId\.isEmpty && !RecordingTimeline\.sameDay/);
  assert.match(burner, /fileType: \.mp4/);
  assert.match(burner, /shouldOptimizeForNetworkUse = true/);
  assert.match(burner, /lastVideo == CMTime\.negativeInfinity/);
});

test('iPhone save keeps the scored clip if Photos write is interrupted', () => {
  assert.match(encoder, /kCVPixelBufferMetalCompatibilityKey/);
  assert.match(recorder, /RecordingVault\.keep/);
  assert.match(recorder, /saveScoredClip/);
  assert.match(encoder, /movieFragmentInterval = CMTime\(seconds: 10/);
  assert.doesNotMatch(encoder, /movieFragmentInterval = \.invalid/);
  assert.match(read('ios-score-recorder/Sources/RecordingVault.swift'), /photosSaved/);
  assert.match(root, /RecordingVault\.recover\(\)/);
});

test('iPhone saves the scored clip before uploading', () => {
  const persist = recorder.slice(recorder.indexOf('private func persist'), recorder.indexOf('private func savePhoto'));
  assert.match(persist, /RecordingVault\.keep/);
  assert.match(persist, /saveScoredClip/);
  assert.ok(persist.indexOf('saveScoredClip') < persist.indexOf('RecordingUploadQueue.shared.take'));
  assert.doesNotMatch(persist, /ScoreBurner\.export/);
  assert.match(recorder, /func leaveIfIdle\(\) \{[\s\S]*stopSaving\(\)/);
  assert.match(read('ios-score-recorder/Sources/RecorderViewController.swift'), /didEnterBackgroundNotification/);
});

test('iPhone keeps recorded audio and uses official match start times', () => {
  assert.match(recorder, /需要允許麥克風權限/);
  assert.match(recorder, /setCategory\(\.playAndRecord, mode: \.videoRecording/);
  assert.match(recorder, /connection\(with: \.audio\)/);
  assert.match(recorder, /endedAt: self\.endedAt \?\? Date\(\)/);
  assert.match(recorder, /endedAt: ended/);
  assert.match(encoder, /kAudioFormatMPEG4AAC/);
  assert.match(recorder, /AVCaptureAudioDataOutput/);
  assert.match(burner, /kAudioFormatMPEG4AAC/);
  assert.match(burner, /kAudioFormatLinearPCM/);
  assert.match(burner, /sourceHasAudio/);
  assert.doesNotMatch(burner, /outputSettings: nil/);
  assert.match(timeline, /practice/);
  assert.match(read('ios-score-recorder/Sources/RecordingVault.swift'), /endedAt/);
});
