import AVFoundation
import SwiftUI

struct CameraPreview: UIViewRepresentable {
    let session: AVCaptureSession
    let active: Bool

    func makeUIView(context: Context) -> PreviewUIView {
        PreviewUIView()
    }

    func updateUIView(_ uiView: PreviewUIView, context: Context) {
        uiView.canOrient = active
        guard active else { return }
        if uiView.layerView.session !== session { uiView.layerView.session = session }
        uiView.applyOrientation()
    }
}

final class PreviewUIView: UIView {
    override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
    var layerView: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
    var canOrient = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        layerView.videoGravity = .resizeAspectFill
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    override func layoutSubviews() {
        super.layoutSubviews()
        applyOrientation()
    }

    func applyOrientation() {
        guard canOrient, layerView.session?.isRunning == true, let connection = layerView.connection else { return }
        CaptureOrientation.apply(connection)
    }
}
