import { parseWidgetLogLink } from '@/utils/widget-link';

const STORE_SHOT_ROUTES = new Set(['/stats', '/status', '/weekly-recap', '/data-export', '/goal-edit', '/my-foods', '/search', '/settings']);

export function redirectSystemPath({
  path,
  initial,
}: { path: string; initial: boolean }) {
  // iOS ウィジェットの「リンクのキー」は、起動中ならルーターに遷移させない (空文字 = 何もしない)。
  // 記録シートは app-state が開くので、ここで '/' へ遷移させるとシートの表示とぶつかって画面が崩れる。
  // 起動していないときは通常どおりホームから始め、読み込みが終わってからシートを開く。
  if (!initial && parseWidgetLogLink(path)) return '';
  // 開発ビルドだけ hachibu://dev/... を /dev へ通す (Simulator から simctl openurl で開くため)
  if (__DEV__) {
    const devPath = path.replace(/^[a-z]+:\/\//, '/').replace(/^\/+/, '/');
    if (devPath === '/dev' || devPath.startsWith('/dev/')) return devPath;
    // ストア用スクリーンショットの撮影用: 主な画面も simctl openurl で直接開ける (開発ビルドだけ。本番は全てホームへ戻す)
    if (STORE_SHOT_ROUTES.has(devPath)) return devPath;
  }
  return '/';
}
