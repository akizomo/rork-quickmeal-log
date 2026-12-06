import AppIntents
import WidgetKit

/// キーを押したとき: アプリを開かずに待ち行列へ積む。記録の確定 (量・PFC の計算) はアプリが前面に来たときに行う。
struct LogFoodIntent: AppIntent {
  static var title: LocalizedStringResource = "Log food"
  static var isDiscoverable: Bool = false

  @Parameter(title: "Key ID") var keyId: String

  init() {}
  init(keyId: String) { self.keyId = keyId }

  func perform() async throws -> some IntentResult {
    guard let state = WidgetStore.loadState(),
          let key = (state.keys + (state.keysIngredient ?? [])).first(where: { $0.id == keyId }) else {
      return .result()
    }
    let now = Date()
    var pending = WidgetStore.loadPending()
    pending.append(PendingEntry(
      id: key.id,
      name: key.name,
      emoji: key.emoji,
      macro: key.macro,
      timestamp: (now.timeIntervalSince1970 * 1000).rounded(),
      dateKey: WidgetStore.todayKey(now)
    ))
    WidgetStore.savePending(pending)
    WidgetCenter.shared.reloadTimelines(ofKind: WidgetStore.kind)
    return .result()
  }
}

/// 「取り消す」: まだアプリに取り込まれていない最後の記録を待ち行列から外す。
/// 取り込み済みなら待ち行列は空で、ボタン自体が出ない (アプリ側のトーストで取り消せる)。
struct UndoLastLogIntent: AppIntent {
  static var title: LocalizedStringResource = "Undo last log"
  static var isDiscoverable: Bool = false

  init() {}

  func perform() async throws -> some IntentResult {
    var pending = WidgetStore.loadPending()
    if !pending.isEmpty {
      pending.removeLast()
      WidgetStore.savePending(pending)
    }
    WidgetCenter.shared.reloadTimelines(ofKind: WidgetStore.kind)
    return .result()
  }
}
