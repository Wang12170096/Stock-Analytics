"""A-share stock data fetcher using akshare (东方财富).
Supports incremental updates and cached search.
"""
import asyncio
import logging
import re
import time
from datetime import date, timedelta
from typing import Optional

import pandas as pd
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.stock import StockDailyPrice
from app.config import settings

logger = logging.getLogger(__name__)

POPULAR_STOCKS = [
    # 沪市主板
    {"symbol": "600519", "name": "贵州茅台", "exchange": "SSE"},
    {"symbol": "600036", "name": "招商银行", "exchange": "SSE"},
    {"symbol": "601318", "name": "中国平安", "exchange": "SSE"},
    {"symbol": "600276", "name": "恒瑞医药", "exchange": "SSE"},
    {"symbol": "600887", "name": "伊利股份", "exchange": "SSE"},
    {"symbol": "600030", "name": "中信证券", "exchange": "SSE"},
    {"symbol": "601398", "name": "工商银行", "exchange": "SSE"},
    {"symbol": "601166", "name": "兴业银行", "exchange": "SSE"},
    {"symbol": "601012", "name": "隆基绿能", "exchange": "SSE"},
    {"symbol": "600900", "name": "长江电力", "exchange": "SSE"},
    {"symbol": "600809", "name": "山西汾酒", "exchange": "SSE"},
    {"symbol": "600031", "name": "三一重工", "exchange": "SSE"},
    {"symbol": "600585", "name": "海螺水泥", "exchange": "SSE"},
    {"symbol": "600690", "name": "海尔智家", "exchange": "SSE"},
    {"symbol": "601899", "name": "紫金矿业", "exchange": "SSE"},
    {"symbol": "600050", "name": "中国联通", "exchange": "SSE"},
    {"symbol": "601857", "name": "中国石油", "exchange": "SSE"},
    {"symbol": "600104", "name": "上汽集团", "exchange": "SSE"},
    {"symbol": "600048", "name": "保利发展", "exchange": "SSE"},
    {"symbol": "601088", "name": "中国神华", "exchange": "SSE"},
    {"symbol": "600309", "name": "万华化学", "exchange": "SSE"},
    {"symbol": "600570", "name": "恒生电子", "exchange": "SSE"},
    {"symbol": "600436", "name": "片仔癀",   "exchange": "SSE"},
    {"symbol": "601888", "name": "中国中免", "exchange": "SSE"},
    {"symbol": "600406", "name": "国电南瑞", "exchange": "SSE"},
    # 深市主板
    {"symbol": "000858", "name": "五粮液",   "exchange": "SZSE"},
    {"symbol": "000333", "name": "美的集团", "exchange": "SZSE"},
    {"symbol": "000651", "name": "格力电器", "exchange": "SZSE"},
    {"symbol": "000001", "name": "平安银行", "exchange": "SZSE"},
    {"symbol": "002415", "name": "海康威视", "exchange": "SZSE"},
    {"symbol": "000568", "name": "泸州老窖", "exchange": "SZSE"},
    {"symbol": "002594", "name": "比亚迪",   "exchange": "SZSE"},
    {"symbol": "000002", "name": "万科A",    "exchange": "SZSE"},
    {"symbol": "002475", "name": "立讯精密", "exchange": "SZSE"},
    {"symbol": "000725", "name": "京东方A",  "exchange": "SZSE"},
    {"symbol": "002142", "name": "宁波银行", "exchange": "SZSE"},
    {"symbol": "000063", "name": "中兴通讯", "exchange": "SZSE"},
    {"symbol": "002352", "name": "顺丰控股", "exchange": "SZSE"},
    {"symbol": "000538", "name": "云南白药", "exchange": "SZSE"},
    {"symbol": "002714", "name": "牧原股份", "exchange": "SZSE"},
    {"symbol": "002230", "name": "科大讯飞", "exchange": "SZSE"},
    # 创业板
    {"symbol": "300750", "name": "宁德时代", "exchange": "SZSE"},
    {"symbol": "300059", "name": "东方财富", "exchange": "SZSE"},
    {"symbol": "300015", "name": "爱尔眼科", "exchange": "SZSE"},
    {"symbol": "300124", "name": "汇川技术", "exchange": "SZSE"},
    {"symbol": "300274", "name": "阳光电源", "exchange": "SZSE"},
    {"symbol": "300014", "name": "亿纬锂能", "exchange": "SZSE"},
    {"symbol": "300760", "name": "迈瑞医疗", "exchange": "SZSE"},
    {"symbol": "300498", "name": "温氏股份", "exchange": "SZSE"},
    # 科创板
    {"symbol": "688981", "name": "中芯国际", "exchange": "SSE"},
    {"symbol": "688036", "name": "传音控股", "exchange": "SSE"},
    {"symbol": "688111", "name": "金山办公", "exchange": "SSE"},
]

_CHINA_CODE_RE = re.compile(r"^\d{6}$")


