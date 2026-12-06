/**
 * ウィジェットのキーのうち、1タップで記録しないもの (「おやつ甘飲」など。`quickTapDisabled`) は、
 * 押すとアプリを開いてそのバケットの記録シートを出す。ホームで同じキーを押したときと同じ動き。
 * リンクは `hachibu://log/<バケットキー>`。
 */
const WIDGET_LOG_LINK = /^hachibu:\/\/log\/([a-z0-9_]+)\/?$/i;

export function widgetLogLink(bucketKey: string): string {
  return `hachibu://log/${bucketKey}`;
}

/** ウィジェットの記録リンクならバケットキーを返す。それ以外は null */
export function parseWidgetLogLink(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = WIDGET_LOG_LINK.exec(url.trim());
  return m ? m[1] : null;
}
