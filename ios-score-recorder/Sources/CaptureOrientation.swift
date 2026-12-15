import AVFoundation
import UIKit

enum CaptureOrientation {
    // Back-camera sensor orientation mapped from the current interface.
    static func apply(_ connection: AVCaptureConnection) {
        let interface = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .first(where: { $0.activationState == .foregroundActive })?
            .interfaceOrientation ?? .landscapeRight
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
