# 重生之我在童年动画里躲 DDL

> 被 DDL 与早八追杀的深夜，坠入失色的童年动画废墟——点亮三台记忆放映机，唤醒星猫、开心超人与洛洛。

一个纯前端 2D 俯视角恐怖潜行逃生小游戏：手电光锥探索黑暗、在梦魇巡逻中潜行、点亮老式电视造型的「记忆放映机」、唤醒童年伙伴、拉闸开启星门逃生。

在线试玩：https://art703-afk.github.io/reborn-childhood-anime/

## 玩法

- 手电光锥是唯一视野：看得见，也意味着更容易被发现；
- 双 BOSS「DDL 截止日」「早八 / 内卷」巡逻追击；
- 书柜博弈、紧急被窝、可关木门、木板、矮窗、蹲行——一整套潜行工具箱；
- 点亮 3 台记忆放映机 → 唤醒星猫 / 开心超人 / 洛洛 → 三选一强化 → 拉闸开门；
- 强光脉冲 / 伙伴星弹 / 木板 / 护盾反震可击退 BOSS（30 秒后卷土重来）；
- 结算评级 S/A/B + 可下载「童年重启档案卡」PNG + 51s 混剪彩蛋。

## 操作

| 按键 | 功能 |
|---|---|
| WASD / 方向键 | 移动 |
| Shift | 疾跑（耗体力） |
| C | 蹲行（静音、更难被发现） |
| F / 鼠标右键 | 开关手电 |
| 鼠标左键 | 强光脉冲 |
| E | 互动 / 长按点亮放映机 / 拉闸 |
| 空格 | QTE 信号校准 / 快速砸板 |
| 1 / 2 / 3 | 释放技能（升级卡出现时改为选择升级） |
| Esc | 暂停 |
| F11 / 右上按钮 | 全屏 |

触屏设备自动显示虚拟摇杆与强光 / E / 手电按钮。

## 技术

- Vite 7 + 原生 JavaScript + Canvas 2D，无游戏引擎、无 3D 库、无外部图片/音频素材；
- 2600×2600 世界、伪 2.5D 建景、96 射线实时阴影、三层 WebAudio 动态 BGM、约 180 FPS；
- 打包产物约 120KB JS + 30KB CSS（gzip 约 47KB）。

## 本地运行

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 产物在 dist/
npm run preview    # 预览构建产物
```

## 部署

推送到 `main` 分支后，GitHub Actions（`.github/workflows/deploy.yml`）会自动构建并发布到 GitHub Pages。
首次使用需在仓库 Settings → Pages 中把 Source 设为 **GitHub Actions**。

## 项目文档

- `docs/PROJECT_BRIEF_FOR_GEMINI.md`：完整项目全览（流程 / 机制 / 数值 / 文件结构）
- `docs/gemini_visual_pack/`：画面专项优化简报（给视觉协作模型使用）

## 素材说明

开场视频 `public/assets/opening.mp4`（25.2s）与混剪 `public/assets/mashup.mp4`（51.3s）为作品自有素材；其余画面与音效全部由代码实时生成。
