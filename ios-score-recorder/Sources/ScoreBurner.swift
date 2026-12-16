import AVFoundation
import UIKit

struct ScoreSample {
    var seconds: TimeInterval
    var teamA: String
    var scoreA: Int
    var teamB: String
    var scoreB: Int
}

enum ScoreBurner {
    private static var activeExport: AVAssetExportSession?

    static func export(source: URL, samples: [ScoreSample], progress: @escaping (Double) -> Void) -> URL? {
        let asset = AVURLAsset(url: source)
        let group = DispatchGroup()
        group.enter()
        var output: URL?
        asset.loadValuesAsynchronously(forKeys: ["tracks", "duration"]) {
            DispatchQueue.main.async {
                let started = start(asset, samples: samples, progress: progress) { url in
                    output = url
                    group.leave()
                }
                if !started { group.leave() }
            }
        }
        group.wait()
        return output
    }

    private static func ready(_ asset: AVAsset) -> Bool {
        var error: NSError?
        return asset.statusOfValue(forKey: "tracks", error: &error) == .loaded
            && asset.statusOfValue(forKey: "duration", error: &error) == .loaded
    }

    private static func start(_ asset: AVAsset, samples: [ScoreSample], progress: @escaping (Double) -> Void, finish: @escaping (URL?) -> Void) -> Bool {
        guard ready(asset), let videoTrack = asset.tracks(withMediaType: .video).first else { return false }
        let duration = CMTimeGetSeconds(asset.duration)
        guard duration.isFinite, duration > 0.05 else { return false }
        var transform = videoTrack.preferredTransform
        var fitted = CGRect(origin: .zero, size: videoTrack.naturalSize).applying(transform)
        if abs(fitted.height) > abs(fitted.width) {
            transform = transform.concatenating(CGAffineTransform(rotationAngle: -.pi / 2))
            fitted = CGRect(origin: .zero, size: videoTrack.naturalSize).applying(transform)
        }
        let canvas = CGSize(width: even(abs(fitted.width)), height: even(abs(fitted.height)))
        guard canvas.width >= 2, canvas.height >= 2 else { return false }
        let upright = transform.concatenating(CGAffineTransform(translationX: -fitted.origin.x, y: -fitted.origin.y))

        let composition = AVMutableVideoComposition()
        composition.renderSize = canvas
        let fps = videoTrack.nominalFrameRate
        let scale: Int32 = fps > 1 ? Int32(fps.rounded()) : 30
        composition.frameDuration = CMTime(value: 1, timescale: max(scale, 1))
        let instruction = AVMutableVideoCompositionInstruction()
        instruction.timeRange = CMTimeRange(start: .zero, duration: asset.duration)
        let layerInstruction = AVMutableVideoCompositionLayerInstruction(assetTrack: videoTrack)
        layerInstruction.setTransform(upright, at: .zero)
        instruction.layerInstructions = [layerInstruction]
        composition.instructions = [instruction]

        let parent = CALayer()
        let videoLayer = CALayer()
        let bounds = CGRect(origin: .zero, size: canvas)
        parent.frame = bounds
        videoLayer.frame = bounds
        parent.isGeometryFlipped = true
        parent.addSublayer(videoLayer)
        addBoards(samples, duration: duration, canvas: canvas, parent: parent)
        composition.animationTool = AVVideoCompositionCoreAnimationTool(postProcessingAsVideoLayer: videoLayer, in: parent)

        let outputURL = FileManager.default.temporaryDirectory.appendingPathComponent("7b-score-burn-\(UUID().uuidString).mov")
        guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetHighestQuality) else { return false }
        session.outputURL = outputURL
        session.outputFileType = .mov
        session.videoComposition = composition
        session.shouldOptimizeForNetworkUse = false
        activeExport = session
        let timer = Timer(timeInterval: 0.4, repeats: true) { _ in
            progress(Double(session.progress))
        }
        RunLoop.main.add(timer, forMode: .common)
        session.exportAsynchronously {
            DispatchQueue.main.async {
                timer.invalidate()
                activeExport = nil
                progress(1)
                if session.status == .completed {
                    finish(outputURL)
                } else {
                    try? FileManager.default.removeItem(at: outputURL)
                    finish(nil)
                }
            }
        }
        return true
    }

    private static func addBoards(_ samples: [ScoreSample], duration: TimeInterval, canvas: CGSize, parent: CALayer) {
        for span in spans(samples, duration: duration) {
            guard let image = canvasImage(span.sample, canvas: canvas).cgImage else { continue }
            let layer = CALayer()
            layer.contents = image
            layer.contentsScale = 1
            layer.contentsGravity = .resize
            layer.anchorPoint = CGPoint(x: 0.5, y: 0.5)
            layer.bounds = CGRect(origin: .zero, size: canvas)
            layer.position = CGPoint(x: canvas.width / 2, y: canvas.height / 2)
            layer.opacity = 0
            if span.start <= 0.05, span.end >= duration - 0.05 {
                layer.opacity = 1
            } else if let animation = opacityAnimation(span, duration: duration) {
                layer.add(animation, forKey: "show")
            } else {
                layer.opacity = 1
            }
            parent.addSublayer(layer)
        }
    }

    private static func opacityAnimation(_ span: Span, duration: TimeInterval) -> CAKeyframeAnimation? {
        let animation = CAKeyframeAnimation(keyPath: "opacity")
        animation.beginTime = AVCoreAnimationBeginTimeAtZero
        animation.duration = duration
        animation.calculationMode = .discrete
        animation.isRemovedOnCompletion = false
        animation.fillMode = .both
        var times: [NSNumber] = []
        var values: [NSNumber] = []
        func add(_ time: TimeInterval, _ value: Int) {
            let unit = min(1, max(0, time / duration))
            if let last = times.last?.doubleValue, unit <= last + 0.0005 { return }
            times.append(NSNumber(value: unit))
            values.append(NSNumber(value: value))
        }
        add(0, span.start <= 0.05 ? 1 : 0)
        add(span.start, 1)
        if span.end < duration - 0.05 { add(span.end, 0) }
        add(duration, span.end >= duration - 0.05 ? 1 : 0)
        guard values.count >= 2 else { return nil }
        animation.keyTimes = times
        animation.values = values
        return animation
    }

    private struct Span {
        var sample: ScoreSample
        var start: TimeInterval
        var end: TimeInterval
    }

    private static func spans(_ samples: [ScoreSample], duration: TimeInterval) -> [Span] {
        let ordered = samples.sorted { $0.seconds < $1.seconds }
        guard !ordered.isEmpty else { return [] }
        var result: [Span] = []
        for index in ordered.indices {
            let start = max(0, min(duration, ordered[index].seconds))
            let end = index + 1 < ordered.count ? max(start, min(duration, ordered[index + 1].seconds)) : duration
            if end - start < 0.01 { continue }
            result.append(Span(sample: ordered[index], start: start, end: end))
        }
        return result
    }

    private static func boardFrame(_ canvas: CGSize) -> CGRect {
        let marginX = canvas.width * 0.03
        let marginY = canvas.height * 0.04
        var boardWidth = min(canvas.width * 0.32, canvas.width - marginX * 2)
        var boardHeight = boardWidth * 92 / 320
        let maxHeight = min(canvas.height * 0.16, canvas.height - marginY * 2)
        if boardHeight > maxHeight {
            boardHeight = maxHeight
            boardWidth = boardHeight * 320 / 92
        }
        return CGRect(x: marginX, y: marginY, width: boardWidth, height: boardHeight)
    }

    private static func canvasImage(_ sample: ScoreSample, canvas: CGSize) -> UIImage {
        let board = boardFrame(canvas)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = false
        let renderer = UIGraphicsImageRenderer(size: canvas, format: format)
        return renderer.image { _ in
            let rowHeight = board.height / 2
            drawRow(name: sample.teamA, score: sample.scoreA, rect: CGRect(x: board.minX, y: board.minY, width: board.width, height: rowHeight), start: UIColor(red: 0, green: 0.341, blue: 0.851, alpha: 1), end: UIColor(red: 0, green: 0.663, blue: 0.780, alpha: 1), accent: UIColor(red: 0.404, green: 0.910, blue: 0.976, alpha: 1))
            drawRow(name: sample.teamB, score: sample.scoreB, rect: CGRect(x: board.minX, y: board.minY + rowHeight, width: board.width, height: rowHeight), start: UIColor(red: 0.851, green: 0.118, blue: 0.271, alpha: 1), end: UIColor(red: 1, green: 0.478, blue: 0, alpha: 1), accent: UIColor(red: 1, green: 0.820, blue: 0.400, alpha: 1))
        }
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
