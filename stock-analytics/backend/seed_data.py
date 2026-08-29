"""Seed the database with REAL A-share daily data from akshare (东方财富).

Unlike the old version (which generated fake random-walk prices), this script
fetches genuine market data and stores prices + technical indicators.

Usage:
    python seed_data.py                  # fetch all popular stocks (resumable)
    python seed_data.py --symbols 600519,000858
    python seed_data.py --clean          # wipe tables first (full rebuild)
    python seed_data.py --days 730       # history window in calendar days
    python seed_data.py --delay 2.0      # seconds between symbols (rate limiting)
"""
import argparse
import asyncio
import logging
import os
import sys
import time

sys.path.insert(0, os.path.dirname(__file__))

from app.database import Base, engine, async_session, init_db
from app.fetcher import fetch_stock_data, POPULAR_STOCKS
from app.indicators.technical import compute_and_store_indicators
# Import ALL models so Base.metadata covers every table (--clean wipes everything)
from app.models.stock import StockDailyPrice, TechnicalIndicator, Prediction  # noqa: F401
from app.models.social import ForumPost, ForumComment, WatchlistItem, TradeRecord, UserProfile, StockNote  # noqa: F401

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger("seed")


async def clean_tables() -> None:
    """Drop and recreate all tables (full rebuild)."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    logger.info("Tables dropped and recreated.")


async def seed_symbols(symbols: list, delay: float) -> tuple:
    ok, failed = [], []
    for i, sym in enumerate(symbols, 1):
        started = time.monotonic()
        try:
            async with async_session() as db:
                new_rows = await fetch_stock_data(sym, db)
                ind = await compute_and_store_indicators(sym, db)
            elapsed = time.monotonic() - started
            ok.append(sym)
            logger.info("[%d/%d] %s: +%d price rows, %d indicators (%.1fs)",
                        i, len(symbols), sym, new_rows, ind, elapsed)
        except Exception as exc:
            failed.append(sym)
            logger.warning("[%d/%d] %s FAILED: %s", i, len(symbols), sym, exc)
        if i < len(symbols):
            await asyncio.sleep(delay)
    return ok, failed


async def main() -> None:
    parser = argparse.ArgumentParser(description="Seed DB with real A-share data")
    parser.add_argument("--symbols", default=None, help="comma-separated symbols")
    parser.add_argument("--clean", action="store_true", help="wipe tables first")
    parser.add_argument("--delay", type=float, default=2.0, help="seconds between symbols")
    args = parser.parse_args()

    await init_db()
    if args.clean:
        await clean_tables()

    symbols = [s.strip().upper() for s in args.symbols.split(",")] if args.symbols \
        else [s["symbol"] for s in POPULAR_STOCKS]

    logger.info("Seeding %d symbols with real akshare data (delay=%.1fs)...", len(symbols), args.delay)
    ok, failed = await seed_symbols(symbols, args.delay)
    logger.info("DONE: %d ok, %d failed. Failed: %s", len(ok), len(failed), failed or "-")


if __name__ == "__main__":
    asyncio.run(main())
