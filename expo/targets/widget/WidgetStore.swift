import Foundation
import WidgetKit

/// アプリとウィジェットが共有する置き場 (App Group の UserDefaults)。
///
/// - `widgetState`: アプリが書く。今日の摂取・目標・PFC と、9つのキー (`utils/ios-widget.ts`)
/// - `widgetPending`: ウィジェットが書く。キーを押した記録の待ち行列。アプリが前面に来たときに取り込んで空にする
///
/// ウィジェットは計算をしない (Android 版と同じ「ダムウィジェット + pending queue」)。
/// 押した直後の表示だけは、待ち行列のぶんを足して先に進める。
enum WidgetStore {
  static let appGroup = "group.app.akizony.hachibu"
  static let stateKey = "widgetState"
  static let pendingKey = "widgetPending"
  static let kind = "HachibuDayWidget"

  static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

  static func loadState() -> WidgetState? {
    guard let raw = defaults?.string(forKey: stateKey), let data = raw.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(WidgetState.self, from: data)
  }

  static func loadPending() -> [PendingEntry] {
    guard let raw = defaults?.string(forKey: pendingKey), let data = raw.data(using: .utf8) else { return [] }
    return (try? JSONDecoder().decode([PendingEntry].self, from: data)) ?? []
  }

  static func savePending(_ entries: [PendingEntry]) {
    guard let data = try? JSONEncoder().encode(entries), let raw = String(data: data, encoding: .utf8) else { return }
    defaults?.set(raw, forKey: pendingKey)
  }

  static func todayKey(_ date: Date = Date()) -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = .current
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: date)
  }
}

struct Macro: Codable, Hashable {
  var kcal: Double
  var p: Double
  var f: Double
  var c: Double

  static let zero = Macro(kcal: 0, p: 0, f: 0, c: 0)

  static func + (a: Macro, b: Macro) -> Macro {
    Macro(kcal: a.kcal + b.kcal, p: a.p + b.p, f: a.f + b.f, c: a.c + b.c)
  }
}

struct WidgetKey: Codable, Hashable, Identifiable {
  /// Identity ID か、バケットキー (アプリ側で先頭の Identity に解決する)
  var id: String
  var emoji: String
  var name: String
  /// 標準の量 (タップで記録される量) の値。押した直後の表示にだけ使う
  var macro: Macro
  /// true = 押すと記録せずアプリを開いて記録シートを出す (hachibu://log/<id>)。無ければ false
  var opensApp: Bool?
}

struct WidgetState: Codable {
  var v: Int
  /// consumed がどの日の値か。日をまたいだらウィジェット側で 0 から数える
  var dateKey: String
  var consumed: Macro
  var target: Macro
  /// "ja" | "en-US"
  var lang: String
  /// お気に入り (ピン留め → 自動 → 足りなければ食材) のキー
  var keys: [WidgetKey]
  /// 食材9ボタンのキー。古いアプリが書いた値には無いので、無ければ keys を使う
  var keysIngredient: [WidgetKey]?
}

struct PendingEntry: Codable, Hashable {
  /// 押したキーの ID (Identity ID かバケットキー)
  var id: String
  var name: String
  var emoji: String
  var macro: Macro
  /// ミリ秒 (Android 版の timestamp と同じ単位)
  var timestamp: Double
  var dateKey: String
}
