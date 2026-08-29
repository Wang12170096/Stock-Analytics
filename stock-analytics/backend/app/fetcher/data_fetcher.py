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
from app.database import async_session
from app.indicators.technical import compute_and_store_indicators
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


def _sina_prefix(symbol: str) -> str:
    """Map A-share symbol to its Sina exchange prefix."""
    # 6xx/9xx/5xx (主板/科创板/B股/基金) -> sh; others (000/001/002/003/300/301) -> sz
    return "sh" if symbol.startswith(("6", "9", "5")) else "sz"


def _fetch_sina(symbol: str, start_date: str, end_date: str, attempts: int = 3) -> Optional[pd.DataFrame]:
    """Fetch A-share data via Sina (akshare stock_zh_a_daily), with retries."""
    last_err = None
    for attempt in range(attempts):
        try:
            import akshare as ak
            df = ak.stock_zh_a_daily(
                symbol=_sina_prefix(symbol) + symbol,
                start_date=start_date.replace("-", ""),
                end_date=end_date.replace("-", ""),
                adjust="qfq",
            )
            if df is None or df.empty:
                return None
            df = df.rename(columns={"date": "trading_date"})
            df["trading_date"] = pd.to_datetime(df["trading_date"]).dt.date
            df["volume"] = pd.to_numeric(df["volume"], errors="coerce").fillna(0).astype(int)
            return df[["trading_date", "open", "high", "low", "close", "volume"]]
        except Exception as e:
            last_err = e
            logger.warning(f"sina fetch failed for {symbol} (attempt {attempt + 1}/{attempts}): {e}")
            if attempt < attempts - 1:
                time.sleep(3 * (attempt + 1))
    logger.warning(f"sina fetch failed for {symbol} after {attempts} attempts: {last_err}")
    return None


def _fetch_akshare(symbol: str, start_date: str, end_date: str, attempts: int = 3) -> Optional[pd.DataFrame]:
    """Fetch A-share data using akshare, with retries and backoff."""
    last_err = None
    for attempt in range(attempts):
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
            last_err = e
            logger.warning(f"akshare fetch failed for {symbol} (attempt {attempt + 1}/{attempts}): {e}")
            if attempt < attempts - 1:
                time.sleep(4 * (attempt + 1))  # 4s, 8s backoff
    logger.warning(f"akshare fetch failed for {symbol} after {attempts} attempts: {last_err}")
    return None


def _fetch_history(symbol: str, start: str, end: str, timeout: int) -> Optional[pd.DataFrame]:
    """Fetch A-share data. Sina first (reliable), EastMoney (akshare hist) as fallback."""
    df = _fetch_sina(symbol.upper(), start, end)
    if df is not None and not df.empty:
        return df
    return _fetch_akshare(symbol.upper(), start, end)


# ── Full-market code+name index (exchange lists; fast) ──────────
_code_name_map: Optional[dict] = None
_code_name_time: float = 0.0
_CODE_NAME_TTL: float = 86400.0  # 1 day
_BOARD_TIMEOUT: float = 15.0  # hard per-board wall-clock timeout (sources can hang)


def _board_fetch(fn, timeout: float = _BOARD_TIMEOUT):
    """Run a sync board-list fetch in a daemon thread with a hard timeout.
    A stuck upstream never blocks the request thread."""
    import threading

    box: dict = {}

    def worker():
        try:
            box["df"] = fn()
        except Exception as exc:
            box["err"] = exc

    t = threading.Thread(target=worker, daemon=True)
    t.start()
    t.join(timeout)
    if "df" in box:
        return box["df"]
    if "err" in box:
        raise box["err"]
    raise TimeoutError("board fetch timed out")


def _build_code_name_map() -> dict:
    """Build {code: {name, exchange}} for all A-shares from exchange board lists.
    Each board has a hard timeout; the result is cached for a day."""
    global _code_name_map, _code_name_time
    now = time.monotonic()
    if _code_name_map is not None and (now - _code_name_time) < _CODE_NAME_TTL:
        return _code_name_map

    result: dict = {}
    try:
        import akshare as ak
        # 上交所: 主板 + 科创板
        for board in ("主板A股", "科创板"):
            try:
                df = _board_fetch(lambda b=board: ak.stock_info_sh_name_code(symbol=b))
                for _, r in df.iterrows():
                    code = str(r["证券代码"])
                    if code not in result:
                        result[code] = {"name": str(r["证券简称"]), "exchange": "SSE"}
            except Exception as exc:
                logger.warning(f"SH board list '{board}' failed: {exc}")
        # 深交所: A股列表(含主板/创业板)
        try:
            df = _board_fetch(lambda: ak.stock_info_sz_name_code())
            for _, r in df.iterrows():
                code = str(r["A股代码"])
                if code not in result:
                    result[code] = {"name": str(r["A股简称"]), "exchange": "SZSE"}
        except Exception as exc:
            logger.warning(f"SZ board list failed: {exc}")
    except Exception as exc:
        logger.warning(f"code-name map build failed: {exc}")

    if result:
        _code_name_map = result
        _code_name_time = now
        logger.info("code-name index built: %d A-shares", len(result))
    return result


def prime_code_name_map() -> None:
    """Warm the code-name index in the background (called at app startup)."""
    try:
        _build_code_name_map()
    except Exception as exc:
        logger.warning("code-name index priming failed: %s", exc)


