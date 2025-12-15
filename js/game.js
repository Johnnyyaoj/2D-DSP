
// ==========================================
// 游戏配置与常量
// ==========================================
const GRID_COLS = 32;
const GRID_ROWS = 18;
const CELL_SIZE = 32;

const DIRECTIONS = {
    RIGHT: 0,
    DOWN: 1,
    LEFT: 2,
    UP: 3
};

const RESOURCES = {
    ENERGY: 'energy',
    IRON: 'iron'
};

// 建筑配置
const buildingsConfig = {
    "wind-turbine": { name: "风力发电机", cost: { iron: 10 }, color: "#00bfff", symbol: "⚡", description: "产生电力" },
    "miner": { name: "采矿机", cost: { iron: 10 }, color: "#ff4500", symbol: "⛏️", description: "自动开采铁矿" },
    "belt": { name: "传送带", cost: { iron: 1 }, color: "#808080", symbol: "→", description: "运输物品" },
    "inserter": { name: "机械爪", cost: { iron: 5 }, color: "#DAA520", symbol: "🤏", description: "抓取和放置物品" },
    "storage": { name: "存储箱", cost: { iron: 20 }, color: "#8b4513", symbol: "📦", description: "存储物品" },
    "assembler": { name: "制造台", cost: { iron: 50 }, color: "#F0E68C", symbol: "⚙️", description: "加工物品" }
};

// 物品配置
const itemsConfig = {
    "iron-ore": { name: "铁矿石", color: "#a0522d", radius: 6 },
    "iron-plate": { name: "铁板", color: "#C0C0C0", radius: 6 }
};

// 配方配置
const recipes = {
    "iron-plate": {
        input: { "iron-ore": 1 },
        output: { "iron-plate": 1 },
        time: 3 // seconds
    }
};

// ==========================================
// 核心系统类
// ==========================================

class GridSystem {
    static getNextPosition(c, r, rotation) {
        let dx = 0, dy = 0;
        switch (rotation) {
            case DIRECTIONS.RIGHT: dx = 1; break;
            case DIRECTIONS.DOWN: dy = 1; break;
            case DIRECTIONS.LEFT: dx = -1; break;
            case DIRECTIONS.UP: dy = -1; break;
        }
        return { x: c + dx, y: r + dy };
    }

    static isValid(c, r) {
        return c >= 0 && c < GRID_COLS && r >= 0 && r < GRID_ROWS;
    }
}

// 基础建筑类
class Building {
    constructor(type, c, r, rotation) {
        this.type = type;
        this.c = c;
        this.r = r;
        this.rotation = rotation;
        this.config = buildingsConfig[type];
        
        // 输入输出模块
        this.io = {
            inputs: [], // 接受的物品类型
            outputs: [], // 产出的物品类型
            inventory: {}, // 内部库存
            outputBuffer: {}, // 输出缓存
            
            accepts: (itemType) => {
                // 默认逻辑：如果在 inputs 列表中，且库存未满
                return this.io.inputs.includes(itemType);
            },
            canOutput: () => {
                // 默认逻辑：检查 outputBuffer 是否有东西
                for (let key in this.io.outputBuffer) {
                    if (this.io.outputBuffer[key] > 0) return key;
                }
                return null;
            },
            takeOutput: () => {
                const key = this.io.canOutput();
                if (key) {
                    this.io.outputBuffer[key]--;
                    return key;
                }
                return null;
            },
            receiveInput: (itemType) => {
                if (this.io.accepts(itemType)) {
                    if (!this.io.inventory[itemType]) this.io.inventory[itemType] = 0;
                    this.io.inventory[itemType]++;
                    return true;
                }
                return false;
            }
        };
    }

    tick(deltaTime) {
        // 默认无行为
    }
}

// 具体建筑实现
class Miner extends Building {
    constructor(c, r, rotation) {
        super('miner', c, r, rotation);
        this.progress = 0;
    }

