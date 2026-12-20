import AVFoundation
import Combine
import UIKit

final class RecorderViewController: UIViewController {
    private var recorder: MatchRecorder?
    private let roomId: String
    private let scores: LiveScoreClient
    private let onClose: () -> Void
    private var cancellables = Set<AnyCancellable>()
    private var didStart = false
    private var didClose = false
    private var presentedAlert = false

    private var previewLayer: AVCaptureVideoPreviewLayer?
    private let boardView = BoardView()
    private let linkLabel = UILabel()
    private let linkPill = UIView()
    private let recordLabel = UILabel()
    private let recordPill = UIView()
    private let saveButton = UIButton(type: .system)
    private let backButton = UIButton(type: .system)

    init(roomId: String, onClose: @escaping () -> Void) {
        self.roomId = roomId
        self.scores = LiveScoreClient(roomId: roomId)
        self.onClose = onClose
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
    override var preferredInterfaceOrientationForPresentation: UIInterfaceOrientation { .landscapeRight }
    override var shouldAutorotate: Bool { true }

    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        coordinator.animate(alongsideTransition: nil) { [weak self] _ in
            guard let self else { return }
            CaptureOrientation.capture(window: self.view.window)
            self.orientPreview()
        }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        view.isOpaque = true
        boardView.isHidden = true
        style(linkLabel, in: linkPill)
        style(recordLabel, in: recordPill)
        style(saveButton, title: "保存並結束", color: UIColor(red: 0, green: 0.478, blue: 1, alpha: 1))
        style(backButton, title: "返回", color: UIColor(white: 0.2, alpha: 0.9))
        saveButton.addTarget(self, action: #selector(saveTapped), for: .touchUpInside)
        backButton.addTarget(self, action: #selector(backTapped), for: .touchUpInside)

        let top = UIStackView(arrangedSubviews: [boardView, linkPill, UIView(), saveButton])
        top.axis = .horizontal
        top.alignment = .top
        top.spacing = 12
        let bottom = UIStackView(arrangedSubviews: [backButton, UIView(), recordPill])
        bottom.axis = .horizontal
        bottom.alignment = .bottom
        bottom.spacing = 12
        let column = UIStackView(arrangedSubviews: [top, UIView(), bottom])
        column.axis = .vertical
        column.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(column)
        let guide = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            column.leadingAnchor.constraint(equalTo: guide.leadingAnchor, constant: 16),
            column.trailingAnchor.constraint(equalTo: guide.trailingAnchor, constant: -16),
            column.topAnchor.constraint(equalTo: guide.topAnchor, constant: 16),
            column.bottomAnchor.constraint(equalTo: guide.bottomAnchor, constant: -16),
            boardView.widthAnchor.constraint(equalToConstant: 320),
            boardView.heightAnchor.constraint(equalToConstant: 92)
        ])

        scores.objectWillChange.receive(on: DispatchQueue.main).sink { [weak self] _ in self?.renderSoon() }.store(in: &cancellables)
        render()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        UIApplication.shared.isIdleTimerDisabled = true
        view.window?.backgroundColor = .black
        view.window?.isOpaque = true
        guard !didStart else { return }
        didStart = true
        let recorder = MatchRecorder(roomId: roomId)
        self.recorder = recorder
        let layer = AVCaptureVideoPreviewLayer()
        layer.videoGravity = .resizeAspectFill
        layer.frame = view.bounds
        view.layer.insertSublayer(layer, at: 0)
        previewLayer = layer
        recorder.orientationWindow = { [weak self] in self?.view.window }
        recorder.objectWillChange.receive(on: DispatchQueue.main).sink { [weak self] _ in self?.renderSoon() }.store(in: &cancellables)
        scores.start()
        recorder.start()
        NotificationCenter.default.addObserver(self, selector: #selector(saveIfBackgrounded), name: UIApplication.didEnterBackgroundNotification, object: nil)
        render()
    }

    @objc private func saveIfBackgrounded() {
        recorder?.stopSaving()
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        guard view.window == nil else { return }
        UIApplication.shared.isIdleTimerDisabled = false
        scores.stop()
        recorder?.leaveIfIdle()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer?.frame = view.bounds
        orientPreview()
    }

    @objc private func saveTapped() { recorder?.stopSaving() }

    @objc private func backTapped() {
        let alert = UIAlertController(title: "這段錄影不會保存", message: nil, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "返回", style: .destructive) { [weak self] _ in self?.recorder?.discard() })
        alert.addAction(UIAlertAction(title: "取消", style: .cancel))
        present(alert, animated: true)
    }

    private func renderSoon() {
        DispatchQueue.main.async { [weak self] in self?.render() }
    }

