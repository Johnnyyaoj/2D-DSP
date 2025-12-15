# 开发日志与架构文档 (Development Log)

## 项目概述
这是一个基于 HTML5 Canvas 和 Vanilla JS 的 2D 自动化工厂游戏（类似异星工厂/戴森球计划）。

## 当前架构 (2025-12-16 更新)
项目已完成核心代码重构，从面向过程转为面向对象 (OOP)。

### 核心类结构 (`js/game.js`)
- **GridSystem**: 处理网格坐标、方向 (`DIRECTIONS`) 和边界检查。
- **Building (基类)**: 所有建筑的父类。
  - **IO 系统 (`this.io`)**: 统一管理输入输出。
    - `inputs`: 允许输入的物品列表。
    - `outputs`: 允许产出的物品列表。
    - `inventory`: 内部库存。
    - `outputBuffer`: 产出缓存（等待机械爪抓取）。
    - 方法: `accepts()`, `receiveInput()`, `takeOutput()`。
- **子类实现**:
  - `Miner`: 自动产出铁矿到传送带。
  - `Belt`: 传输系统，通过 `transportLoop` 处理物品移动。
  - `Inserter`: 机械爪，统一调用 `source.io.takeOutput()` 和 `dest.io.receiveInput()`。
  - `Assembler`: 制造台，消耗 `inventory` 原料，生成产品到 `outputBuffer`。
  - `Storage`: 存储箱，增加全局资源计数。

### 游戏循环
1. **Game Loop (1Hz)**: 计算电力 -> 调用所有建筑的 `tick(deltaTime, hasPower)`。
2. **Transport Loop (20Hz)**: 处理传送带上的物品位移。
3. **Render Loop (60Hz)**: 绘图。

## 当前进度
- [x] 基础网格与渲染 (16:9 布局)。
- [x] 基础资源 (铁矿、电力)。
- [x] 核心建筑 (风电、矿机、传送带、爪子、箱子、制造台)。
- [x] **重构**: 统一 IO 接口，修复制造台产出无法被爪子抓取的问题。
- [x] 拖拽建造传送带。

## 待办事项 (TODO)
1. **铜资源链**:
   - 添加铜矿石 (`copper-ore`) 和铜板 (`copper-plate`)。
   - 添加铜相关的配方（如线圈）。
2. **科技树系统**:
   - 需要消耗资源来解锁新建筑。
3. **UI 优化**:
   - 显示更详细的建筑信息面板。
4. **存档系统**:
   - 利用 `localStorage` 保存 `gameState`。

## 跨设备开发指南
在更换设备后，请让 AI 阅读此文件以恢复上下文：
> "请阅读 DEVELOPMENT.md，了解当前项目架构和进度，然后帮我处理..."
