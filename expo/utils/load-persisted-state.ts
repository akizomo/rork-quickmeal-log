/**
 * 保存データの読み込み。
 * 原則: **読み込みに失敗しても、保存されている記録を失わない。**
 * 起動直後に読み込み結果がそのまま保存し直されることがあるので、失敗を「空の状態」にすり替えると
 * 元のデータが上書きされる。
 */

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface LoadPersistedStateOptions<T> {
  storage: KeyValueStore;
  key: string;
  /** 保存データが無いとき (と、壊れていて退避できたとき) の初期状態 */
  fresh: () => T;
  /** 解析した保存データに既定値を補う */
  normalize: (parsed: Partial<T>) => T;
  /** 保存済みの値の換算。適用した場合は changed: true */
  migrate: (state: T) => { state: T; changed: boolean };
  now?: () => number;
}

export const corruptBackupKey = (key: string, timestamp: number) => `${key}-corrupt-backup-${timestamp}`;

function parseObject<T>(raw: string): Partial<T> {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Persisted state is not an object');
  }
  return parsed as Partial<T>;
}

/**
 * 例外を投げた場合、呼び出し側は読み込み未完了のままにして、何も保存してはいけない。
 */
export async function loadPersistedState<T>({
  storage,
  key,
  fresh,
  normalize,
  migrate,
  now = Date.now,
}: LoadPersistedStateOptions<T>): Promise<T> {
  const raw = await storage.getItem(key);
  if (!raw) return fresh();

  let parsed: Partial<T>;
  try {
    parsed = parseObject<T>(raw);
  } catch (error) {
    console.log('[app-state] Failed to parse persisted state', error);
    // 元の文字列を退避できた場合だけ、初期状態で起動する。退避に失敗したら例外のまま (上書きしない)。
    await storage.setItem(corruptBackupKey(key, now()), raw);
    return fresh();
  }

  // ここで失敗するのはコード側の不具合。データは正常なので、投げて保存を止める (修正版で読める)。
  const loaded = normalize(parsed);

  // 換算は1回だけが前提なので、適用したら**ここで直ちに永続化**する。メモリ上だけで済ませると、
  // 次の保存より前にアプリが落ちたとき、次回起動で同じ換算を二重に掛けてしまう。
  let result: { state: T; changed: boolean };
  try {
    result = migrate(loaded);
  } catch (error) {
    // 未移行のまま使う。適用済みの印が付かないので、次回起動でやり直せる。
    console.log('[app-state] Failed to apply data migrations', error);
    return loaded;
  }
  if (result.changed) {
    try {
      await storage.setItem(key, JSON.stringify(result.state));
      console.log('[app-state] Applied data migrations');
    } catch (persistError) {
      // 書けなかった場合も記録は失わない (旧データが未適用のまま残るので、次回起動でやり直せる。
      // メモリ上の移行済み状態は、次の通常の保存で印つきで書き込まれる)。
      console.log('[app-state] Failed to persist data migrations', persistError);
    }
  }
  return result.state;
}