def _fetch_akshare(symbol: str, start_date: str, end_date: str) -> Optional[pd.DataFrame]:
    """Fetch A-share data using akshare."""
    try:
        import akshare as ak
        df = ak.stock_zh_a_hist(
            symbol=symbol, period="daily",
            start_date=start_date.replace("-", ""),
            end_date=end_date.replace("-", ""),
            adjust="qfq",
        )
        if df is None or df.empty:
            return None
        df = df.rename(columns={
            "日期": "trading_date", "开盘": "open", "最高": "high",
            "最低": "low", "收盘": "close", "成交量": "volume",
        })
        df["trading_date"] = pd.to_datetime(df["trading_date"]).dt.date
        df["volume"] = pd.to_numeric(df["volume"], errors="coerce").fillna(0).astype(int)
        return df[["trading_date", "open", "high", "low", "close", "volume"]]
    except Exception as e:
        logger.warning(f"akshare fetch failed for {symbol}: {e}")
        return None


def _fetch_history(symbol: str, start: str, end: str, timeout: int) -> Optional[pd.DataFrame]:
    """Fetch A-share data. Only akshare is used."""
    return _fetch_akshare(symbol.upper(), start, end)


def _search_akshare(query: str) -> list:
    """Search A-shares by code or name using cached spot data."""
    global _spot_cache, _spot_cache_time
    now = time.monotonic()

    # Refresh cache every 5 minutes
    if _spot_cache is None or (now - _spot_cache_time) > _CACHE_TTL:
        try:
            import akshare as ak
            _spot_cache = ak.stock_zh_a_spot_em()
            _spot_cache_time = now
        except Exception:
            if _spot_cache is None:
                return []

    df = _spot_cache
    if df is None:
        return []

    mask = df["代码"].str.contains(query, na=False) | df["名称"].str.contains(query, na=False)
    matches = df[mask].head(10)
    return [{"symbol": str(r["代码"]), "name": str(r["名称"]), "exchange": "A股"}
            for _, r in matches.iterrows()]


# Module-level cache for spot market data
_spot_cache: Optional[pd.DataFrame] = None
_spot_cache_time: float = 0.0
_CACHE_TTL: float = 300.0  # 5 minutes


async def fetch_stock_data(symbol: str, db: AsyncSession) -> int:
    """Fetch latest stock data with incremental update."""
    result = await db.execute(
        select(StockDailyPrice.trading_date)
        .where(StockDailyPrice.symbol == symbol)
        .order_by(StockDailyPrice.trading_date.desc()).limit(1)
    )
    latest = result.scalar_one_or_none()
    if latest:
        start_date = (latest + timedelta(days=1)).isoformat()
    else:
        start_date = (date.today() - timedelta(days=730)).isoformat()
    end_date = (date.today() + timedelta(days=1)).isoformat()
    if date.fromisoformat(start_date.split("T")[0]) >= date.today():
        return 0

    loop = asyncio.get_event_loop()
    try:
        df = await asyncio.wait_for(
            loop.run_in_executor(None, _fetch_history, symbol, start_date, end_date, settings.YFINANCE_TIMEOUT),
            timeout=settings.YFINANCE_TIMEOUT + 5,
        )
    except (asyncio.TimeoutError, Exception):
        return 0

    if df is None or df.empty:
        return 0

    new_rows = 0
    for _, row in df.iterrows():
        existing = await db.execute(
            select(StockDailyPrice).where(
                StockDailyPrice.symbol == symbol.upper(),
                StockDailyPrice.trading_date == row["trading_date"],
            )
        )
        if existing.scalar_one_or_none() is None:
            db.add(StockDailyPrice(
                symbol=symbol.upper(),
                trading_date=row["trading_date"],
                open=float(row["open"]), high=float(row["high"]),
                low=float(row["low"]), close=float(row["close"]),
                volume=int(row["volume"]) if pd.notna(row["volume"]) else 0,
            ))
            new_rows += 1
    await db.commit()
    return new_rows


async def search_symbols(query: str) -> list:
    """Search for A-share stocks by code or name.
    First checks popular stocks, then queries akshare spot data.
    If akshare is unavailable, falls back to searching the database."""
    query = query.strip()
    results = []

    # 1. Check popular stocks
    for s in POPULAR_STOCKS:
        if query.upper() in s["symbol"] or query.upper() in s["name"].upper():
            results.append(s)

    # 2. Try akshare spot market search (with cache)
    loop = asyncio.get_event_loop()
    try:
        ak_results = await asyncio.wait_for(
            loop.run_in_executor(None, _search_akshare, query),
            timeout=10,
        )
    except (asyncio.TimeoutError, Exception):
        ak_results = []

    seen = {r["symbol"] for r in results}
    for r in ak_results:
        if r["symbol"] not in seen:
            results.append(r)
            seen.add(r["symbol"])

    return results[:20]  # Return top 20 matches
