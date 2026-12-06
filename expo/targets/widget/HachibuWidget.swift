import AppIntents
import SwiftUI
import WidgetKit

// MARK: - Configuration (ウィジェットを長押し → 「ウィジェットを編集」)

/// キーの出どころ。設定は「食材だけにする」のスイッチ (オフ = お気に入り(自動)、オン = 食材)
enum KeySource: String {
  case favorites
  case ingredients
}

struct KeySourceIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "Keys"
  static var description = IntentDescription("Choose which 9 keys to show")

  @Parameter(title: "Ingredients only", default: false)
  var ingredientsOnly: Bool

  var source: KeySource { ingredientsOnly ? .ingredients : .favorites }
}

// MARK: - Timeline

struct DayEntry: TimelineEntry {
  let date: Date
  let state: WidgetState?
  var source: KeySource = .favorites
  /// 今日の、まだアプリに取り込まれていない記録
  let pending: [PendingEntry]
  /// 押した直後だけ「◯◯を記録しました · 取り消す」を出す
  let justLogged: PendingEntry?

  var consumed: Macro {
    guard let state else { return .zero }
    let base = state.dateKey == WidgetStore.todayKey(date) ? state.consumed : .zero
    return pending.reduce(base) { $0 + $1.macro }
  }

  var target: Macro { state?.target ?? .zero }
  /// 設定で選んだ9つのキー。食材は、古いアプリが書いた値に無ければお気に入りと同じ
  var keys: [WidgetKey] {
    guard let state else { return [] }
    return source == .ingredients ? (state.keysIngredient ?? state.keys) : state.keys
  }
  var ratio: Double { target.kcal > 0 ? consumed.kcal / target.kcal : 0 }
  var remaining: Int { Int((target.kcal - consumed.kcal).rounded()) }
  var strings: WidgetStrings { WidgetStrings(lang: state?.lang ?? "ja") }
}

struct Provider: AppIntentTimelineProvider {
  /// 押してから「記録しました」を出しておく長さ (ホームの UndoToast と同じくらい)
  static let justLoggedSeconds: TimeInterval = 6

  func placeholder(in context: Context) -> DayEntry {
    DayEntry(date: Date(), state: .preview, pending: [], justLogged: nil)
  }

  func snapshot(for configuration: KeySourceIntent, in context: Context) async -> DayEntry {
    let state = WidgetStore.loadState() ?? (context.isPreview ? .preview : nil)
    return DayEntry(date: Date(), state: state, source: configuration.source, pending: todayPending(Date()), justLogged: nil)
  }

  func timeline(for configuration: KeySourceIntent, in context: Context) async -> Timeline<DayEntry> {
    let now = Date()
    let state = WidgetStore.loadState()
    let source = configuration.source
    let pending = todayPending(now)
    var entries: [DayEntry] = []

    if let last = pending.last {
      let loggedAt = Date(timeIntervalSince1970: last.timestamp / 1000)
      let until = loggedAt.addingTimeInterval(Self.justLoggedSeconds)
      if until > now {
        entries.append(DayEntry(date: now, state: state, source: source, pending: pending, justLogged: last))
        entries.append(DayEntry(date: until, state: state, source: source, pending: pending, justLogged: nil))
      }
    }
    if entries.isEmpty {
      entries.append(DayEntry(date: now, state: state, source: source, pending: pending, justLogged: nil))
    }
    // 日が変わったら 0 から (アプリが開かれていなくても)
    let midnight = Calendar.current.startOfDay(for: now).addingTimeInterval(24 * 60 * 60 + 1)
    entries.append(DayEntry(date: midnight, state: state, source: source, pending: [], justLogged: nil))
    return Timeline(entries: entries, policy: .after(midnight))
  }

  private func todayPending(_ now: Date) -> [PendingEntry] {
    let today = WidgetStore.todayKey(now)
    return WidgetStore.loadPending().filter { $0.dateKey == today }
  }
}

// MARK: - Strings

/// アプリの locales/*.json と同じ言葉 (Swift から i18n のランタイムを使えないため、使う分だけ写す)
struct WidgetStrings {
  let lang: String
  var isJa: Bool { !lang.hasPrefix("en") }

