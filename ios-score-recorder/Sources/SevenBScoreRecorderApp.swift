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
                RecorderHost(roomId: roomId) { recording = false }
            } else {
                VStack(spacing: 16) {
                    Text("1.4")
                        .font(.title.bold())
                        .foregroundColor(.white)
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

struct RecorderHost: UIViewControllerRepresentable {
    let roomId: String
    let onClose: () -> Void

    func makeUIViewController(context: Context) -> RecorderViewController {
        RecorderViewController(roomId: roomId, onClose: onClose)
    }

    func updateUIViewController(_ controller: RecorderViewController, context: Context) {}
}
