import { corruptBackupKey, loadPersistedState, type LoadPersistedStateOptions } from './load-persisted-state';

interface State {
  logs: string[];
}

const KEY = 'state';

function memoryStorage(initial: Record<string, string> = {}, failWrites = false) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      if (failWrites) throw new Error('disk full');
      data.set(k, v);
    },
  };
}

const load = (storage: ReturnType<typeof memoryStorage>, overrides: Partial<LoadPersistedStateOptions<State>> = {}) =>
  loadPersistedState<State>({
    storage,
    key: KEY,
    fresh: () => ({ logs: [] }),
    normalize: (parsed) => ({ logs: parsed.logs ?? [] }),
    migrate: (state) => ({ state, changed: false }),
    now: () => 1,
    ...overrides,
  });

const saved = JSON.stringify({ logs: ['a'] });
const boom = () => {
  throw new Error('bug');
};

describe('loadPersistedState', () => {
  it('保存データが無ければ初期状態で、何も書かない', async () => {
    const storage = memoryStorage();
    await expect(load(storage)).resolves.toEqual({ logs: [] });
    expect(storage.data.size).toBe(0);
  });

  it.each(['{"logs":["a"', 'null', '[]'])('壊れた保存データ %s は退避してから初期状態にする', async (raw) => {
    const storage = memoryStorage({ [KEY]: raw });
    await expect(load(storage)).resolves.toEqual({ logs: [] });
    expect(storage.data.get(corruptBackupKey(KEY, 1))).toBe(raw);
  });

  it('退避できなければ例外にして、元のデータを残す', async () => {
    const storage = memoryStorage({ [KEY]: '{broken' }, true);
    await expect(load(storage)).rejects.toThrow('disk full');
    expect(storage.data.get(KEY)).toBe('{broken');
  });

  it('既定値の補完で失敗したら例外にして、元のデータを残す', async () => {
    const storage = memoryStorage({ [KEY]: saved });
    await expect(load(storage, { normalize: boom })).rejects.toThrow('bug');
    expect([...storage.data]).toEqual([[KEY, saved]]);
  });

  it('移行で失敗したら未移行のまま読み込み、元のデータを残す', async () => {
    const storage = memoryStorage({ [KEY]: saved });
    await expect(load(storage, { migrate: boom })).resolves.toEqual({ logs: ['a'] });
    expect([...storage.data]).toEqual([[KEY, saved]]);
  });

  it('移行した結果はすぐに保存する', async () => {
    const storage = memoryStorage({ [KEY]: saved });
    await load(storage, { migrate: () => ({ state: { logs: ['b'] }, changed: true }) });
    expect(storage.data.get(KEY)).toBe(JSON.stringify({ logs: ['b'] }));
  });

  it('移行結果を保存できなくても、移行後の状態で読み込む', async () => {
    const storage = memoryStorage({ [KEY]: saved }, true);
    await expect(load(storage, { migrate: () => ({ state: { logs: ['b'] }, changed: true }) })).resolves.toEqual({
      logs: ['b'],
    });
    expect(storage.data.get(KEY)).toBe(saved);
  });
});
