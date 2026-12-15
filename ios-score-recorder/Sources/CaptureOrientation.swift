import AVFoundation
import UIKit

enum CaptureOrientation {
    private static var cached = UIInterfaceOrientation.portrait

    // Read on the main thread before the capture queue starts.
    static func capture() {
        cached = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .first(where: { $0.activationState == .foregroundActive })?
            .interfaceOrientation ?? .portrait
    }

    static func apply(_ connection: AVCaptureConnection) {
        let interface = cached
        if #available(iOS 17.0, *) {
            let angle = rotationAngle(for: interface)
            if connection.isVideoRotationAngleSupported(angle) {
                connection.videoRotationAngle = angle
            }
        } else if connection.isVideoOrientationSupported {
            connection.videoOrientation = videoOrientation(for: interface)
        }
    }

    private static func rotationAngle(for interface: UIInterfaceOrientation) -> CGFloat {
        switch interface {
        case .landscapeLeft: return 180
        case .landscapeRight: return 0
        case .portraitUpsideDown: return 270
        default: return 90
        }
    }

    private static func videoOrientation(for interface: UIInterfaceOrientation) -> AVCaptureVideoOrientation {
        switch interface {
        case .landscapeLeft: return .landscapeLeft
        case .landscapeRight: return .landscapeRight
        case .portraitUpsideDown: return .portraitUpsideDown
        default: return .portrait
        }
    }
}