    tick(deltaTime, hasPower) {
        if (!hasPower) return;
        this.progress += deltaTime;
        if (this.progress >= 1.0) {
            this.progress = 0;
            // 尝试向前方吐出铁矿
            const nextPos = GridSystem.getNextPosition(this.c, this.r, this.rotation);
            if (GridSystem.isValid(nextPos.x, nextPos.y)) {
                // 检查前方是否有传送带
                const targetCell = gameState.grid[nextPos.y][nextPos.x];
                if (targetCell && targetCell.type === 'belt') {
                    // 创建物品
                    gameState.items.push({
                        id: Date.now() + Math.random(),
                        type: 'iron-ore',
                        x: nextPos.x,
                        y: nextPos.y,
                        progress: 0.5,
                        targetX: nextPos.x,
                        targetY: nextPos.y
                    });
                    gameState.stats.ironProduction++;
                }
            }
        }
    }
}

class Belt extends Building {
    constructor(c, r, rotation) {
        super('belt', c, r, rotation);
        // 传送带也是一种容器，但它的 IO 逻辑由 TransportSystem 接管
        this.io.accepts = () => true; // 传送带接受任何东西（通过爪子）
        this.io.receiveInput = (itemType) => {
            // 当爪子把东西放在传送带上时
            gameState.items.push({
                id: Date.now() + Math.random(),
                type: itemType,
                x: this.c,
                y: this.r,
                progress: 0.5,
                targetX: this.c,
                targetY: this.r
            });
            return true;
        };
    }
}

class Inserter extends Building {
    constructor(c, r, rotation) {
        super('inserter', c, r, rotation);
        this.cooldown = 0;
        this.speed = 1.0; // 1次/秒
    }

    tick(deltaTime, hasPower) {
        if (!hasPower) return;
        this.cooldown -= deltaTime;
        if (this.cooldown <= 0) {
            this.cooldown = 1.0 / this.speed;
            this.operate();
        }
    }

    operate() {
        // 获取源和目标
        const backRot = (this.rotation + 2) % 4;
        const sourcePos = GridSystem.getNextPosition(this.c, this.r, backRot);
        const destPos = GridSystem.getNextPosition(this.c, this.r, this.rotation);

        if (!GridSystem.isValid(sourcePos.x, sourcePos.y) || !GridSystem.isValid(destPos.x, destPos.y)) return;

        const sourceBuilding = gameState.grid[sourcePos.y][sourcePos.x];
        const destBuilding = gameState.grid[destPos.y][destPos.x];

        // 1. 尝试抓取
        let itemType = null;

        // 情况 A: 源是传送带
        if (sourceBuilding && sourceBuilding.type === 'belt') {
            // 查找传送带上的物品
            const itemIndex = gameState.items.findIndex(item => 
                Math.round(item.x) === sourcePos.x && Math.round(item.y) === sourcePos.y
            );
            if (itemIndex !== -1) {
                itemType = gameState.items[itemIndex].type;
                gameState.items.splice(itemIndex, 1); // 移除物品
            }
        }
        // 情况 B: 源是建筑 (使用标准 IO)
        else if (sourceBuilding && sourceBuilding.io) {
            itemType = sourceBuilding.io.takeOutput();
            // 如果没拿到输出，尝试拿库存 (仅限存储箱)
            if (!itemType && sourceBuilding.type === 'storage') {
                 // 存储箱特殊逻辑：允许抓取 inventory
                 for(let key in sourceBuilding.io.inventory) {
                     if (sourceBuilding.io.inventory[key] > 0) {
                         sourceBuilding.io.inventory[key]--;
                         itemType = key;
                         break;
                     }
                 }
            }
        }

        // 2. 尝试放置
        if (itemType) {
            let success = false;

            // 情况 C: 目标是传送带
            if (destBuilding && destBuilding.type === 'belt') {
                // 使用 Belt 的 receiveInput 逻辑 (其实就是 push 到 items)
                success = destBuilding.io.receiveInput(itemType);
            }
            // 情况 D: 目标是建筑
            else if (destBuilding && destBuilding.io) {
                success = destBuilding.io.receiveInput(itemType);
                
                // 特殊逻辑：如果是存储箱，增加全局资源
                if (success && destBuilding.type === 'storage') {
                    const value = itemType === 'iron-plate' ? 5 : 1;
                    gameState.resources.iron += value;
                }
            }

            // 如果放置失败，物品丢失 (或者应该返还？这里简化)
            if (!success) {
                console.log("Item lost: " + itemType);
            }
        }
    }
}

