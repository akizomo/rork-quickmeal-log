import { buildRegistry } from '@/constants/identity';
import { parseWidgetLogLink, widgetLogLink } from './widget-link';

describe('widget-link', () => {
  it('作ったリンクは読み戻せる', () => {
    expect(parseWidgetLogLink(widgetLogLink('snack_drink'))).toBe('snack_drink');
  });
  it('末尾のスラッシュと大文字小文字を許す', () => {
    expect(parseWidgetLogLink('hachibu://log/snack_drink/')).toBe('snack_drink');
    expect(parseWidgetLogLink('HACHIBU://log/snack_drink')).toBe('snack_drink');
  });
  it('ウィジェットのリンクでないものは無視する', () => {
    expect(parseWidgetLogLink(null)).toBeNull();
    expect(parseWidgetLogLink('hachibu://')).toBeNull();
    expect(parseWidgetLogLink('hachibu://stats')).toBeNull();
    expect(parseWidgetLogLink('https://example.com/log/snack_drink')).toBeNull();
    expect(parseWidgetLogLink('hachibu://log/')).toBeNull();
    expect(parseWidgetLogLink('hachibu://log/a/b')).toBeNull();
  });
  it('食材タブの全バケットのキーがリンクとして往復できる', () => {
    const registry = buildRegistry('ja', 'ja');
    for (const b of registry.buckets) expect(parseWidgetLogLink(widgetLogLink(b.key))).toBe(b.key);
  });
});