  var remaining: String { isJa ? "のこり" : "Left" }
  var over: String { isJa ? "こえた" : "Over" }
  func ofTarget(_ kcal: Int) -> String { "/ \(format(kcal)) kcal" }
  func logged(_ name: String) -> String { isJa ? "\(name) を記録しました" : "Logged \(name)" }
  var undo: String { isJa ? "取り消す" : "Undo" }
  var setUp: String { isJa ? "アプリを開くと、今日の量が出ます" : "Open Hachibu to see today" }
  var galleryDescription: String { isJa ? "のこりの量と、9つのキーで記録" : "What's left today, and 9 keys to log" }

  func format(_ n: Int) -> String {
    let f = NumberFormatter()
    f.numberStyle = .decimal
    f.locale = Locale(identifier: isJa ? "ja_JP" : "en_US")
    return f.string(from: NSNumber(value: n)) ?? "\(n)"
  }
}

// MARK: - Parts

/// 「のこり」+ 大きい細字の数字 + 「食べた量 / 目標 kcal」(ホームの DaySummary と同じ並び)
struct RemainingBlock: View {
  let entry: DayEntry
  /// numeric トークン (hero 64 / large 44 / medium 34) のどれか
  var numberSize: CGFloat
  var alignment: HorizontalAlignment = .center

  var body: some View {
    let s = entry.strings
    VStack(alignment: alignment, spacing: 0) {
      Text(entry.remaining < 0 ? s.over : s.remaining)
        .font(.system(size: 11))
        .foregroundStyle(Color("widgetSecondary"))
      Text(s.format(abs(entry.remaining)))
        .font(.system(size: numberSize, weight: .light))
        .tracking(numberSize >= 44 ? -1 : -0.8)
        .foregroundStyle(Color("widgetPrimary"))
        .minimumScaleFactor(0.6)
        .lineLimit(1)
        .contentTransition(.numericText(value: Double(entry.remaining)))
      HStack(spacing: 3) {
        Text(s.format(Int(entry.consumed.kcal.rounded())))
          .font(.system(size: 13, weight: .semibold))
          .foregroundStyle(Color("widgetPrimary"))
        Text(s.ofTarget(Int(entry.target.kcal.rounded())))
          .font(.system(size: 13))
          .foregroundStyle(Color("widgetSecondary"))
      }
      .lineLimit(1)
      .minimumScaleFactor(0.85)
    }
  }
}

struct PfcRow: View {
  let entry: DayEntry

  var body: some View {
    let c = entry.consumed
    let t = entry.target
    HStack(spacing: 12) {
      PfcBar(name: "P", current: c.p, target: t.p, bar: Color("proteinBar"), track: Color("proteinTrack"))
      PfcBar(name: "F", current: c.f, target: t.f, bar: Color("fatBar"), track: Color("fatTrack"))
      PfcBar(name: "C", current: c.c, target: t.c, bar: Color("carbsBar"), track: Color("carbsTrack"))
    }
  }
}

struct PfcBar: View {
  let name: String
  let current: Double
  let target: Double
  let bar: Color
  let track: Color

  var body: some View {
    let ratio = target > 0 ? min(1, current / target) : 0
    VStack(alignment: .leading, spacing: 3) {
      HStack(spacing: 4) {
        Text(name).font(.system(size: 11)).foregroundStyle(Color("widgetSecondary"))
        Spacer(minLength: 0)
        Text("\(Int(current.rounded()))/\(Int(target.rounded()))")
          .font(.system(size: 11, weight: .semibold))
          .foregroundStyle(Color("widgetPrimary"))
      }
      .lineLimit(1)
      GeometryReader { geo in
        ZStack(alignment: .leading) {
          Capsule().fill(track)
          Capsule().fill(bar).frame(width: geo.size.width * ratio)
        }
      }
      .frame(height: 4)
    }
  }
}

/// キーの見た目 (ホームの9キー: 白い角丸に絵文字と名前)
struct KeyFace: View {
  let key: WidgetKey
  var radius: CGFloat
  var emojiSize: CGFloat

