import asyncio
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db
from app.routers import stocks
from app.routers import social
from app.routers import market
from app import scheduler
from app.fetcher import prime_code_name_map

# Configure logging
logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

_scheduler_task = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events."""
    global _scheduler_task
    logger.info("Initializing database...")
    await init_db()
    _scheduler_task = await scheduler.start()
    # Warm the full-market code+name search index in the background
    asyncio.create_task(asyncio.to_thread(prime_code_name_map))
    logger.info("Database ready. Application starting.")
    yield
    if _scheduler_task is not None:
        _scheduler_task.cancel()
    logger.info("Application shutting down.")


app = FastAPI(
    title="Stock Analysis & Prediction Platform",
    description="A web application for stock data analysis, technical indicators, and price prediction.",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS middleware
origins = [o.strip() for o in settings.CORS_ORIGINS.split(",")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(stocks.router)
app.include_router(social.router)
app.include_router(market.router)


@app.post("/api/system/sync")
async def trigger_sync():
    """Manually trigger a data sync pass (runs in background)."""
    import asyncio as _asyncio
    _asyncio.create_task(scheduler.run_sync())
    return {"status": "started", "message": "同步任务已启动,可稍后查看 /api/system/status"}


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "version": "1.0.0"}


@app.get("/api/system/status")
async def system_status():
    """Data freshness + last auto-sync info."""
    from sqlalchemy import select, func
    from app.database import async_session
    from app.models.stock import StockDailyPrice

    async with async_session() as db:
        latest = (await db.execute(
            select(func.max(StockDailyPrice.trading_date))
        )).scalar_one_or_none()
        symbols = (await db.execute(
            select(func.count(func.distinct(StockDailyPrice.symbol)))
        )).scalar_one_or_none()
        rows = (await db.execute(
            select(func.count()).select_from(StockDailyPrice)
        )).scalar_one_or_none()

    return {
        "data": {
            "latest_trading_date": str(latest) if latest else None,
            "symbols": symbols or 0,
            "price_rows": rows or 0,
        },
        "auto_sync": {
            "enabled": settings.AUTO_SYNC_ENABLED,
            "time": settings.AUTO_SYNC_TIME,
            "last": scheduler.get_last_sync(),
        },
    }