def _search_codes(query: str) -> list:
    """Instant search against the full-market code+name index."""
    mapping = _build_code_name_map()
    if not mapping:
        return []
    q = query.strip()
    results = []
    # exact code first
    if q in mapping:
        info = mapping[q]
        results.append({"symbol": q, "name": info["name"], "exchange": info["exchange"]})
        return results
    for code, info in mapping.items():
        if q in code or q in info["name"]:
            results.append({"symbol": code, "name": info["name"], "exchange": info["exchange"]})
            if len(results) >= 20:
                break
    return results


def _search_akshare(query: str) -> list:
    """Search A-shares by code or name.
    Primary: full-market code+name index (fast, exchange lists).
    Fallback: cached Sina spot snapshot."""
    results = _search_codes(query)
    if results:
        return results

    # Fallback: cached Sina spot (rarely needed)
    global _sina_spot_cache, _sina_spot_cache_time
    now = time.monotonic()
    if _sina_spot_cache is None or (now - _sina_spot_cache_time) > _SINA_SPOT_TTL:
        try:
            import akshare as ak
            _sina_spot_cache = ak.stock_zh_a_spot()
            _sina_spot_cache_time = now
        except Exception:
            _sina_spot_cache = None
    df = _sina_spot_cache
    if df is not None:
        code = df["代码"].astype(str).str.replace(r"^(sh|sz|bj)", "", regex=True)
        mask = code.str.contains(query, na=False) | df["名称"].str.contains(query, na=False)
        matches = df[mask].head(10)
        return [{"symbol": code.iloc[i], "name": str(df["名称"].iloc[i]), "exchange": "A股"}
                for i in matches.index]
    return []


# Module-level caches
_sina_spot_cache: Optional[pd.DataFrame] = None
_sina_spot_cache_time: float = 0.0
_SINA_SPOT_TTL: float = 900.0  # 15 minutes
_fetch_cooldown: dict = {}  # symbol -> last fetch attempt (monotonic)
_FETCH_COOLDOWN_SEC: float = 600.0  # don't re-attempt live fetch more than once per 10 min


async def fetch_stock_data(symbol: str, db: AsyncSession, force: bool = False) -> int:
    """Fetch latest stock data with incremental update.
    Returns number of new rows inserted. Also refreshes technical indicators.
    `force=True` bypasses the per-symbol cooldown (used by the daily scheduler)."""
    symbol = symbol.upper().strip()

    # Rate-limit repeated attempts against the upstream data source
    if not force:
        now = time.monotonic()
        last_attempt = _fetch_cooldown.get(symbol)
        if last_attempt and (now - last_attempt) < _FETCH_COOLDOWN_SEC:
            return 0
        _fetch_cooldown[symbol] = now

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
            timeout=settings.YFINANCE_TIMEOUT + 30,
        )
    except (asyncio.TimeoutError, Exception):
        return 0

    if df is None or df.empty:
        return 0

    new_rows = 0
    for _, row in df.iterrows():
        existing = await db.execute(
            select(StockDailyPrice).where(
                StockDailyPrice.symbol == symbol,
                StockDailyPrice.trading_date == row["trading_date"],
            )
        )
        if existing.scalar_one_or_none() is None:
            db.add(StockDailyPrice(
                symbol=symbol,
                trading_date=row["trading_date"],
                open=float(row["open"]), high=float(row["high"]),
                low=float(row["low"]), close=float(row["close"]),
                volume=int(row["volume"]) if pd.notna(row["volume"]) else 0,
            ))
            new_rows += 1
    await db.commit()

    if new_rows > 0:
        # Keep technical indicators in sync with the latest prices (req. 3.2)
        try:
            await compute_and_store_indicators(symbol, db)
        except Exception as exc:
            logger.warning(f"indicator computation failed for {symbol}: {exc}")

    return new_rows


async def search_symbols(query: str) -> list:
    """Search for A-share stocks by code or name.
    First checks popular stocks, then queries cached spot data (EastMoney -> Sina).
    If all sources are unavailable, falls back to searching the database."""
    query = query.strip()
    results = []
    seen = set()

    # 1. Check popular stocks
    for s in POPULAR_STOCKS:
        if query.upper() in s["symbol"] or query.upper() in s["name"].upper():
            results.append(s)
            seen.add(s["symbol"])

    # 2. Try cached spot market search (EastMoney -> Sina)
    loop = asyncio.get_event_loop()
    try:
        ak_results = await asyncio.wait_for(
            loop.run_in_executor(None, _search_akshare, query),
            timeout=60,
        )
    except (asyncio.TimeoutError, Exception):
        ak_results = []

    for r in ak_results:
        if r["symbol"] not in seen:
            results.append(r)
            seen.add(r["symbol"])

    # 3. Database fallback (symbol prefix match on cached prices)
    if len(results) < 20 and query.isdigit():
        from app.models.stock import StockDailyPrice
        from sqlalchemy import select, distinct

        async with async_session() as db:
            rows = (await db.execute(
                select(distinct(StockDailyPrice.symbol))
                .where(StockDailyPrice.symbol.like(f"{query}%"))
                .limit(20)
            )).scalars().all()
        for sym in rows:
            if sym not in seen:
                results.append({"symbol": sym, "name": sym, "exchange": "A股"})
                seen.add(sym)

    return results[:20]  # Return top 20 matches
