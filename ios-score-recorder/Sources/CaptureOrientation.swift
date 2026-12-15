import AVFoundation
import UIKit

enum CaptureOrientation {
    private static var cached = UIInterfaceOrientation.landscapeRight

    // Physical orientation wins. A sideways hold must record a landscape camera.
    @discardableResult
    static func capture(window: UIWindow?) -> UIInterfaceOrientation {
        UIDevice.current.beginGeneratingDeviceOrientationNotifications()
        switch UIDevice.current.orientation {
        case .landscapeLeft:
            cached = .landscapeRight
        case .landscapeRight:
            cached = .landscapeLeft
        case .portrait:
            cached = .portrait
        case .portraitUpsideDown:
            cached = .portraitUpsideDown
        default:
            let interface = window?.windowScene?.interfaceOrientation
                ?? UIApplication.shared.connectedScenes
                    .compactMap { $0 as? UIWindowScene }
                    .first?.interfaceOrientation
            if let interface, interface != .unknown {
                cached = interface
            } else {
                cached = .landscapeRight
            }
        }
        return cached
    }


    static func apply(_ connection: AVCaptureConnection, interface explicit: UIInterfaceOrientation? = nil) {
        let interface = explicit ?? cached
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
