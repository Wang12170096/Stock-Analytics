# Stock Analytics Platform - 部署说明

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

# 启动服务
uvicorn app.main:app --reload --port 8000
```

后端服务将运行在 `http://localhost:8000`

### 2. 前端
```bash
cd frontend
npm install
npm run dev
```

前端将运行在 `http://localhost:5173`

## 环境变量
| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| DATABASE_URL | 数据库连接 URL | sqlite+aiosqlite:///./stock_data.db |
| YFINANCE_TIMEOUT | Yahoo Finance 请求超时(秒) | 30 |
| PREDICTION_DAYS | 预测天数 | 5 |
| CORS_ORIGINS | 允许的 CORS 来源 | http://localhost:5173 |
| LOG_LEVEL | 日志级别 | INFO |

## 生产部署（Docker）
```bash
# 构建并启动所有服务
docker-compose up -d --build

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

## API 接口
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/health | 健康检查 |
| GET | /api/stocks/search?q={query} | 搜索股票 |
| GET | /api/stocks/{symbol} | 获取股票完整数据(含指标) |
| GET | /api/stocks/{symbol}/history | 获取历史价格 |
| GET | /api/stocks/{symbol}/indicators | 获取技术指标 |
| GET | /api/stocks/{symbol}/predict?days=5 | 获取价格预测 |

## 注意事项
- 首次启动会创建 SQLite 数据库文件 `stock_data.db`
- 数据通过 yfinance 获取，需确保网络可访问 Yahoo Finance
- 预测结果仅供参考，不构成投资建议
- 生产环境建议将 SQLite 替换为 PostgreSQL
- 敏感配置请通过环境变量注入，不要提交 .env 到版本控制
