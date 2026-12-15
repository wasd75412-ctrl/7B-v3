import AVFoundation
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
    static func export(source: URL, samples: [ScoreSample]) -> URL? {
        let asset = AVAsset(url: source)
        guard let videoTrack = asset.tracks(withMediaType: .video).first else { return nil }
        let outputURL = FileManager.default.temporaryDirectory.appendingPathComponent("7b-score-burn-\(UUID().uuidString).mov")
        guard let reader = try? AVAssetReader(asset: asset),
              let writer = try? AVAssetWriter(outputURL: outputURL, fileType: .mov) else { return nil }

        let videoReader = AVAssetReaderTrackOutput(track: videoTrack, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
        ])
        videoReader.alwaysCopiesSampleData = false
        guard reader.canAdd(videoReader) else { return nil }
        reader.add(videoReader)

        let audioTrack = asset.tracks(withMediaType: .audio).first
        var audioWriter: AVAssetWriterInput?
        if audioTrack != nil {
            let input = AVAssetWriterInput(mediaType: .audio, outputSettings: nil)
            input.expectsMediaDataInRealTime = false
            if writer.canAdd(input) {
                writer.add(input)
                audioWriter = input
            }
        }

        let fitted = CGRect(origin: .zero, size: videoTrack.naturalSize).applying(videoTrack.preferredTransform)
        let width = even(abs(fitted.width))
        let height = even(abs(fitted.height))
        guard width >= 2, height >= 2 else { return nil }

        let videoSettings: [String: Any] = [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: width,
            AVVideoHeightKey: height,
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: 8_000_000
            ]
        ]
        let videoWriter = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings)
        videoWriter.expectsMediaDataInRealTime = false
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: videoWriter, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: width,
            kCVPixelBufferHeightKey as String: height,
            kCVPixelBufferIOSurfacePropertiesKey as String: [:] as [String: Any]
        ])
        guard writer.canAdd(videoWriter) else { return nil }
        writer.add(videoWriter)
        guard reader.startReading(), writer.startWriting() else {
            try? FileManager.default.removeItem(at: outputURL)
            return nil
        }

        let context = CIContext(options: nil)
        let renderSize = CGSize(width: width, height: height)
        var started = false
        var origin = CMTime.zero
        var frames = 0
        while let sample = videoReader.copyNextSampleBuffer() {
            guard let sourceBuffer = CMSampleBufferGetImageBuffer(sample) else { continue }
            let pts = CMSampleBufferGetPresentationTimeStamp(sample)
            if !started {
                origin = pts
                writer.startSession(atSourceTime: pts)
                started = true
            }
            let seconds = max(0, CMTimeGetSeconds(CMTimeSubtract(pts, origin)))
            guard let rendered = render(sourceBuffer, transform: videoTrack.preferredTransform, size: renderSize, seconds: seconds, samples: samples, context: context, pool: adaptor.pixelBufferPool) else { continue }
            while !videoWriter.isReadyForMoreMediaData { usleep(2_000) }
            if !adaptor.append(rendered, withPresentationTime: pts) { break }
            frames += 1
        }
        videoWriter.markAsFinished()

        if let audioTrack, let audioWriter, let audioReader = try? AVAssetReader(asset: asset) {
            let output = AVAssetReaderTrackOutput(track: audioTrack, outputSettings: nil)
            output.alwaysCopiesSampleData = false
            if audioReader.canAdd(output) {
                audioReader.add(output)
                if audioReader.startReading() {
                    while let sample = output.copyNextSampleBuffer() {
                        while !audioWriter.isReadyForMoreMediaData { usleep(2_000) }
                        if !audioWriter.append(sample) { break }
                    }
                }
            }
            audioWriter.markAsFinished()
        }

        if !started || frames == 0 || writer.status == .failed {
            reader.cancelReading()
            writer.cancelWriting()
            try? FileManager.default.removeItem(at: outputURL)
            return nil
        }
        let gate = DispatchSemaphore(value: 0)
        writer.finishWriting { gate.signal() }
        gate.wait()
        guard writer.status == .completed else {
            try? FileManager.default.removeItem(at: outputURL)
            return nil
        }
        return outputURL
    }

    private static func render(_ source: CVPixelBuffer, transform: CGAffineTransform, size: CGSize, seconds: TimeInterval, samples: [ScoreSample], context: CIContext, pool: CVPixelBufferPool?) -> CVPixelBuffer? {
        guard let pool else { return nil }
        var buffer: CVPixelBuffer?
        guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer) == kCVReturnSuccess, let buffer else { return nil }
        var image = CIImage(cvPixelBuffer: source).transformed(by: transform)
        image = image.transformed(by: CGAffineTransform(translationX: -image.extent.origin.x, y: -image.extent.origin.y))
        if let sample = active(samples, at: seconds), let board = boardImage(sample, canvas: size) {
            image = board.composited(over: image)
        }
        context.render(image, to: buffer, bounds: CGRect(origin: .zero, size: size), colorSpace: CGColorSpaceCreateDeviceRGB())
        return buffer
    }

    private static func active(_ samples: [ScoreSample], at seconds: TimeInterval) -> ScoreSample? {
        var chosen: ScoreSample?
        for sample in samples where sample.seconds <= seconds + 0.05 {
            chosen = sample
        }
        return chosen ?? samples.first
    }

    private static func boardImage(_ sample: ScoreSample, canvas: CGSize) -> CIImage? {
        let boardWidth = min(canvas.width * 0.46, 980)
        let rowHeight = boardWidth * 46 / 320
        let size = CGSize(width: boardWidth, height: rowHeight * 2)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = false
        let renderer = UIGraphicsImageRenderer(size: size, format: format)
        let image = renderer.image { _ in
            drawRow(name: sample.teamA, score: sample.scoreA, rect: CGRect(x: 0, y: 0, width: size.width, height: rowHeight), start: UIColor(red: 0, green: 0.341, blue: 0.851, alpha: 1), end: UIColor(red: 0, green: 0.663, blue: 0.780, alpha: 1), accent: UIColor(red: 0.404, green: 0.910, blue: 0.976, alpha: 1))
            drawRow(name: sample.teamB, score: sample.scoreB, rect: CGRect(x: 0, y: rowHeight, width: size.width, height: rowHeight), start: UIColor(red: 0.851, green: 0.118, blue: 0.271, alpha: 1), end: UIColor(red: 1, green: 0.478, blue: 0, alpha: 1), accent: UIColor(red: 1, green: 0.820, blue: 0.400, alpha: 1))
        }
        guard let cg = image.cgImage else { return nil }
        let margin = canvas.width * 0.03
        var overlay = CIImage(cgImage: cg)
        let y = canvas.height - overlay.extent.height - margin
        overlay = overlay.transformed(by: CGAffineTransform(translationX: margin - overlay.extent.origin.x, y: y - overlay.extent.origin.y))
        return overlay
    }

    private static func drawRow(name: String, score: Int, rect: CGRect, start: UIColor, end: UIColor, accent: UIColor) {
        let colors = [start.cgColor, end.cgColor] as CFArray
        let space = CGColorSpaceCreateDeviceRGB()
        if let gradient = CGGradient(colorsSpace: space, colors: colors, locations: [0, 1]) {
            UIGraphicsGetCurrentContext()?.drawLinearGradient(gradient, start: CGPoint(x: rect.minX, y: rect.midY), end: CGPoint(x: rect.maxX, y: rect.midY), options: [])
        }
        accent.setFill()
        UIBezierPath(rect: CGRect(x: rect.minX, y: rect.minY, width: 8, height: rect.height)).fill()
        let box = CGRect(x: rect.maxX - 64, y: rect.minY, width: 64, height: rect.height)
        UIColor(red: 0.969, green: 0.973, blue: 0.980, alpha: 1).setFill()
        UIBezierPath(rect: box).fill()
        let nameFont = UIFont.boldSystemFont(ofSize: 18)
        let nameText = name as NSString
        let nameSize = nameText.size(withAttributes: [.font: nameFont])
        let nameRect = CGRect(x: rect.minX + 18, y: rect.midY - nameSize.height / 2, width: max(0, rect.width - 90), height: nameSize.height)
        nameText.draw(in: nameRect, withAttributes: [
            .font: nameFont,
            .foregroundColor: UIColor.white
        ])
        let scoreText = String(score) as NSString
        let scoreStyle: [NSAttributedString.Key: Any] = [
            .font: UIFont.boldSystemFont(ofSize: 28),
            .foregroundColor: UIColor(red: 0.063, green: 0.075, blue: 0.102, alpha: 1)
        ]
        let scoreSize = scoreText.size(withAttributes: scoreStyle)
        let scoreRect = CGRect(x: box.midX - scoreSize.width / 2, y: box.midY - scoreSize.height / 2, width: scoreSize.width, height: scoreSize.height)
        scoreText.draw(in: scoreRect, withAttributes: scoreStyle)
    }

    private static func even(_ value: CGFloat) -> Int {
        let number = max(2, Int(value.rounded()))
        return number % 2 == 0 ? number : number - 1
    }
}
