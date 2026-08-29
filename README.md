<p align="center">
  <img src="assets/hero.svg" alt="Stock Analytics Platform" width="100%">
</p>

<h1 align="center">📈 Stock Analytics Platform · A股多维分析平台</h1>

<p align="center">
  集<b>真实行情获取</b>、<b>多维研判</b>、<b>全市场行情</b>、<b>K线技术分析</b>于一体的个人全栈作品
  <br/>
  <code>FastAPI</code> · <code>React 18</code> · <code>TypeScript</code> · <code>Lightweight Charts</code> · <code>akshare</code> · <code>Docker</code>
</p>

---

## ✨ 核心功能

| 功能 | 说明 |
|------|------|
| 🧭 **多维研判** | 技术 / 市场 / 资金 / 估值 / 情绪 / 宏观 / 消息 **7 维度透明评分**(-100 ~ +100),每维展示真实数据输入、得分与推理,标注置信度 |
| 📊 **全市场行情** | 全市场 ~5500 只 A 股实时快照:涨幅榜 / 跌幅榜 / 成交额榜 / 活跃榜,支持搜索筛选与自动刷新 |
| ⭐ **自选股驱动首页** | 首页默认展示你的自选股,一键加/移自选,自选股带实时行情,点击直达图表 |
| 📈 **K线技术分析** | 蜡烛图 + MA5 / MA20 / RSI / MACD / BOLL,缩放、十字光标、多副图联动,中文信号解读 |
| 📅 **每日自动同步** | 每日收盘后自动增量更新行情与指标(可配置时间),记录同步日志 |
| 🎲 **趣味预测** | ARIMA 统计模型"脑洞预测"—— 明确标注为娱乐功能,不构成投资建议 |
| 📝 **工具箱 & 社区** | 复利计算、股池行情、快速笔记、交易日历、论坛、交易日志 |

## 🛠 技术栈

- **后端**: Python 3.12 · FastAPI · SQLAlchemy 2.0(异步) · SQLite · pandas / numpy · statsmodels(ARIMA)
- **前端**: React 18 · TypeScript · Vite · Lightweight Charts · 原生 CSS
- **数据源**: akshare —— 新浪财经(主)/ 东方财富(兜底)/ 百度股市通(估值)/ 国家统计局(宏观)
- **部署**: Docker / Docker Compose · nginx 反向代理

## 🚀 快速开始

```bash
# 1. 后端
cd stock-analytics/backend
python -m venv venv && venv/Scripts/activate   # Windows
pip install -r requirements.txt
cp .env.example .env

# 初始化真实行情数据(52 只热门股 × ~2年,约 2-3 分钟,可跳过——仓库已含数据库)
python seed_data.py --clean

# 启动后端
uvicorn app.main:app --reload --port 8000

# 2. 前端
cd ../frontend
npm install
npm run dev        # http://localhost:5173
```

或使用 Docker:

```bash
docker-compose up -d --build
# 前端 http://localhost:5173 · 后端 http://localhost:8000/docs
```

## ⚙️ 环境变量

| 变量 | 说明 | 默认 |
|------|------|------|
| `DATABASE_URL` | 数据库连接 | `sqlite+aiosqlite:///./stock_data.db` |
| `CORS_ORIGINS` | CORS 白名单 | `http://localhost:5173` |
| `AUTO_SYNC_ENABLED` | 每日自动更新开关 | `true` |
| `AUTO_SYNC_TIME` | 每日同步时间(收盘后) | `15:35` |
| `YFINANCE_TIMEOUT` | 数据源请求超时(秒) | `30` |

## 🔌 API 一览

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/stocks/{symbol}` | 完整数据(价格 + 指标) |
| GET | `/api/stocks/{symbol}/research` | **多维研判报告** |
| GET | `/api/stocks/{symbol}/analysis` | 技术分析摘要(布林带 + 信号) |
| GET | `/api/stocks/{symbol}/predict` | 趣味预测(娱乐) |
| GET | `/api/market/overview` | 全市场行情快照 |
| GET | `/api/stocks/search?q=` | 全市场代码/名称秒级搜索 |
| GET/POST/DELETE | `/api/watchlist` | 自选股 |
| GET/POST | `/api/forum/posts` | 论坛 |
| GET | `/api/system/status` | 数据新鲜度 + 同步状态 |

完整清单见 [`deploy.md`](stock-analytics/deploy.md)。

## 📚 目录结构

```
stock-analytics/
├── backend/                # FastAPI 后端
│   ├── app/
│   │   ├── fetcher/        # 数据获取(新浪主源/东财兜底,增量更新,限速防封)
│   │   ├── indicators/     # 技术指标(MA/RSI/MACD)
│   │   ├── research/       # 多维研判(7 维度评分,数据源缓存+失败负缓存)
│   │   ├── predictor/      # ARIMA 趣味预测
│   │   ├── routers/        # stocks / social / market API
│   │   └── scheduler.py    # 每日自动同步
│   ├── seed_data.py        # 真实数据初始化脚本(可断点续跑)
│   └── requirements.txt
├── frontend/               # React + Vite 前端
│   └── src/
│       ├── components/     # 图表/研判/市场/论坛/个人中心/工具箱
│       ├── api/            # 前后端 API 封装
│       └── hooks/          # 数据加载 Hook(研判异步不阻塞图表)
├── docker-compose.yml
└── deploy.md               # 部署说明
```

## 📌 数据说明与免责声明

- 行情数据为**真实市场数据**(新浪/东方财富),包含 2024-08 ~ 2026-08 两个完整年度;
- **多维研判**是基于公开数据的透明规则汇总:每个维度给出真实数据输入与评分依据,**不预测未来涨跌**;
- **趣味预测**为统计模型演示,仅供娱乐;
- 本项目所有内容均不构成投资建议。**市场有风险,决策需谨慎。**

---

<p align="center"><sub>Built with ❤️ as a full-stack practice project · 数据来源: 新浪财经 / 东方财富 / 百度股市通 / 国家统计局</sub></p>
