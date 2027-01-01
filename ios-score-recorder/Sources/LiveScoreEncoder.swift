import AVFoundation
import CoreImage
import CoreMedia
import UIKit

final class LiveScoreEncoder {
    let outputURL: URL
    private let writer: AVAssetWriter
    private let videoInput: AVAssetWriterInput
    private let audioInput: AVAssetWriterInput
    private let adaptor: AVAssetWriterInputPixelBufferAdaptor
    private let context = CIContext(options: [.cacheIntermediates: false])
    private let canvas: CGSize
    private var started = false
    private var finished = false
    private var overlay: CIImage?
    private var overlayKey = ""

    init?(url: URL, width: Int, height: Int, sampleRate: Double, channels: Int) {
        guard width >= 2, height >= 2 else { return nil }
        guard let writer = try? AVAssetWriter(outputURL: url, fileType: .mp4) else { return nil }
        writer.movieFragmentInterval = CMTime(seconds: 10, preferredTimescale: 600)
        writer.shouldOptimizeForNetworkUse = true
        let canvas = CGSize(width: width, height: height)
        guard let videoInput = Self.videoInput(writer: writer, canvas: canvas) else { return nil }
        videoInput.expectsMediaDataInRealTime = true
        guard writer.canAdd(videoInput) else { return nil }
        writer.add(videoInput)
        let audioInput = AVAssetWriterInput(mediaType: .audio, outputSettings: [
            AVFormatIDKey: kAudioFormatMPEG4AAC,
            AVSampleRateKey: sampleRate > 0 ? sampleRate : 44100,
            AVNumberOfChannelsKey: max(1, channels),
            AVEncoderBitRateKey: 128000
        ])
        audioInput.expectsMediaDataInRealTime = true
        guard writer.canAdd(audioInput) else { return nil }
        writer.add(audioInput)
        self.outputURL = url
        self.writer = writer
        self.videoInput = videoInput
        self.audioInput = audioInput
        self.canvas = canvas
        self.adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: videoInput, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: NSNumber(value: kCVPixelFormatType_32BGRA),
            kCVPixelBufferWidthKey as String: NSNumber(value: width),
            kCVPixelBufferHeightKey as String: NSNumber(value: height),
            kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
            kCVPixelBufferMetalCompatibilityKey as String: true
        ])
        guard writer.startWriting() else { return nil }
    }

    func setBoard(_ board: Scoreboard?) {
        let key = board.map { "\($0.teamA)|\($0.scoreA)|\($0.teamB)|\($0.scoreB)" } ?? ""
        if key == overlayKey { return }
        overlayKey = key
        overlay = board.flatMap { ScoreOverlay.image(for: $0, canvas: canvas) }
    }

    func appendVideo(_ sample: CMSampleBuffer, board: Scoreboard?) -> Bool {
        guard !finished, let source = CMSampleBufferGetImageBuffer(sample) else { return false }
        let time = CMSampleBufferGetPresentationTimeStamp(sample)
        guard time.isValid else { return false }
        setBoard(board)
        if !started {
            writer.startSession(atSourceTime: time)
            started = true
        }
        guard videoInput.isReadyForMoreMediaData, let pool = adaptor.pixelBufferPool else { return false }
        guard let burned = stamp(source, pool: pool) else { return false }
        return adaptor.append(burned, withPresentationTime: time)
    }

    func appendAudio(_ sample: CMSampleBuffer) {
        guard started, !finished, audioInput.isReadyForMoreMediaData else { return }
        _ = audioInput.append(sample)
    }

    func finish(_ done: @escaping (Bool) -> Void) {
        guard !finished else {
            done(writer.status == .completed)
            return
        }
        finished = true
        if !started {
            writer.cancelWriting()
            try? FileManager.default.removeItem(at: outputURL)
            done(false)
            return
        }
        videoInput.markAsFinished()
        audioInput.markAsFinished()
        writer.finishWriting {
            let ok = self.writer.status == .completed
            if !ok { try? FileManager.default.removeItem(at: self.outputURL) }
            done(ok)
        }
    }

    private func stamp(_ source: CVPixelBuffer, pool: CVPixelBufferPool) -> CVPixelBuffer? {
        var destination: CVPixelBuffer?
        guard CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &destination) == kCVReturnSuccess,
              let destination else { return nil }
        let frame = CIImage(cvPixelBuffer: source)
        let bounds = CGRect(x: 0, y: 0, width: CVPixelBufferGetWidth(destination), height: CVPixelBufferGetHeight(destination))
        let fitted = frame.transformed(by: CGAffineTransform(
            scaleX: bounds.width / max(frame.extent.width, 1),
            y: bounds.height / max(frame.extent.height, 1)
        ))
        let combined: CIImage
        if let overlay {
            combined = overlay.composited(over: fitted).cropped(to: bounds)
        } else {
            combined = fitted.cropped(to: bounds)
        }
        context.render(combined, to: destination, bounds: bounds, colorSpace: CGColorSpaceCreateDeviceRGB())
        return destination
    }

    private static func videoInput(writer: AVAssetWriter, canvas: CGSize) -> AVAssetWriterInput? {
        let bitrate = max(Int((canvas.width * canvas.height * 8).rounded()), 12_000_000)
        let hevc: [String: Any] = [
            AVVideoCodecKey: AVVideoCodecType.hevc,
            AVVideoWidthKey: Int(canvas.width),
            AVVideoHeightKey: Int(canvas.height),
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: bitrate,
                AVVideoExpectedSourceFrameRateKey: 30,
                AVVideoMaxKeyFrameIntervalKey: 60
            ]
        ]
        if writer.canApply(outputSettings: hevc, forMediaType: .video) {
            return AVAssetWriterInput(mediaType: .video, outputSettings: hevc)
        }
        let h264: [String: Any] = [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: Int(canvas.width),
            AVVideoHeightKey: Int(canvas.height),
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: max(bitrate, 16_000_000),
                AVVideoExpectedSourceFrameRateKey: 30,
                AVVideoMaxKeyFrameIntervalKey: 60,
                AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel
            ]
        ]
        guard writer.canApply(outputSettings: h264, forMediaType: .video) else { return nil }
        return AVAssetWriterInput(mediaType: .video, outputSettings: h264)
    }
}
