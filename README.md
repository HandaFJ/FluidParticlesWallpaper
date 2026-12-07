# WebGL Fluid Particles Wallpaper (Wallpaper Engine)



https://github.com/user-attachments/assets/2044573d-7773-4687-83df-a96dff2f1c32



WebGL2（FBO / ピンポンバッファ）を用いた、Wallpaper Engine 向けの軽量な流体風パーティクルWeb壁紙です。マウス操作に反応して滑らかに流れ、時間が経つと元の配置へじわじわと戻ります。

## 特徴

- **GPU計算による軽量化**: 速度場の計算やパーティクル座標・復元力の更新をフラグメントシェーダーで処理し、数万個のパーティクルを動かしながらCPU負荷を抑えます。
- **復元力による復帰**: 初期座標（ホーム位置）を保持しており、マウスで画面外へ押し出されても元の状態へゆっくり戻ります。
- **ローカル完結**: 外部通信を行わず、ローカルファイルのみで動作します。
- **Wallpaper Engine 連携**: `project.json` と `window.wallpaperPropertyListener` 経由で色や渦の強さなどのプロパティ連携に対応しています。

## フォルダ構成

```text
├── README.md
└── fluid-wallpaper/
    ├── index.html
    ├── main.js
    ├── project.json
    └── shaders/
        ├── base.vert
        ├── splat.frag
        ├── advect.frag
        ├── update.frag
        ├── render.vert
        └── render.frag
```

## 使い方（Wallpaper Engine への導入）

1. このリポジトリのファイルをダウンロード（または `git clone`）します。
2. Wallpaper Engine の「壁紙エディタ」からWeb壁紙を作成し、プロジェクトフォルダをエクスプローラーで開きます。
3. プロジェクトフォルダ直下に本リポジトリのファイルを配置します（既存の `project.json` がある場合は設定項目を確認・統合してください）。
4. エディタまたは Wallpaper Engine の「インストール済み」一覧から壁紙を選択して適用します。

## カスタマイズ

- パーティクル数・グリッド解像度: `main.js` の `config.particleCount` や `config.simResolution` を変更すると密度や負荷を調整できます（大きくすると負荷が上がります）。
- 流れ・戻り方の調整: `main.js` の `config` にある `velocityDissipation`、`particleDrag`、`curlStrength`、`returnStrength` で滑らかさや元の位置へ戻る速さを調整できます。
- 描画・色付け: `shaders/render.frag` を編集することで、パーティクルの発光や色の変化をカスタマイズできます。
- Wallpaper Engine プロパティ: `project.json` の `general.properties` と `main.js` の `applyUserProperties` で連携項目を追加・変更できます。
