# Little Steps

[Play in your browser / 在线试玩](https://yunmo0121.github.io/Little-Steps/) · [中文游玩指南](开始使用_中文.md) · [English](#english) · [中文](#中文)

![Little Steps main menu with Kristie and her cottage](docs/screenshots/little-steps-home-final-20261117.png)

## English

Guide Kristie, a little robot, through a storybook world. Walk the routes yourself, compare BFS, Dijkstra and A*, or train a tabular Q-learning or SARSA agent and see where it goes.

The Wondergarden and The Enchanted Isles have five playable chapters each. The gardens introduce pathfinding. On the islands, tides, fog and gusts change how you plan a route. Cozy Cottage is open as a home preview, and Season Three is in design.

Move with WASD, the arrow keys or the on-screen controls. On Tidal Island, press Space or choose **Wait** to advance the tide. Progress and training data are stored in the current browser.

## 中文

《Little Steps》是一款绘本风冒险游戏。你可以跟着小机器人 Kristie 自己走一遍，再比较 BFS、Dijkstra 和 A* 的路线，或训练一次表格型 Q-learning 或 SARSA 智能体，看看它会怎么走。

花园篇和海岛篇各有五个可玩章节。花园篇从寻路入门，海岛篇加入潮汐、迷雾和阵风。小屋已开放场景预览，第三季仍在设计中。

用 WASD、方向键或屏幕按钮移动。在潮汐岛按空格或点 **Wait** 可以原地等待潮汐变化。进度和训练数据保存在当前浏览器中。

## Run and test / 运行与测试

Open `index.html` directly or serve the repository root. The game uses HTML, CSS and vanilla JavaScript with no build step.

可以直接打开 `index.html`，或在仓库根目录启动本地服务。游戏使用 HTML、CSS 和原生 JavaScript，无需构建。

```sh
python3 -m http.server 8000
```

Visit / 访问 `http://localhost:8000/`。Run the checks with Node.js / 使用 Node.js 运行测试：

```sh
for file in tests/*.cjs; do node "$file" || exit 1; done
```

[Season Two design notes](docs/SEASON_TWO_DESIGN.md) · [强化学习实验指南](docs/SEASON_TWO_LAB_CN.md) · [潮汐岛实验](docs/TIDAL_ISLAND_LAB_CN.md) · [Roadmap / 开发计划](docs/FUTURE_ROADMAP.md)

Created by [Yunmo](https://github.com/Yunmo0121). AI tools assisted with parts of the implementation and artwork. 项目由 Yunmo 制作，部分代码和美术素材使用了 AI 工具辅助。
