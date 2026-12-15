import SwiftUI
import UIKit

@main
struct SevenBScoreRecorderApp: App {
    var body: some Scene { WindowGroup { RootView() } }
}

struct RootView: View {
    @AppStorage("scoreRecorderRoomId") private var roomId = ""
    @State private var draft = ""
    @State private var recording = false

    var body: some View {
        Group {
            if recording {
                RecorderScreen(roomId: roomId) { recording = false }
            } else {
                VStack(spacing: 16) {
                    RoomCodeField(text: $draft, onSubmit: start)
                    Button("開始", action: start)
                        .buttonStyle(.borderedProminent)
                        .disabled(draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                .padding(24)
                .frame(maxWidth: 360)
                .onAppear { if draft.isEmpty { draft = roomId } }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.black)
    }

    private func start() {
        let code = draft.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard !code.isEmpty else { return }
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        draft = code
        roomId = code
        DispatchQueue.main.async { recording = true }
    }
}

struct RoomCodeField: UIViewRepresentable {
    @Binding var text: String
    var onSubmit: () -> Void

    func makeUIView(context: Context) -> UITextField {
        let field = UITextField()
        field.placeholder = "房號"
        field.autocapitalizationType = .allCharacters
        field.autocorrectionType = .no
        field.keyboardType = .asciiCapable
        field.returnKeyType = .go
        field.borderStyle = .roundedRect
        field.delegate = context.coordinator
        field.addTarget(context.coordinator, action: #selector(Coordinator.changed(_:)), for: .editingChanged)
        return field
    }

    func updateUIView(_ field: UITextField, context: Context) {
        if field.text != text { field.text = text }
    }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UITextFieldDelegate {
        var parent: RoomCodeField
        init(_ parent: RoomCodeField) { self.parent = parent }

        @objc func changed(_ field: UITextField) {
            parent.text = field.text ?? ""
        }

        func textFieldShouldReturn(_ field: UITextField) -> Bool {
            parent.onSubmit()
            return true
        }
    }
}

struct RecorderScreen: View {
    let roomId: String
    let onClose: () -> Void
    @StateObject private var recorder = MatchRecorder()
    @StateObject private var scores: LiveScoreClient
    @State private var confirmLeave = false

    init(roomId: String, onClose: @escaping () -> Void) {
        self.roomId = roomId
        self.onClose = onClose
        _scores = StateObject(wrappedValue: LiveScoreClient(roomId: roomId))
    }

    var body: some View {
        ZStack {
            CameraPreview(session: recorder.session, active: recorder.previewReady).ignoresSafeArea()
            VStack {
                HStack(alignment: .top) {
                    if let board = scores.board {
                        ScoreboardView(board: board)
                    } else {
                        Text(scores.status)
                            .font(.headline)
                            .foregroundColor(.white)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(Color.black.opacity(0.72))
                    }
                    Spacer()
                    Button("保存並結束", action: recorder.stopSaving)
                        .buttonStyle(.borderedProminent)
                        .disabled(recorder.busy)
                }
                Spacer()
                HStack {
                    Button("返回") { confirmLeave = true }
                        .buttonStyle(.bordered)
                        .disabled(recorder.busy)
                    Spacer()
                    Text(recorder.status)
                        .font(.headline)
                        .foregroundColor(.white)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        .background(Color.black.opacity(0.72))
                }
            }
            .padding(16)
        }
        .onAppear {
            UIApplication.shared.isIdleTimerDisabled = true
            scores.start()
            recorder.start()
        }
        .onDisappear {
            UIApplication.shared.isIdleTimerDisabled = false
            scores.stop()
            recorder.leaveIfIdle()
        }
        .onChange(of: recorder.finished) { finished in
            if finished { onClose() }
        }
        .alert("7B 錄影", isPresented: $recorder.showAlert) {
            Button("好", role: .cancel) {}
        } message: { Text(recorder.alertMessage) }
        .confirmationDialog("這段錄影不會保存", isPresented: $confirmLeave, titleVisibility: .visible) {
            Button("返回", role: .destructive) { recorder.discard() }
            Button("取消", role: .cancel) {}
        }
    }
}