class Assembler extends Building {
    constructor(c, r, rotation) {
        super('assembler', c, r, rotation);
        this.io.inputs = ["iron-ore"];
        this.io.outputs = ["iron-plate"];
        this.craftingProgress = 0;
        this.currentRecipe = recipes["iron-plate"];
    }

    tick(deltaTime, hasPower) {
        if (!hasPower) return;
        // 检查是否有足够的原料
        const input = this.currentRecipe.input;
        let hasResources = true;
        for (let key in input) {
            if (!this.io.inventory[key] || this.io.inventory[key] < input[key]) {
                hasResources = false;
                break;
            }
        }

        // 检查输出是否已满 (简单限制堆叠 10)
        const output = this.currentRecipe.output;
        let outputFull = false;
        for (let key in output) {
            if (this.io.outputBuffer[key] >= 10) {
                outputFull = true;
                break;
            }
        }

        if (hasResources && !outputFull) {
            this.craftingProgress += deltaTime;
            if (this.craftingProgress >= this.currentRecipe.time) {
                this.craftingProgress = 0;
                // 消耗原料
                for (let key in input) {
                    this.io.inventory[key] -= input[key];
                }
                // 产生产品
                for (let key in output) {
                    if (!this.io.outputBuffer[key]) this.io.outputBuffer[key] = 0;
                    this.io.outputBuffer[key] += output[key];
                }
            }
        } else {
            this.craftingProgress = 0;
        }
    }
}

class Storage extends Building {
    constructor(c, r, rotation) {
        super('storage', c, r, rotation);
        this.capacity = 50;
        this.io.accepts = () => {
            let total = 0;
            for (let k in this.io.inventory) total += this.io.inventory[k];
            return total < this.capacity;
        };
    }
}

// ==========================================
// 游戏主逻辑
// ==========================================

const gameState = {
    resources: { energy: 0, iron: 90 },
    grid: Array(GRID_ROWS).fill(null).map(() => Array(GRID_COLS).fill(null)),
    items: [], // { id, type, x, y, progress, targetX, targetY }
    stats: { ironProduction: 0, energyProduction: 0, energyConsumption: 0 },
    selection: { mode: null, buildingType: null, rotation: 0 },
    hoverPos: null,
    dragStart: null
};

// DOM 引用
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const selectionInfo = document.getElementById('selection-info');

function init() {
    console.log("Game Initialized with Modular System");
    setupEvents();
    
    // 启动循环
    setInterval(gameLoop, 1000); // 逻辑 1Hz
    setInterval(transportLoop, 50); // 运输 20Hz
    requestAnimationFrame(renderLoop); // 渲染 60Hz
    
    updateDisplay();
}

function setupEvents() {
    // 按钮绑定
    document.getElementById('mine-btn').addEventListener('click', () => {
        gameState.resources.iron++;
        updateDisplay();
    });
    
    const bindBuild = (id, type) => {
        document.getElementById(id).addEventListener('click', () => setBuildMode(type));
    };
    bindBuild('build-wind-turbine-btn', 'wind-turbine');
    bindBuild('build-miner-btn', 'miner');
    bindBuild('build-belt-btn', 'belt');
    bindBuild('build-inserter-btn', 'inserter');
    bindBuild('build-storage-btn', 'storage');
    bindBuild('build-assembler-btn', 'assembler');
    
    document.getElementById('delete-btn').addEventListener('click', () => {
        gameState.selection.mode = 'delete';
        gameState.selection.buildingType = null;
        updateSelectionInfo();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'r' || e.key === 'R') {
            gameState.selection.rotation = (gameState.selection.rotation + 1) % 4;
            updateSelectionInfo();
        }
    });

    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mouseup', handleMouseUp);
    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseleave', () => { gameState.hoverPos = null; gameState.dragStart = null; });
}

