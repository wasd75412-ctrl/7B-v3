import CoreImage
import UIKit

enum ScoreOverlay {
    static func image(for board: Scoreboard, canvas: CGSize) -> CIImage? {
        let rect = boardFrame(canvas)
        guard let image = CIImage(image: boardImage(board, size: rect.size)) else { return nil }
        return image.transformed(by: CGAffineTransform(translationX: rect.minX, y: canvas.height - rect.maxY))
    }

    static func boardFrame(_ canvas: CGSize) -> CGRect {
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

    private static func boardImage(_ board: Scoreboard, size: CGSize) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: size, format: format)
        return renderer.image { _ in
            let rowHeight = size.height / 2
            drawRow(name: board.teamA, score: board.scoreA, rect: CGRect(x: 0, y: 0, width: size.width, height: rowHeight), start: UIColor(red: 0, green: 0.341, blue: 0.851, alpha: 1), end: UIColor(red: 0, green: 0.663, blue: 0.780, alpha: 1), accent: UIColor(red: 0.404, green: 0.910, blue: 0.976, alpha: 1))
            drawRow(name: board.teamB, score: board.scoreB, rect: CGRect(x: 0, y: rowHeight, width: size.width, height: rowHeight), start: UIColor(red: 0.851, green: 0.118, blue: 0.271, alpha: 1), end: UIColor(red: 1, green: 0.478, blue: 0, alpha: 1), accent: UIColor(red: 1, green: 0.820, blue: 0.400, alpha: 1))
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
}
