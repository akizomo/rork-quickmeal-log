import SwiftUI

/// ホームの水位 (PRD §6.10 / `components/HomeWater.tsx`) のウィジェット版。
/// 下から、目標に対して食べたぶんだけ満ちる。目標ちょうどで高さの8割 (腹八分目)、125% で天井。
/// ウィジェットは動かせないので、水面は止まった波 (ホームのふだんの波と同じ重ね合わせの形) にする。
enum Water {
  static let goalLevel: CGFloat = 0.8

  enum Tone {
    case within, mild, severe

    /// `utils/goals.ts` の calorieBudgetLevel と同じ境目 (110% / 130%)
    init(ratio: Double) {
      if ratio <= 1.1 { self = .within } else if ratio <= 1.3 { self = .mild } else { self = .severe }
    }

    var fill: Color {
      switch self {
      case .within: return Color("waterWithin")
      case .mild: return Color("waterMild")
      case .severe: return Color("waterSevere")
      }
    }

    var line: Color {
      switch self {
      case .within: return Color("waterWithinLine")
      case .mild: return Color("waterMildLine")
      case .severe: return Color("waterSevereLine")
      }
    }
  }
}

struct WaterSurface: Shape {
  /// 0...1 (高さに対する水位)
  var level: CGFloat
  var amplitude: CGFloat
  var phase: CGFloat
  var closed = true

  func path(in rect: CGRect) -> Path {
    let base = rect.height * (1 - level)
    func y(_ x: CGFloat) -> CGFloat {
      let u = x / max(rect.width, 1) * .pi * 2
      let wave = sin(u * 1.1 + phase) * 0.65 + sin(u * 2.3 + phase * 2) * 0.35
      return base + wave * amplitude
    }
    var p = Path()
    p.move(to: CGPoint(x: 0, y: y(0)))
    var x: CGFloat = 4
    while x <= rect.width + 4 {
      p.addLine(to: CGPoint(x: x, y: y(x)))
      x += 4
    }
    if closed {
      p.addLine(to: CGPoint(x: rect.width + 4, y: rect.height))
      p.addLine(to: CGPoint(x: 0, y: rect.height))
      p.closeSubpath()
    }
    return p
  }
}

struct WaterBackground: View {
  /// 摂取 ÷ 目標
  var ratio: Double

  var body: some View {
    GeometryReader { geo in
      let level = CGFloat(min(1, max(0, ratio) * Water.goalLevel))
      let tone = Water.Tone(ratio: ratio)
      // ウィジェットは小さいので、ホーム (4px) より波を浅くする
      let amplitude = min(3, geo.size.height * 0.012)
      ZStack(alignment: .topLeading) {
        Color("widgetSurface")
        if level > 0.001 {
          WaterSurface(level: level, amplitude: amplitude, phase: 2.4)
            .offset(y: -4)
            .fill(tone.fill.opacity(0.55))
          WaterSurface(level: level, amplitude: amplitude, phase: 0)
            .fill(tone.fill)
          // 深さ: 下ほどわずかに濃く
          WaterSurface(level: level, amplitude: amplitude, phase: 0)
            .fill(LinearGradient(
              colors: [tone.line.opacity(0), tone.line.opacity(0.14)],
              startPoint: UnitPoint(x: 0.5, y: 1 - level),
              endPoint: .bottom
            ))
          // 水面の光
          WaterSurface(level: level, amplitude: amplitude, phase: 0, closed: false)
            .stroke(tone.line.opacity(0.32), lineWidth: 1.5)
        }
        // 目標の位置: 右端の小さな刻み (横断する線は引かない)
        Capsule()
          .fill(Color("widgetAction").opacity(0.45))
          .frame(width: 10, height: 2)
          .position(x: geo.size.width - 5, y: geo.size.height * (1 - Water.goalLevel))
      }
    }
  }
}