function gameLoop() {
    // 1. 统计和计算能源
    let counts = { "wind-turbine": 0, "miner": 0, "assembler": 0, "inserter": 0 };
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            const b = gameState.grid[r][c];
            if (b && counts.hasOwnProperty(b.type)) counts[b.type]++;
        }
    }

    const energyProd = counts["wind-turbine"] * 1;
    const energyCons = counts["miner"] * 1 + counts["assembler"] * 2 + counts["inserter"] * 0.5;
    
    gameState.stats.energyProduction = energyProd;
    gameState.stats.energyConsumption = energyCons;
    
    const hasPower = energyProd >= energyCons;

    // 2. 执行逻辑
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            const building = gameState.grid[r][c];
            if (building) {
                building.tick(1.0, hasPower); 
            }
        }
    }
    updateDisplay();
}

function transportLoop() {
    const speed = 0.05;
    
    // 倒序遍历物品
    for (let i = gameState.items.length - 1; i >= 0; i--) {
        const item = gameState.items[i];
        item.progress += speed;

        if (item.progress >= 1.0) {
            // 到达目标格
            item.x = item.targetX;
            item.y = item.targetY;
            item.progress = 0;

            const currentCell = gameState.grid[item.y][item.x];
            
            // 如果当前在传送带上
            if (currentCell && currentCell.type === 'belt') {
                const nextPos = GridSystem.getNextPosition(item.x, item.y, currentCell.rotation);
                
                if (GridSystem.isValid(nextPos.x, nextPos.y)) {
                    const nextCell = gameState.grid[nextPos.y][nextPos.x];
                    // 只有下一格也是传送带才移动
                    if (nextCell && nextCell.type === 'belt') {
                        item.targetX = nextPos.x;
                        item.targetY = nextPos.y;
                    } else {
                        // 堵塞，停在原地
                        item.targetX = item.x;
                        item.targetY = item.y;
                        item.progress = 1.0; // 保持在末端
                    }
                } else {
                    item.targetX = item.x;
                    item.targetY = item.y;
                    item.progress = 1.0;
                }
            } else {
                // 不在传送带上？可能是被拆除了，或者刚被爪子放下
                // 如果不在传送带上，物品应该消失吗？或者变成掉落物？
                // 简单起见，如果不在传送带上，就消失
                gameState.items.splice(i, 1);
            }
        }
    }
}

function renderLoop() {
    // 清空
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 网格
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += CELL_SIZE) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += CELL_SIZE) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

    // 建筑
    for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
            const b = gameState.grid[r][c];
            if (b) drawBuilding(b, c * CELL_SIZE, r * CELL_SIZE);
        }
    }

    // 物品
    for (const item of gameState.items) {
        drawItem(item);
    }

    // 预览
    drawPreview();

    requestAnimationFrame(renderLoop);
}