  var body: some View {
    VStack(spacing: emojiSize < 16 ? 0 : 2) {
      Text(key.emoji).font(.system(size: emojiSize))
      Text(key.name)
        .font(.system(size: 11, weight: .semibold))
        .foregroundStyle(Color("widgetPrimary"))
        .lineLimit(2)
        .minimumScaleFactor(0.8)
        .multilineTextAlignment(.center)
    }
    .padding(.horizontal, emojiSize < 16 ? 2 : 4)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(
      RoundedRectangle(cornerRadius: radius, style: .continuous)
        .fill(Color("widgetRaised"))
        // elevation.xs (押せる面の微かな持ち上がり)
        .shadow(color: Color.black.opacity(0.04), radius: 2, y: 1)
    )
    .overlay(alignment: .topTrailing) {
      // 押すとアプリが開くキーだけ、小さな印を付ける
      if key.opensApp == true {
        Image(systemName: "chevron.right")
          .font(.system(size: 9, weight: .bold))
          .foregroundStyle(Color("widgetSecondary"))
          .padding(.top, 6)
          .padding(.trailing, 8)
      }
    }
  }
}

/// ホームの9キー。押すと標準の量で記録 (アプリは開かない)。1タップで記録しないキー (おやつ甘飲) は、押すとアプリが開いて記録シートが出る
struct KeyButton: View {
  let key: WidgetKey
  var radius: CGFloat
  var emojiSize: CGFloat

  var body: some View {
    if key.opensApp == true, let url = URL(string: "hachibu://log/\(key.id)") {
      Link(destination: url) {
        KeyFace(key: key, radius: radius, emojiSize: emojiSize)
      }
      .accessibilityLabel(key.name)
    } else {
      Button(intent: LogFoodIntent(keyId: key.id)) {
        KeyFace(key: key, radius: radius, emojiSize: emojiSize)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(key.name)
    }
  }
}

struct KeyGrid: View {
  let keys: [WidgetKey]
  var spacing: CGFloat
  var radius: CGFloat
  var emojiSize: CGFloat

  var body: some View {
    let rows = stride(from: 0, to: 9, by: 3).map { Array(keys.dropFirst($0).prefix(3)) }
    VStack(spacing: spacing) {
      ForEach(0..<3, id: \.self) { r in
        HStack(spacing: spacing) {
          ForEach(0..<3, id: \.self) { c in
            if c < rows[r].count {
              KeyButton(key: rows[r][c], radius: radius, emojiSize: emojiSize)
            } else {
              Color.clear
            }
          }
        }
      }
    }
  }
}

/// 押した直後の2行 (ホームの UndoToast と同じ「見出し + 操作」)。名前が長くても切れないよう、取り消すは下の行にする
struct LoggedRow: View {
  let entry: DayEntry
  let logged: PendingEntry
  /// true = 1行 (大: PFC とキーの間の細い帯)
  var inline = false

  var body: some View {
    let layout = inline ? AnyLayout(HStackLayout(spacing: 8)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
    layout {
      Text(entry.strings.logged(logged.name))
        .font(.system(size: 13))
        .foregroundStyle(Color("widgetPrimary"))
        .lineLimit(inline ? 1 : 2)
        .minimumScaleFactor(0.85)
        .fixedSize(horizontal: false, vertical: !inline)
      Button(intent: UndoLastLogIntent()) {
        Text(entry.strings.undo)
          .font(.system(size: 13, weight: .semibold))
          .foregroundStyle(Color("widgetAction"))
          .padding(.vertical, inline ? 0 : 2)
          .fixedSize()
      }
      .buttonStyle(.plain)
    }
  }
}

struct SetUpView: View {
  let strings: WidgetStrings

