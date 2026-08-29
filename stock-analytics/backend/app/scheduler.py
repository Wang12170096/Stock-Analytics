"""Daily scheduled data sync.

A lightweight asyncio background task that, once per trading day after market
close (default 15:35), incrementally fetches the latest prices for popular +
watchlist symbols and refreshes their technical indicators.
"""
import asyncio
import logging
import time
from datetime import datetime, timedelta

from sqlalchemy import select

from app.config import settings
from app.database import async_session
from app.fetcher import fetch_stock_data, POPULAR_STOCKS
from app.indicators.technical import compute_and_store_indicators
from app.models.social import WatchlistItem, SyncLog

logger = logging.getLogger(__name__)

_last_sync: dict = {"status": "never", "message": "尚未执行过自动同步"}


def _parse_time(spec: str) -> tuple:
    """Parse 'HH:MM' into (hour, minute)."""
    try:
        h, m = spec.strip().split(":")
        return int(h), int(m)
    except (ValueError, AttributeError):
        return 15, 35


async def _collect_symbols(db) -> list:
    symbols = {s["symbol"] for s in POPULAR_STOCKS}
    rows = (await db.execute(select(WatchlistItem.symbol))).scalars().all()
    symbols.update(rows)
    return sorted(symbols)


async def run_sync() -> dict:
    """One full sync pass. Returns a summary dict."""
    global _last_sync
    started = time.monotonic()
    ok, failed = [], []
    rows_added = 0
    status = "ok"

    async with async_session() as db:
        symbols = await _collect_symbols(db)
        logger.info("auto-sync starting: %d symbols", len(symbols))
        for sym in symbols:
            try:
                n = await fetch_stock_data(sym, db, force=True)
                await compute_and_store_indicators(sym, db)
                rows_added += n
                ok.append(sym)
            except Exception as exc:
                failed.append(sym)
                logger.warning("auto-sync failed for %s: %s", sym, exc)
            await asyncio.sleep(1.0)  # be gentle with upstream sources

        if failed:
            status = "partial"
        duration = round(time.monotonic() - started, 1)
        db.add(SyncLog(
            status=status, symbols=len(symbols), rows_added=rows_added,
            duration_s=duration,
            message=f"ok={len(ok)} failed={len(failed)} rows_added={rows_added}",
        ))
        await db.commit()
        logger.info("auto-sync done: ok=%d failed=%d +%d rows (%.1fs)",
                    len(ok), len(failed), rows_added, duration)

    _last_sync = {
        "status": status,
        "run_at": datetime.now().isoformat(timespec="seconds"),
        "symbols": len(symbols),
        "rows_added": rows_added,
        "duration_s": duration,
        "message": f"成功 {len(ok)} 只,失败 {len(failed)} 只,新增 {rows_added} 行",
    }
    return _last_sync


async def _loop() -> None:
    """Wait until the configured time then sync; repeat daily."""
    hour, minute = _parse_time(settings.AUTO_SYNC_TIME)
    while True:
        try:
            now = datetime.now()
            target = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
            if now >= target:
                target += timedelta(days=1)
            wait_sec = (target - now).total_seconds()
            logger.info("next auto-sync scheduled at %s (in %.0f min)", target, wait_sec / 60)
            await asyncio.sleep(wait_sec)
            await run_sync()
        except asyncio.CancelledError:
            logger.info("auto-sync task cancelled")
            raise
        except Exception as exc:
            logger.warning("auto-sync loop error: %s", exc)
            await asyncio.sleep(300)


def get_last_sync() -> dict:
    return _last_sync


async def start() -> asyncio.Task:
    """Start the scheduler task (no-op when disabled)."""
    if not settings.AUTO_SYNC_ENABLED:
        logger.info("auto-sync disabled (AUTO_SYNC_ENABLED=false)")
        return None
    task = asyncio.create_task(_loop(), name="daily-auto-sync")
    return task
