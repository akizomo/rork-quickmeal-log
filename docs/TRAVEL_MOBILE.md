# スマホだけで開発を進める運用（海外・外出時）

Claude Code on the web（クラウド実行）を前提に、PCなしで進めるための手順。

## 出発前チェックリスト
- [ ] 作業ブランチを `main` に最新化し、未pushの変更を残さない
- [ ] CI（`lint.yml` / `eas-build.yml`）が `main` で緑
- [ ] `docs/ROADMAP.md` §3.0 の「次にやること」を最新化（旅行中の優先順位をここに書く）
- [ ] スマホのClaudeアプリで Code タブを開き、このリポジトリで1タスク試す（小さな修正→PR）
- [ ] GitHubモバイルアプリにログイン済み（PRのレビュー・マージ用）
- [ ] EAS / Play Console / Expo のログイン手段（2FA含む）をスマホで通せる

## 旅行中の進め方
1. 1回の指示は小さく（1PR = 1テーマ）。指示は「何を・どこまで・やらないこと」を書く
2. 変更はブランチ＋PRで受け取り、CIの結果で判断する
3. 実機確認が必要な変更は PR に `needs-device-check` と書き、帰国後にまとめて確認

## スマホだけではやらないこと
- 依存パッケージの追加・更新（`expo install` と `check:deps` の実機確認が必要。CLAUDE.md参照）
- ネイティブ設定（`app.json` の plugins / 権限）の変更
- 配布ビルドの作成・Play Store 提出
- 本番データや外部サービスへの一括操作

## 検証コマンド（cloud側で実行）
```bash
cd expo
npm install --legacy-peer-deps
npx tsc --noEmit
npm run check:i18n
npm run lint
npm test
```
