# Stock Analytics Platform - 部署说明

A股数据分析平台:全市场行情、多维研判、K线技术分析、社区论坛、自选股与交易日志、每日自动更新。

## 功能总览
| 板块 | 说明 |
|------|------|
| 图表分析 | K线 + MA/RSI/MACD/BOLL + 技术信号解读;**首页默认展示"我的自选",可一键加/移自选** |
| **多维研判** | 技术/市场/资金/估值/情绪/宏观/消息 7 维度透明评分,输出综合研判 |
| 市场行情 | 全市场 ~5500 只 A 股快照:涨幅榜/跌幅榜/成交额榜/活跃榜 |
| 个股搜索 | 全市场代码/名称秒级检索(交易所板块表索引),结果可一键加自选 |
| 工具箱 | 交易日历、股池行情、快速笔记、复利计算、**趣味预测**(ARIMA,纯娱乐) |
| 论坛 / 个人中心 | 社区发帖评论、自选股(含实时行情)、交易日志、个股笔记 |

## 环境要求
- Python 3.12+
- Node.js 20+
- Docker & Docker Compose (容器化部署)

## 快速启动（开发环境）

### 1. 后端
```bash
cd backend

# 创建虚拟环境（可选）
python -m venv venv
venv/Scripts/activate  # Windows
# source venv/bin/activate  # Linux/Mac

# 安装依赖
pip install -r requirements.txt

# 复制环境变量配置
cp .env.example .env

# 初始化真实数据（从新浪/东财/百度拉取 A 股历史数据，约 2-3 分钟）
python seed_data.py --clean

# 启动服务
uvicorn app.main:app --reload --port 8000
```

后端服务运行于 `http://localhost:8000`（API 文档: `http://localhost:8000/docs`）

### 2. 前端
```bash
cd frontend
npm install
npm run dev
```

前端运行于 `http://localhost:5173`（开发模式下 `/api` 由 Vite 代理到 8000）

## 环境变量
| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| DATABASE_URL | 数据库连接 URL | sqlite+aiosqlite:///./stock_data.db |
| YFINANCE_TIMEOUT | 数据源请求超时(秒) | 30 |
| PREDICTION_DAYS | 趣味预测默认天数 | 5 |
| CORS_ORIGINS | 允许的 CORS 来源 | http://localhost:5173 |
| LOG_LEVEL | 日志级别 | INFO |
| AUTO_SYNC_ENABLED | 是否启用每日自动更新 | true |
| AUTO_SYNC_TIME | 每日自动更新时间(HH:MM,建议收盘后) | 15:35 |

## 数据说明
- **行情**:新浪财经(`stock_zh_a_daily`,主源)→ 东方财富兜底;增量更新 + 10 分钟冷却防限流。
- **全市场快照**:新浪实时行情 ~5500 只(15 分钟缓存)。
- **估值**:百度股市通 PE(TTM)/PB 近三年历史 → 计算当前分位。
- **宏观**:国家统计局 CPI / 制造业 PMI;情绪:全市场涨跌家数 + 个股量价。
- **消息**:东方财富个股新闻标题关键词情绪打分。
- **资金**:上交所融资余额趋势(北向明细 2024-08 起停发)。
- **自动更新**:每天 15:35 增量拉取热门股+自选股行情并重算指标,记录于 `sync_logs` 表;可用 `POST /api/system/sync` 手动触发。

## 多维研判说明（重要）
研判为**透明规则启发式**:每个维度基于真实数据给出 -2~+2 分(权重:技术30%/市场15%/资金12%/估值13%/情绪10%/宏观10%/消息10%),加权合成 -100~+100 综合分。前端完整展示每个维度的数据输入、得分与推理,并标注数据置信度。**该模型只是对当前数据的结构化汇总,不预测未来涨跌,不构成投资建议。**

## 生产部署（Docker）
```bash
# 构建并启动所有服务
docker-compose up -d --build

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

- 前端: `http://localhost:5173`（nginx 静态托管 + `/api` 反向代理）
- 后端: `http://localhost:8000`
- SQLite 数据通过 Docker volume `stock_data` 持久化
- 生产环境建议将 SQLite 替换为 PostgreSQL,并在公网入口配置 HTTPS

## API 接口
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/health | 健康检查 |
| GET | /api/system/status | 数据新鲜度 + 自动同步状态 |
| POST | /api/system/sync | 手动触发一次数据同步 |
| GET | /api/stocks/popular | 热门股票列表 |
| GET | /api/stocks/search?q={query} | 搜索股票(代码/名称) |
| GET | /api/stocks/batch?symbols=a,b | 批量最新行情(含涨跌停提醒) |
| GET | /api/stocks/{symbol} | 完整数据(价格+指标) |
| GET | /api/stocks/{symbol}/history | 历史价格 |
| GET | /api/stocks/{symbol}/indicators | 技术指标 |
| GET | /api/stocks/{symbol}/analysis | 技术分析摘要(布林带+信号) |
| GET | /api/stocks/{symbol}/research | **多维研判报告** |
| GET | /api/stocks/{symbol}/predict?days=5 | 趣味预测(ARIMA,娱乐) |
| GET | /api/market/overview | 全市场行情快照(涨跌幅/成交额榜) |
| GET/POST | /api/forum/posts | 论坛帖子 |
| GET/POST/DELETE | /api/watchlist | 自选股 |
| GET/POST | /api/trades | 交易记录 |
| GET/PUT | /api/profile | 个人资料 |
| GET/POST/DELETE | /api/notes | 个股笔记 |

## 注意事项
- 首次启动会创建 SQLite 数据库文件 `stock_data.db`
- 数据来源于新浪财经/东方财富/百度股市通/国家统计局,需确保网络可访问
- 研判与预测均仅供参考,不构成投资建议
- 敏感配置请通过环境变量注入,不要提交 .env 到版本控制
