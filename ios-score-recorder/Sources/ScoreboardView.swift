import SwiftUI

struct Scoreboard: Equatable {
    var teamA: String
    var teamB: String
    var scoreA: Int
    var scoreB: Int
}

struct ScoreboardView: View {
    let board: Scoreboard

    var body: some View {
        VStack(spacing: 0) {
            row(board.teamA, board.scoreA, Color(red: 0, green: 0.341, blue: 0.851), Color(red: 0, green: 0.663, blue: 0.780), Color(red: 0.404, green: 0.910, blue: 0.976))
            row(board.teamB, board.scoreB, Color(red: 0.851, green: 0.118, blue: 0.271), Color(red: 1, green: 0.478, blue: 0), Color(red: 1, green: 0.820, blue: 0.400))
        }
        .frame(width: 320)
    }

    private func row(_ name: String, _ score: Int, _ start: Color, _ end: Color, _ accent: Color) -> some View {
        HStack(spacing: 0) {
            accent.frame(width: 8)
            Text(name)
                .font(.system(size: 18, weight: .bold))
                .foregroundColor(.white)
                .lineLimit(1)
                .padding(.horizontal, 10)
                .frame(maxWidth: .infinity, alignment: .leading)
            Text("\(score)")
                .font(.system(size: 28, weight: .bold))
                .monospacedDigit()
                .foregroundColor(Color(red: 0.063, green: 0.075, blue: 0.102))
                .frame(width: 64, height: 46)
                .background(Color(red: 0.969, green: 0.973, blue: 0.980))
        }
        .frame(height: 46)
        .background(LinearGradient(gradient: Gradient(colors: [start, end]), startPoint: .leading, endPoint: .trailing))
    }
}
