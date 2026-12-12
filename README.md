# 大喜利

最大100人で遊べる大喜利ゲーム（「朝からそれ正解」アプリからの派生）。仕様は [docs/specification.md](docs/specification.md) を参照。

```bash
npm install
npm run dev   # http://localhost:3000
```

- トップ画面からプレイヤー参加／投票のみ参加／プロジェクターを選ぶ
- 管理画面は `/admin?room=<ROOM ID>`。**最初に開いた端末だけ**が管理者になる（トークンはその端末の localStorage に保存）

## スマホから https でつなぐ

スマホを伏せたら自動で提出する機能と、画面スリープの防止は **https でないと動かない**（ブラウザの制限）。
LAN 内で遊ぶときは [mkcert](https://github.com/FiloSottile/mkcert) などで証明書を作り、環境変数で渡す。

```bash
mkcert -install
mkcert 192.168.x.x localhost   # PCのLAN内IPアドレス
SSL_KEY_FILE=./192.168.x.x+1-key.pem SSL_CERT_FILE=./192.168.x.x+1.pem npm run dev
```

- 起動ログに LAN 内の URL が出る
- スマホ側にも mkcert のルート証明書（`mkcert -CAROOT` の場所にある `rootCA.pem`）を入れて信頼させる
- http のままでも遊べるが、伏せても自動では提出されないので SUBMIT ボタンを押す