    private func render() {
        guard let recorder else {
            linkLabel.text = scores.status
            return
        }
        if let board = scores.board {
            boardView.isHidden = false
            linkPill.isHidden = true
            boardView.apply(board)
            recorder.note(board)
        } else {
            boardView.isHidden = true
            linkPill.isHidden = false
            linkLabel.text = scores.status
        }
        recordLabel.text = recorder.status
        saveButton.isEnabled = !recorder.busy
        backButton.isEnabled = !recorder.busy
        if let previewLayer, recorder.previewReady, previewLayer.session !== recorder.session {
            previewLayer.session = recorder.session
            recorder.beginRecording()
        }
        orientPreview()
        if recorder.showAlert, !presentedAlert {
            presentedAlert = true
            let alert = UIAlertController(title: "7B 錄影", message: recorder.alertMessage, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "好", style: .cancel))
            present(alert, animated: true)
        }
        if recorder.finished, !didClose {
            didClose = true
            onClose()
        }
    }

    private func orientPreview() {
        guard let recorder, let previewLayer, recorder.previewReady, previewLayer.session?.isRunning == true, let connection = previewLayer.connection else { return }
        CaptureOrientation.capture(window: view.window)
        CaptureOrientation.apply(connection)
    }

    private func style(_ label: UILabel, in pill: UIView) {
        label.textColor = .white
        label.font = .boldSystemFont(ofSize: 17)
        label.translatesAutoresizingMaskIntoConstraints = false
        pill.backgroundColor = UIColor.black.withAlphaComponent(0.72)
        pill.layer.cornerRadius = 8
        pill.addSubview(label)
        NSLayoutConstraint.activate([
            label.leadingAnchor.constraint(equalTo: pill.leadingAnchor, constant: 12),
            label.trailingAnchor.constraint(equalTo: pill.trailingAnchor, constant: -12),
            label.topAnchor.constraint(equalTo: pill.topAnchor, constant: 8),
            label.bottomAnchor.constraint(equalTo: pill.bottomAnchor, constant: -8)
        ])
    }

    private func style(_ button: UIButton, title: String, color: UIColor) {
        button.setTitle(title, for: .normal)
        button.setTitleColor(.white, for: .normal)
        button.titleLabel?.font = .boldSystemFont(ofSize: 17)
        button.backgroundColor = color
        button.layer.cornerRadius = 8
        button.contentEdgeInsets = UIEdgeInsets(top: 8, left: 12, bottom: 8, right: 12)
    }
}

private final class BoardView: UIView {
    private let rowA = ScoreRow(start: UIColor(red: 0, green: 0.341, blue: 0.851, alpha: 1), end: UIColor(red: 0, green: 0.663, blue: 0.780, alpha: 1), accent: UIColor(red: 0.404, green: 0.910, blue: 0.976, alpha: 1))
    private let rowB = ScoreRow(start: UIColor(red: 0.851, green: 0.118, blue: 0.271, alpha: 1), end: UIColor(red: 1, green: 0.478, blue: 0, alpha: 1), accent: UIColor(red: 1, green: 0.820, blue: 0.400, alpha: 1))

    override init(frame: CGRect) {
        super.init(frame: frame)
        addSubview(rowA)
        addSubview(rowB)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func apply(_ board: Scoreboard) {
        rowA.apply(name: board.teamA, score: board.scoreA)
        rowB.apply(name: board.teamB, score: board.scoreB)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        rowA.frame = CGRect(x: 0, y: 0, width: bounds.width, height: 46)
        rowB.frame = CGRect(x: 0, y: 46, width: bounds.width, height: 46)
    }
}

private final class ScoreRow: UIView {
    private let nameLabel = UILabel()
    private let scoreLabel = UILabel()
    private let accent = UIView()
    private let scoreBox = UIView()
    private let gradient = CAGradientLayer()

    init(start: UIColor, end: UIColor, accent accentColor: UIColor) {
        super.init(frame: .zero)
        gradient.colors = [start.cgColor, end.cgColor]
        gradient.startPoint = CGPoint(x: 0, y: 0.5)
        gradient.endPoint = CGPoint(x: 1, y: 0.5)
        layer.addSublayer(gradient)
        accent.backgroundColor = accentColor
        addSubview(accent)
        nameLabel.textColor = .white
        nameLabel.font = .boldSystemFont(ofSize: 18)
        addSubview(nameLabel)
        scoreBox.backgroundColor = UIColor(red: 0.969, green: 0.973, blue: 0.980, alpha: 1)
        addSubview(scoreBox)
        scoreLabel.textColor = UIColor(red: 0.063, green: 0.075, blue: 0.102, alpha: 1)
        scoreLabel.font = .boldSystemFont(ofSize: 28)
        scoreLabel.textAlignment = .center
        scoreBox.addSubview(scoreLabel)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func apply(name: String, score: Int) {
        nameLabel.text = name
        scoreLabel.text = String(score)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        gradient.frame = bounds
        accent.frame = CGRect(x: 0, y: 0, width: 8, height: bounds.height)
        scoreBox.frame = CGRect(x: bounds.width - 64, y: 0, width: 64, height: bounds.height)
        scoreLabel.frame = scoreBox.bounds
        nameLabel.frame = CGRect(x: 18, y: 0, width: max(0, bounds.width - 82), height: bounds.height)
    }
}