function drawBuilding(b, x, y) {
    const config = buildingsConfig[b.type];
    ctx.save();
    ctx.translate(x + CELL_SIZE/2, y + CELL_SIZE/2);
    
    ctx.fillStyle = config.color;
    ctx.fillRect(-CELL_SIZE/2 + 2, -CELL_SIZE/2 + 2, CELL_SIZE - 4, CELL_SIZE - 4);
    
    ctx.rotate(b.rotation * Math.PI / 2);
    
    ctx.fillStyle = "#fff";
    ctx.font = "20px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(config.symbol, 0, 0);
    
    ctx.restore();

    // 制造台详情
    if (b.type === 'assembler') {
        // 进度条
        if (b.craftingProgress > 0) {
            const p = b.craftingProgress / 3;
            ctx.fillStyle = "#0f0";
            ctx.fillRect(x + 2, y + CELL_SIZE - 6, (CELL_SIZE - 4) * p, 4);
        }
        // 库存显示
        if (b.io.inventory["iron-ore"] > 0) {
            ctx.fillStyle = "#fff";
            ctx.font = "10px Arial";
            ctx.fillText(b.io.inventory["iron-ore"], x + CELL_SIZE - 2, y + 10);
        }
        // 输出显示
        if (b.io.outputBuffer["iron-plate"] > 0) {
            ctx.fillStyle = "#ff0";
            ctx.font = "10px Arial";
            ctx.fillText(b.io.outputBuffer["iron-plate"], x + 2, y + 10);
        }
    }
}

function drawItem(item) {
    const config = itemsConfig[item.type];
    const pixelX = item.x * CELL_SIZE + CELL_SIZE/2;
    const pixelY = item.y * CELL_SIZE + CELL_SIZE/2;
    const offsetX = (item.targetX - item.x) * CELL_SIZE * item.progress;
    const offsetY = (item.targetY - item.y) * CELL_SIZE * item.progress;

    ctx.beginPath();
    ctx.arc(pixelX + offsetX, pixelY + offsetY, config.radius, 0, Math.PI * 2);
    ctx.fillStyle = config.color;
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.stroke();
}

function drawPreview() {
    if (!gameState.hoverPos) return;
    const { c, r } = gameState.hoverPos;
    
    // 拖拽预览
    if (gameState.dragStart && gameState.selection.mode === 'build' && gameState.selection.buildingType === 'belt') {
        const path = getLinePath(gameState.dragStart, { c, r });
        ctx.fillStyle = buildingsConfig['belt'].color;
        ctx.globalAlpha = 0.5;
        for (const pos of path) {
            ctx.fillRect(pos.c * CELL_SIZE + 2, pos.r * CELL_SIZE + 2, CELL_SIZE - 4, CELL_SIZE - 4);
        }
        ctx.globalAlpha = 1.0;
    } 
    // 单个预览
    else if (GridSystem.isValid(c, r)) {
        const x = c * CELL_SIZE;
        const y = r * CELL_SIZE;
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, CELL_SIZE, CELL_SIZE);

        if (gameState.selection.mode === 'build' && gameState.selection.buildingType) {
            const config = buildingsConfig[gameState.selection.buildingType];
            ctx.save();
            ctx.translate(x + CELL_SIZE/2, y + CELL_SIZE/2);
            ctx.globalAlpha = 0.5;
            ctx.fillStyle = config.color;
            ctx.fillRect(-CELL_SIZE/2 + 2, -CELL_SIZE/2 + 2, CELL_SIZE - 4, CELL_SIZE - 4);
            ctx.rotate(gameState.selection.rotation * Math.PI / 2);
            ctx.fillStyle = "#fff";
            ctx.font = "20px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(config.symbol, 0, 0);
            ctx.restore();
        } else if (gameState.selection.mode === 'delete') {
            ctx.strokeStyle = "#f00";
            ctx.strokeRect(x, y, CELL_SIZE, CELL_SIZE);
        }
    }
}

// 交互逻辑
function handleMouseDown(e) {
    const { c, r } = getMouseGridPos(e);
    if (!GridSystem.isValid(c, r)) return;

    if (gameState.selection.mode === 'build' && gameState.selection.buildingType === 'belt') {
        gameState.dragStart = { c, r };
    } else {
        handleClick(c, r);
    }
}

function handleMouseUp(e) {
    if (gameState.dragStart) {
        const { c, r } = getMouseGridPos(e);
        const path = getLinePath(gameState.dragStart, { c, r });
        for (const pos of path) {
            placeBuilding(pos.c, pos.r, 'belt');
        }
        gameState.dragStart = null;
    }
}

