import SwiftUI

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
                    TextField("房號", text: $draft)
                        .textInputAutocapitalization(.characters)
                        .disableAutocorrection(true)
                        .textFieldStyle(.roundedBorder)
                        .submitLabel(.go)
                        .onSubmit(start)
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
        draft = code
        roomId = code
        recording = true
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
            CameraPreview(session: recorder.session).ignoresSafeArea()
            VStack {
                HStack(alignment: .top) {
                    if let board = scores.board {
                        ScoreboardView(board: board)
                    } else {
                        Text(scores.status)
                            .font(.headline)
                            .foregroundStyle(.white)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(.black.opacity(0.72))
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
                        .foregroundStyle(.white)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        .background(.black.opacity(0.72))
                }
            }
            .padding(16)
        }
        .task {
            UIApplication.shared.isIdleTimerDisabled = true
            scores.start()
            await recorder.start()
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

