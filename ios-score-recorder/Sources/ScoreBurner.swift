import AVFoundation
import CoreMedia
import CoreImage
import UIKit

struct ScoreSample {
    var seconds: TimeInterval
    var teamA: String
    var scoreA: Int
    var teamB: String
    var scoreB: Int
}

enum ScoreBurner {
    private static let context = CIContext(options: [.cacheIntermediates: false])

    static func export(source: URL, samples: [ScoreSample], progress: @escaping (Double) -> Void) -> URL? {
        let asset = AVURLAsset(url: source)
        let group = DispatchGroup()
        group.enter()
        asset.loadValuesAsynchronously(forKeys: ["tracks", "duration"]) {
            group.leave()
        }
        group.wait()
        return burn(asset, samples: samples, progress: progress)
    }

    private static func ready(_ asset: AVAsset) -> Bool {
        var error: NSError?
        return asset.statusOfValue(forKey: "tracks", error: &error) == .loaded
            && asset.statusOfValue(forKey: "duration", error: &error) == .loaded
    }

    private static func burn(_ asset: AVAsset, samples: [ScoreSample], progress: @escaping (Double) -> Void) -> URL? {
        guard ready(asset), let videoTrack = asset.tracks(withMediaType: .video).first else { return nil }
        let duration = CMTimeGetSeconds(asset.duration)
        guard duration.isFinite, duration > 0.05 else { return nil }
        guard let composition = uprightComposition(asset, videoTrack: videoTrack) else { return nil }
        let canvas = composition.renderSize
        let overlays = preparedOverlays(samples, canvas: canvas)
        guard !overlays.isEmpty else { return nil }

        let outputURL = FileManager.default.temporaryDirectory.appendingPathComponent("7b-score-burn-\(UUID().uuidString).mp4")
        guard let reader = try? AVAssetReader(asset: asset),
              let writer = try? AVAssetWriter(outputURL: outputURL, fileType: .mp4) else { return nil }
        writer.shouldOptimizeForNetworkUse = true

        let videoSettings: [String: Any] = [
            kCVPixelBufferPixelFormatTypeKey as String: NSNumber(value: kCVPixelFormatType_32BGRA),
            kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
            kCVPixelBufferMetalCompatibilityKey as String: true
        ]
        let videoOutput = AVAssetReaderVideoCompositionOutput(videoTracks: [videoTrack], videoSettings: videoSettings)
        videoOutput.videoComposition = composition
        videoOutput.alwaysCopiesSampleData = true
        guard reader.canAdd(videoOutput) else { return nil }
        reader.add(videoOutput)

        let bitrate = sourceBitrate(videoTrack)
        guard let videoInput = videoInput(canvas: canvas, bitrate: bitrate, fps: frameRate(videoTrack), writer: writer) else {
            return nil
        }
        videoInput.expectsMediaDataInRealTime = false
        videoInput.performsMultiPassEncodingIfSupported = false
        guard writer.canAdd(videoInput) else { return nil }
        writer.add(videoInput)

        let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: videoInput, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: NSNumber(value: kCVPixelFormatType_32BGRA),
            kCVPixelBufferWidthKey as String: NSNumber(value: Int(canvas.width)),
            kCVPixelBufferHeightKey as String: NSNumber(value: Int(canvas.height)),
            kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
            kCVPixelBufferMetalCompatibilityKey as String: true
        ])

        var audioOutput: AVAssetReaderTrackOutput?
        var audioInput: AVAssetWriterInput?
        let sourceHasAudio = asset.tracks(withMediaType: .audio).first != nil
        if let audioTrack = asset.tracks(withMediaType: .audio).first {
            var channels = 1
            var sampleRate = 44100.0
            if let formatDescription = audioTrack.formatDescriptions.first {
                let format = formatDescription as! CMAudioFormatDescription
                if let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee {
                    channels = max(1, Int(asbd.mChannelsPerFrame))
                    if asbd.mSampleRate > 0 { sampleRate = asbd.mSampleRate }
                }
            }
            let output = AVAssetReaderTrackOutput(track: audioTrack, outputSettings: [
                AVFormatIDKey: kAudioFormatLinearPCM,
                AVLinearPCMIsBigEndianKey: false,
                AVLinearPCMIsFloatKey: false,
                AVLinearPCMBitDepthKey: 16,
                AVLinearPCMIsNonInterleaved: false
            ])
            output.alwaysCopiesSampleData = false
            let input = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC,
                AVSampleRateKey: sampleRate,
                AVNumberOfChannelsKey: channels,
                AVEncoderBitRateKey: 128000
            ])
            input.expectsMediaDataInRealTime = false
            guard reader.canAdd(output), writer.canAdd(input) else { return nil }
            reader.add(output)
            writer.add(input)
            audioOutput = output
            audioInput = input
        }

        guard writer.startWriting() else {
            writer.cancelWriting()
            try? FileManager.default.removeItem(at: outputURL)
            return nil
        }
        writer.startSession(atSourceTime: .zero)
        guard reader.startReading(), let pool = adaptor.pixelBufferPool else {
            reader.cancelReading()
            writer.cancelWriting()
            try? FileManager.default.removeItem(at: outputURL)
            return nil
        }

        let state = BurnState()
        let pump = DispatchQueue(label: "tw.club7b.score-burn")
        let done = DispatchGroup()
        done.enter()
        pump.async {
            var videoDone = false
            var audioDone = audioInput == nil
            var lastVideo = CMTime.negativeInfinity
            var stop = false
            while !stop && (!videoDone || !audioDone) {
                autoreleasepool {
                    if writer.status == .failed || reader.status == .failed {
                        state.fail()
                        stop = true
                        return
                    }
                    var progressed = false
                    if !videoDone, videoInput.isReadyForMoreMediaData {
                        progressed = true
                        if let sample = videoOutput.copyNextSampleBuffer() {
                            guard let source = CMSampleBufferGetImageBuffer(sample) else {
                                state.fail()
                                stop = true
                                return
                            }
                            let time = CMSampleBufferGetPresentationTimeStamp(sample)
                            guard time.isValid, CMTimeCompare(time, lastVideo) == 1, let burned = stamp(source, pool: pool, overlay: overlayImage(overlays, at: CMTimeGetSeconds(time))) else {
                                state.fail()
                                stop = true
                                return
                            }
                            lastVideo = time
                            if !adaptor.append(burned, withPresentationTime: time) {
                                state.fail()
                                stop = true
                                return
                            }
                            let fraction = min(0.99, max(0, CMTimeGetSeconds(time) / duration))
                            state.report(fraction, progress)
                        } else {
                            videoInput.markAsFinished()
                            videoDone = true
                        }
                    }
                    if !audioDone, let audioInput, let audioOutput, audioInput.isReadyForMoreMediaData {
                        progressed = true
                        if let sample = audioOutput.copyNextSampleBuffer() {
                            if !audioInput.append(sample) {
                                state.fail()
                                stop = true
                                return
                            }
                        } else {
                            audioInput.markAsFinished()
                            audioDone = true
                        }
                    }
                    if !progressed {
                        Thread.sleep(forTimeInterval: 0.002)
                    }
                }
            }
            if lastVideo == CMTime.negativeInfinity { state.fail() }
            if state.failed || writer.status == .failed || reader.status == .failed {
                reader.cancelReading()
                writer.cancelWriting()
                try? FileManager.default.removeItem(at: outputURL)
                done.leave()
                return
            }
            progress(1)
            writer.finishWriting {
                if writer.status != .completed {
                    try? FileManager.default.removeItem(at: outputURL)
                }
                done.leave()
            }
        }
        done.wait()
        guard writer.status == .completed else { return nil }
        if sourceHasAudio {
            let written = AVURLAsset(url: outputURL)
            let audioReady = DispatchGroup()
            audioReady.enter()
            written.loadValuesAsynchronously(forKeys: ["tracks"]) { audioReady.leave() }
            audioReady.wait()
            if written.tracks(withMediaType: .audio).isEmpty {
                try? FileManager.default.removeItem(at: outputURL)
                return nil
            }
        }
        return outputURL
    }

    private static func stamp(_ source: CVPixelBuffer, pool: CVPixelBufferPool, overlay: CIImage) -> CVPixelBuffer? {
        var destination: CVPixelBuffer?
        guard CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &destination) == kCVReturnSuccess,
              let destination else { return nil }
        let frame = CIImage(cvPixelBuffer: source)
        let bounds = CGRect(x: 0, y: 0, width: CVPixelBufferGetWidth(destination), height: CVPixelBufferGetHeight(destination))
        guard Int(frame.extent.width.rounded()) == Int(bounds.width),
              Int(frame.extent.height.rounded()) == Int(bounds.height) else { return nil }
        let combined = overlay.composited(over: frame).cropped(to: bounds)
        context.render(combined, to: destination, bounds: bounds, colorSpace: CGColorSpaceCreateDeviceRGB())
        return destination
    }

    private static func uprightComposition(_ asset: AVAsset, videoTrack: AVAssetTrack) -> AVMutableVideoComposition? {
        var transform = videoTrack.preferredTransform
        var fitted = CGRect(origin: .zero, size: videoTrack.naturalSize).applying(transform)
        if abs(fitted.height) > abs(fitted.width) {
            transform = transform.concatenating(CGAffineTransform(rotationAngle: -.pi / 2))
            fitted = CGRect(origin: .zero, size: videoTrack.naturalSize).applying(transform)
        }
        let canvas = CGSize(width: even(abs(fitted.width)), height: even(abs(fitted.height)))
        guard canvas.width >= 2, canvas.height >= 2 else { return nil }
        let upright = transform.concatenating(CGAffineTransform(translationX: -fitted.origin.x, y: -fitted.origin.y))
        let composition = AVMutableVideoComposition()
        composition.renderSize = canvas
        let fps = frameRate(videoTrack)
        composition.frameDuration = CMTime(value: 1, timescale: fps)
        let instruction = AVMutableVideoCompositionInstruction()
        instruction.timeRange = CMTimeRange(start: .zero, duration: asset.duration)
        let layerInstruction = AVMutableVideoCompositionLayerInstruction(assetTrack: videoTrack)
        layerInstruction.setTransform(upright, at: .zero)
        instruction.layerInstructions = [layerInstruction]
        composition.instructions = [instruction]
        return composition
    }

    private static func frameRate(_ track: AVAssetTrack) -> Int32 {
        let fps = track.nominalFrameRate
        return fps > 1 ? Int32(fps.rounded()) : 30
    }

    private static func sourceBitrate(_ track: AVAssetTrack) -> Int {
        max(Int(track.estimatedDataRate.rounded()), 8_000_000)
    }

    private static func videoInput(canvas: CGSize, bitrate: Int, fps: Int32, writer: AVAssetWriter) -> AVAssetWriterInput? {
        let settings = compression(canvas: canvas, bitrate: bitrate, fps: fps)
        guard writer.canApply(outputSettings: settings, forMediaType: .video) else { return nil }
        return AVAssetWriterInput(mediaType: .video, outputSettings: settings)
    }

    private static func compression(canvas: CGSize, bitrate: Int, fps: Int32) -> [String: Any] {
        return [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: Int(canvas.width),
            AVVideoHeightKey: Int(canvas.height),
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: bitrate,
                AVVideoExpectedSourceFrameRateKey: fps,
                AVVideoMaxKeyFrameIntervalKey: fps * 2,
                AVVideoAllowFrameReorderingKey: true,
                AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel
            ]
        ]
    }

    private struct Overlay {
        var until: TimeInterval
        var image: CIImage
    }

    private static func preparedOverlays(_ samples: [ScoreSample], canvas: CGSize) -> [Overlay] {
        if Thread.isMainThread { return boardOverlays(samples, canvas: canvas) }
        var overlays: [Overlay] = []
        DispatchQueue.main.sync {
            overlays = boardOverlays(samples, canvas: canvas)
        }
        return overlays
    }

    private static func boardOverlays(_ samples: [ScoreSample], canvas: CGSize) -> [Overlay] {
        let ordered = samples.sorted { $0.seconds < $1.seconds }
        guard !ordered.isEmpty else { return [] }
        let rect = boardFrame(canvas)
        var result: [Overlay] = []
        for index in ordered.indices {
            let end = index + 1 < ordered.count ? ordered[index + 1].seconds : TimeInterval.greatestFiniteMagnitude
            guard let image = CIImage(image: boardImage(ordered[index], size: rect.size)) else { continue }
            let placed = image.transformed(by: CGAffineTransform(translationX: rect.minX, y: canvas.height - rect.maxY))
            result.append(Overlay(until: end, image: placed))
        }
        return result
    }

    private static func overlayImage(_ overlays: [Overlay], at time: TimeInterval) -> CIImage {
        for overlay in overlays where time < overlay.until {
            return overlay.image
        }
        return overlays[overlays.count - 1].image
    }

    private static func boardFrame(_ canvas: CGSize) -> CGRect {
        let marginX = canvas.width * 0.03
        let marginY = canvas.height * 0.04
        var boardWidth = min(canvas.width * 0.24, canvas.width - marginX * 2)
        var boardHeight = boardWidth * 92 / 320
        let maxHeight = min(canvas.height * 0.12, canvas.height - marginY * 2)
        if boardHeight > maxHeight {
            boardHeight = maxHeight
            boardWidth = boardHeight * 320 / 92
        }
        return CGRect(x: marginX, y: marginY, width: boardWidth, height: boardHeight)
    }

    private static func boardImage(_ sample: ScoreSample, size: CGSize) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: size, format: format)
        return renderer.image { _ in
            let rowHeight = size.height / 2
            drawRow(name: sample.teamA, score: sample.scoreA, rect: CGRect(x: 0, y: 0, width: size.width, height: rowHeight), start: UIColor(red: 0, green: 0.341, blue: 0.851, alpha: 1), end: UIColor(red: 0, green: 0.663, blue: 0.780, alpha: 1), accent: UIColor(red: 0.404, green: 0.910, blue: 0.976, alpha: 1))
            drawRow(name: sample.teamB, score: sample.scoreB, rect: CGRect(x: 0, y: rowHeight, width: size.width, height: rowHeight), start: UIColor(red: 0.851, green: 0.118, blue: 0.271, alpha: 1), end: UIColor(red: 1, green: 0.478, blue: 0, alpha: 1), accent: UIColor(red: 1, green: 0.820, blue: 0.400, alpha: 1))
        }
    }

    private static func drawRow(name: String, score: Int, rect: CGRect, start: UIColor, end: UIColor, accent: UIColor) {
        let scale = rect.width / 320
        let colors = [start.cgColor, end.cgColor] as CFArray
        if let context = UIGraphicsGetCurrentContext(), let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0, 1]) {
            context.saveGState()
            context.clip(to: rect)
            context.drawLinearGradient(gradient, start: CGPoint(x: rect.minX, y: rect.midY), end: CGPoint(x: rect.maxX, y: rect.midY), options: [])
            context.restoreGState()
        }
        accent.setFill()
        UIBezierPath(rect: CGRect(x: rect.minX, y: rect.minY, width: 8 * scale, height: rect.height)).fill()
        let boxWidth = 64 * scale
        let box = CGRect(x: rect.maxX - boxWidth, y: rect.minY, width: boxWidth, height: rect.height)
        UIColor(red: 0.969, green: 0.973, blue: 0.980, alpha: 1).setFill()
        UIBezierPath(rect: box).fill()
        let nameFont = UIFont.boldSystemFont(ofSize: 18 * scale)
        let nameText = name as NSString
        let nameSize = nameText.size(withAttributes: [.font: nameFont])
        nameText.draw(in: CGRect(x: rect.minX + 18 * scale, y: rect.midY - nameSize.height / 2, width: max(0, rect.width - 90 * scale), height: nameSize.height), withAttributes: [
            .font: nameFont,
            .foregroundColor: UIColor.white
        ])
        let scoreText = String(score) as NSString
        let scoreStyle: [NSAttributedString.Key: Any] = [
            .font: UIFont.boldSystemFont(ofSize: 28 * scale),
            .foregroundColor: UIColor(red: 0.063, green: 0.075, blue: 0.102, alpha: 1)
        ]
        let scoreSize = scoreText.size(withAttributes: scoreStyle)
        scoreText.draw(in: CGRect(x: box.midX - scoreSize.width / 2, y: box.midY - scoreSize.height / 2, width: scoreSize.width, height: scoreSize.height), withAttributes: scoreStyle)
    }

    private static func even(_ value: CGFloat) -> CGFloat {
        let number = max(2, Int(value.rounded()))
        let even = number % 2 == 0 ? number : number - 1
        return CGFloat(even)
    }
}

private final class BurnState {
    private let lock = NSLock()
    private var failedFlag = false
    private var reported = -1.0

    var failed: Bool {
        lock.lock()
        defer { lock.unlock() }
        return failedFlag
    }

    func fail() {
        lock.lock()
        failedFlag = true
        lock.unlock()
    }

    func report(_ fraction: Double, _ progress: (Double) -> Void) {
        lock.lock()
        let should = fraction - reported >= 0.01
        if should { reported = fraction }
        lock.unlock()
        if should { progress(fraction) }
    }
}