function handleMouseMove(e) {
    gameState.hoverPos = getMouseGridPos(e);
}

function handleClick(c, r) {
    if (gameState.selection.mode === 'build') {
        placeBuilding(c, r, gameState.selection.buildingType);
    } else if (gameState.selection.mode === 'delete') {
        removeBuilding(c, r);
    } else {
        // Info
        const b = gameState.grid[r][c];
        if (b) {
            let info = `${b.config.name}`;
            if (b.type === 'assembler') {
                info += ` | 进度: ${Math.floor(b.craftingProgress/3*100)}%`;
                info += ` | 原料: ${b.io.inventory["iron-ore"]||0}`;
                info += ` | 产出: ${b.io.outputBuffer["iron-plate"]||0}`;
            } else if (b.type === 'storage') {
                let total = 0;
                for(let k in b.io.inventory) total += b.io.inventory[k];
                info += ` | 容量: ${total}/${b.capacity}`;
            }
            selectionInfo.textContent = info;
        } else {
            selectionInfo.textContent = "空地";
        }
    }
}

function placeBuilding(c, r, type) {
    if (gameState.grid[r][c]) return;
    const cost = buildingsConfig[type].cost;
    if (gameState.resources.iron >= cost.iron) {
        gameState.resources.iron -= cost.iron;
        
        let building;
        switch(type) {
            case 'miner': building = new Miner(c, r, gameState.selection.rotation); break;
            case 'belt': building = new Belt(c, r, gameState.selection.rotation); break;
            case 'inserter': building = new Inserter(c, r, gameState.selection.rotation); break;
            case 'assembler': building = new Assembler(c, r, gameState.selection.rotation); break;
            case 'storage': building = new Storage(c, r, gameState.selection.rotation); break;
            default: building = new Building(type, c, r, gameState.selection.rotation); break;
        }
        
        gameState.grid[r][c] = building;
        updateDisplay();
    }
}

function removeBuilding(c, r) {
    if (gameState.grid[r][c]) {
        const type = gameState.grid[r][c].type;
        gameState.resources.iron += Math.floor(buildingsConfig[type].cost.iron / 2);
        gameState.grid[r][c] = null;
        updateDisplay();
    }
}

// 辅助函数
function getMouseGridPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        c: Math.floor((e.clientX - rect.left) / CELL_SIZE),
        r: Math.floor((e.clientY - rect.top) / CELL_SIZE)
    };
}

function getLinePath(start, end) {
    const path = [];
    const dx = Math.abs(end.c - start.c);
    const dy = Math.abs(end.r - start.r);
    
    if (dx >= dy) {
        const step = end.c > start.c ? 1 : -1;
        for (let c = start.c; c !== end.c + step; c += step) path.push({ c, r: start.r });
    } else {
        const step = end.r > start.r ? 1 : -1;
        for (let r = start.r; r !== end.r + step; r += step) path.push({ c: start.c, r });
    }
    return path;
}

function setBuildMode(type) {
    gameState.selection.mode = 'build';
    gameState.selection.buildingType = type;
    updateSelectionInfo();
}

function updateSelectionInfo() {
    const s = gameState.selection;
    if (s.mode === 'build') {
        const rot = ["右", "下", "左", "上"][s.rotation];
        selectionInfo.textContent = `建造: ${buildingsConfig[s.buildingType].name} (方向: ${rot})`;
    } else if (s.mode === 'delete') {
        selectionInfo.textContent = "模式: 拆除";
    } else {
        selectionInfo.textContent = "选择: 无";
    }
}

function updateDisplay() {
    document.getElementById('iron-display').textContent = gameState.resources.iron;
    document.getElementById('energy-display').textContent = gameState.resources.energy;
}

function log(msg) {
    const logEl = document.getElementById('game-log');
    logEl.innerHTML = `<div>${msg}</div>` + logEl.innerHTML;
}

// 启动
init();
