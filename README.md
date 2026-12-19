# 观众席雅座一位

[主页](https://guanzhong2007.github.io/) · [K 线节奏音游](https://guanzhong2007.github.io/#game) · [盘上斗法](https://guanzhong2007.github.io/#duel)

用原生 HTML、CSS、JavaScript、Canvas 和 Web Audio 编写。静态部署，不需要打包。可在根目录运行 `python -m http.server 8080 --bind 127.0.0.1`，然后打开 http://127.0.0.1:8080/ 。

- 点击海边的椅子进入看海模式。浪声需主动开启。
- 音游包含两首程序合成乐曲。键盘默认使用 1、2、3、4，对应四个轨道。进阶模式增加方向组合键。自选音频与谱面保存在当前浏览器的 IndexedDB 中。浏览器不支持的音频编码需先转码。自动谱面依据瞬态和能量生成，支持导出 JSON 再调节。
- 盘上斗法为单人模拟对局。每秒刷新，十秒一根蜡烛。持仓与资金仅为游戏数值。离开游戏会暂停，刷新结束对局。

## 素材与数据

首页和选人插画使用 OpenAI 图像生成工具原创制作。标题使用 [Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng) 的字形子集，遵循 [SIL OFL 1.1](sea/OFL.txt)。

盘上斗法从 Binance 公开的三个 15 分钟合约行情档案提取相对变化，重新缩放并叠加游戏技能。虚构股票与实际标的没有对应关系。原始档案为 [BTCUSDT 2024-03-01](https://data.binance.vision/data/futures/um/daily/klines/BTCUSDT/15m/BTCUSDT-15m-2024-03-01.zip)、[ETHUSDT 2024-05-22](https://data.binance.vision/data/futures/um/daily/klines/ETHUSDT/15m/ETHUSDT-15m-2024-05-22.zip)、[SOLUSDT 2024-07-15](https://data.binance.vision/data/futures/um/daily/klines/SOLUSDT/15m/SOLUSDT-15m-2024-07-15.zip)。

[旧版盘上斗法局域网源代码和许可](https://github.com/guanzhong2007/guanzhong2007.github.io/tree/bae94f48b3874d5149b6c9ad599dda57bf6ec6df/duel/source) 保留在 Git 历史中，当前站点无需启动联机服务器。