  var body: some View {
    Text(strings.setUp)
      .font(.system(size: 13))
      .foregroundStyle(Color("widgetSecondary"))
      .multilineTextAlignment(.center)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

// MARK: - Families

struct HachibuWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: DayEntry

  var body: some View {
    Group {
      if entry.state == nil {
        switch family {
        case .accessoryInline, .accessoryCircular, .accessoryRectangular:
          Text("Hachibu")
        default:
          SetUpView(strings: entry.strings)
        }
      } else {
        content
      }
    }
    .widgetURL(URL(string: "hachibu://"))
    .containerBackground(for: .widget) {
      switch family {
      case .accessoryInline, .accessoryCircular, .accessoryRectangular:
        AccessoryWidgetBackground()
      default:
        WaterBackground(ratio: entry.ratio)
      }
    }
  }

  @ViewBuilder
  var content: some View {
    let keys = entry.keys
    switch family {
    case .systemSmall:
      // 小: 水位と「のこり」だけ (キーを置くと指で押せる大きさにならない)
      RemainingBlock(entry: entry, numberSize: 44)
        .frame(maxWidth: .infinity, maxHeight: .infinity)

    case .systemMedium:
      HStack(spacing: 12) {
        VStack(alignment: .leading, spacing: 0) {
          RemainingBlock(entry: entry, numberSize: 34, alignment: .leading)
          Spacer(minLength: 0)
          if let logged = entry.justLogged {
            LoggedRow(entry: entry, logged: logged)
          }
        }
        .frame(width: 108, alignment: .leading)
        KeyGrid(keys: keys, spacing: 4, radius: 16, emojiSize: 13)
      }

    case .systemLarge:
      VStack(spacing: 0) {
        RemainingBlock(entry: entry, numberSize: 44)
        Spacer(minLength: 8)
        PfcRow(entry: entry)
        Spacer(minLength: 8)
        Group {
          if let logged = entry.justLogged {
            LoggedRow(entry: entry, logged: logged, inline: true)
          } else {
            Color.clear
          }
        }
        .frame(height: 18)
        Spacer(minLength: 6)
        KeyGrid(keys: keys, spacing: 8, radius: 20, emojiSize: 19)
          .frame(height: 188)
      }

    case .accessoryCircular:
      Gauge(value: min(1, entry.ratio)) {
        Text(entry.remaining < 0 ? entry.strings.over : entry.strings.remaining)
      } currentValueLabel: {
        Text(entry.strings.format(abs(entry.remaining)))
          .font(.system(size: 13, weight: .medium))
          .minimumScaleFactor(0.5)
      }
      .gaugeStyle(.accessoryCircularCapacity)

    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 0) {
        Text(entry.remaining < 0 ? entry.strings.over : entry.strings.remaining)
          .font(.system(size: 13))
        Text("\(entry.strings.format(abs(entry.remaining))) kcal")
          .font(.system(size: 24, weight: .light))
          .minimumScaleFactor(0.8)
        Text("\(entry.strings.format(Int(entry.consumed.kcal.rounded()))) \(entry.strings.ofTarget(Int(entry.target.kcal.rounded())))")
          .font(.system(size: 11))
          .foregroundStyle(.secondary)
      }
      .frame(maxWidth: .infinity, alignment: .leading)

    case .accessoryInline:
      Text("\(entry.remaining < 0 ? entry.strings.over : entry.strings.remaining) \(entry.strings.format(abs(entry.remaining))) kcal")

    default:
      RemainingBlock(entry: entry, numberSize: 44)
    }
  }
}

struct HachibuWidget: Widget {
  var body: some WidgetConfiguration {
    let strings = WidgetStrings(lang: Locale.preferredLanguages.first ?? "ja")
    return AppIntentConfiguration(kind: WidgetStore.kind, intent: KeySourceIntent.self, provider: Provider()) { entry in
      HachibuWidgetView(entry: entry)
    }
    .configurationDisplayName("Hachibu")
    .description(strings.galleryDescription)
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}

@main
struct HachibuWidgetBundle: WidgetBundle {
  var body: some Widget {
    HachibuWidget()
  }
}

// MARK: - Preview data

extension WidgetState {
  /// ギャラリーとプレースホルダー用 (実データではない)
  static let preview = WidgetState(
    v: 1,
    dateKey: WidgetStore.todayKey(),
    consumed: Macro(kcal: 1240, p: 62, f: 38, c: 150),
    target: Macro(kcal: 1800, p: 100, f: 50, c: 230),
    lang: Locale.preferredLanguages.first ?? "ja",
    keys: [
      WidgetKey(id: "staple", emoji: "🍚", name: "ごはん", macro: .zero),
      WidgetKey(id: "lean_protein", emoji: "🍗", name: "鶏むね", macro: .zero),
      WidgetKey(id: "egg", emoji: "🥚", name: "卵", macro: .zero),
      WidgetKey(id: "a", emoji: "🥗", name: "サラダ", macro: .zero),
      WidgetKey(id: "b", emoji: "🍜", name: "ラーメン", macro: .zero),
      WidgetKey(id: "c", emoji: "🍙", name: "おにぎり", macro: .zero),
      WidgetKey(id: "d", emoji: "🥛", name: "牛乳", macro: .zero),
      WidgetKey(id: "e", emoji: "🍌", name: "バナナ", macro: .zero),
      WidgetKey(id: "f", emoji: "☕️", name: "カフェラテ", macro: .zero),
    ]
  )
}
