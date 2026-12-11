# 素材来源与授权

## 图标（`public/index.html` 中的 `<symbol id="i-*">`）

来源：[game-icons.net](https://game-icons.net/) — 授权 **CC BY 3.0**（署名）。

| 作者 | 主页 |
| --- | --- |
| Delapouite | https://delapouite.com |
| Lorc | http://lorcblog.blogspot.com |
| Skoll | https://game-icons.net |
| Sbed | http://opengameart.org/content/95-game-icons |
| Carl Olsen | https://twitter.com/unstoppableCarl |

替换与光学校准由 `tools/build-icons.mjs` 完成（`node tools/build-icons.mjs` 可重跑）：

- 读取 `E:\Study\素材\game-icons.net.svg`（可用环境变量 `GI_ROOT` 指向其它路径）
- 统一 viewBox 到 `0 0 512 512`，按每个图标的实际外接框缩放到画布 ~92%，保证不同图标的视觉重量一致
- 保持 `id` 不变，因此 `ui.js` 里的 `svg('chest')` 调用和整套按状态着色的 CSS 无需改动
- 图标以 `currentColor` 填充，颜色仍由 CSS 的 `color` 决定

遗物图标（`id="i-rl-<遗物id>"`，共 63 个）由同一脚本的 `RELIC_MAP` 生成，并会自动把
`public/src/game.js` 里 `RELICS` 的 `icon` 字段改写成 `rl-<遗物id>`。
要换某个遗物的图标，改 `RELIC_MAP` 里那一行的候选数组再重跑即可。
`fuse` 与 `torch` 两个遗物沿用原有手绘图标，不在此列。

若需替换其它图标，在 `tools/build-icons.mjs` 的 `MAP` / `RELIC_MAP` 里加一行再重跑即可。

## 其它

- 字体：系统字体栈（`styles.css` 中 `--font` / `--num` / `--display`）
