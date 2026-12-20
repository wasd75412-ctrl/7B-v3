import SwiftUI
import UIKit

@main
struct SevenBScoreRecorderApp: App {
    var body: some Scene {
        WindowGroup {
            RootHost()
                .ignoresSafeArea()
                .background(Color.black)
        }
    }
}

struct RootHost: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> RootViewController {
        RootViewController()
    }

    func updateUIViewController(_ controller: RootViewController, context: Context) {
        controller.view.backgroundColor = .black
        controller.view.isOpaque = true
    }
}

final class RootViewController: UIViewController, UITextFieldDelegate {
    private let field = UITextField()
    private let startButton = UIButton(type: .system)
    private let uploadStatus = UILabel()
    private let timelineView = UITextView()
    private let copyButton = UIButton(type: .system)
    private let linkButton = UIButton(type: .system)
    private var waitingForKeyboard = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        view.isOpaque = true

        let version = UILabel()
        version.text = "1.25"
        version.textColor = .white
        version.font = .boldSystemFont(ofSize: 28)
        version.textAlignment = .center

        field.placeholder = "房號"
        field.autocapitalizationType = .allCharacters
        field.autocorrectionType = .no
        field.keyboardType = .asciiCapable
        field.returnKeyType = .go
        field.borderStyle = .roundedRect
        field.delegate = self
        field.text = UserDefaults.standard.string(forKey: "scoreRecorderRoomId") ?? ""

        startButton.setTitle("開始", for: .normal)
        startButton.setTitleColor(.white, for: .normal)
        startButton.titleLabel?.font = .boldSystemFont(ofSize: 17)
        startButton.backgroundColor = UIColor(red: 0, green: 0.478, blue: 1, alpha: 1)
        startButton.layer.cornerRadius = 8
        startButton.contentEdgeInsets = UIEdgeInsets(top: 10, left: 18, bottom: 10, right: 18)
        startButton.addTarget(self, action: #selector(startTapped), for: .touchUpInside)

        uploadStatus.textColor = .white
        uploadStatus.font = .systemFont(ofSize: 15)
        uploadStatus.textAlignment = .center
        uploadStatus.isHidden = true
        linkButton.setTitle("連結 YouTube", for: .normal)
        linkButton.setTitleColor(.white, for: .normal)
        linkButton.titleLabel?.font = .boldSystemFont(ofSize: 17)
        linkButton.backgroundColor = UIColor(red: 0.78, green: 0.09, blue: 0.09, alpha: 1)
        linkButton.layer.cornerRadius = 8
        linkButton.contentEdgeInsets = UIEdgeInsets(top: 10, left: 18, bottom: 10, right: 18)
        linkButton.addTarget(self, action: #selector(linkTapped), for: .touchUpInside)
        linkButton.isHidden = !YouTubeAccount.canLink

        timelineView.backgroundColor = .clear
        timelineView.textColor = .white
        timelineView.font = .monospacedSystemFont(ofSize: 13, weight: .regular)
        timelineView.isEditable = false
        timelineView.isSelectable = true
        timelineView.isScrollEnabled = true
        timelineView.textContainerInset = .zero
        timelineView.textContainer.lineFragmentPadding = 0
        timelineView.isHidden = true
        copyButton.setTitle("複製時間軸", for: .normal)
        copyButton.setTitleColor(.white, for: .normal)
        copyButton.titleLabel?.font = .boldSystemFont(ofSize: 17)
        copyButton.addTarget(self, action: #selector(copyTimeline), for: .touchUpInside)
        copyButton.isHidden = true

        let column = UIStackView(arrangedSubviews: [version, field, startButton, uploadStatus, timelineView, copyButton, linkButton])
        column.axis = .vertical
        column.spacing = 16
        column.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(column)
        NSLayoutConstraint.activate([
            column.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            column.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            column.widthAnchor.constraint(equalToConstant: 280),
            field.heightAnchor.constraint(equalToConstant: 44),
            timelineView.heightAnchor.constraint(equalToConstant: 220)
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        view.window?.backgroundColor = .black
        view.window?.isOpaque = true
        UploadNetwork.start()
        YouTubeAccount.shared.onStatus = { [weak self] text in self?.showUpload(text) }
        RecordingUploadQueue.shared.onStatus = { [weak self] text in self?.showUpload(text) }
        RecordingUploadQueue.shared.onTimeline = { [weak self] text in self?.showTimeline(text) }
        showTimeline(RecordingUploadQueue.shared.visibleTimeline())
        RecordingUploadQueue.shared.resume(automatic: false)
        RecordingVault.recover()
    }

    @objc private func linkTapped() {
        YouTubeAccount.shared.link(from: self)
    }

    @objc private func copyTimeline() {
        UIPasteboard.general.string = timelineView.text
    }

    private func showTimeline(_ text: String) {
        timelineView.text = text
        timelineView.isHidden = text.isEmpty
        copyButton.isHidden = text.isEmpty
    }

    private func showUpload(_ text: String) {
        uploadStatus.text = text
        uploadStatus.isHidden = text.isEmpty
        linkButton.isHidden = !YouTubeAccount.canLink || YouTubeAccount.shared.isLinked
    }

    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        startTapped()
        return false
    }

    @objc private func startTapped() {
        let code = (field.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard !code.isEmpty, presentedViewController == nil, !waitingForKeyboard else { return }
        field.text = code
        UserDefaults.standard.set(code, forKey: "scoreRecorderRoomId")
        let show = { [weak self] in self?.showRecorder(code) }
        guard field.isFirstResponder else {
            show()
            return
        }
        waitingForKeyboard = true
        var token: NSObjectProtocol?
        token = NotificationCenter.default.addObserver(forName: UIResponder.keyboardDidHideNotification, object: nil, queue: .main) { [weak self] _ in
            if let token { NotificationCenter.default.removeObserver(token) }
            self?.waitingForKeyboard = false
            show()
        }
        field.resignFirstResponder()
    }

    private func showRecorder(_ code: String) {
        guard presentedViewController == nil else { return }
        let recorder = RecorderViewController(roomId: code) { [weak self] in
            self?.dismiss(animated: false)
        }
        recorder.modalPresentationStyle = .fullScreen
        present(recorder, animated: false)
    }
}
