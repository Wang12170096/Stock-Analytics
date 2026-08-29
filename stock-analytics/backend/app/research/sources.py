"""Real-data sources for the stock research module.

Every fetcher runs akshare in a thread executor with a bounded timeout.
Successful results are cached with a TTL; FAILURES are also cached briefly
(negative caching) so a flaky upstream is not retried on every call and does
not stall repeated reports.
"""
import asyncio
import logging
import threading
import time
from typing import Optional

import pandas as pd

logger = logging.getLogger(__name__)

_lock = threading.Lock()
_cache: dict = {}  # key -> (expires_at, value)
_MISS = object()   # sentinel: no cache entry (distinct from a cached None)

CACHE_TTL = {
    "index": 600,        # 10 min
    "activity": 300,     # 5 min
    "macro_cpi": 86400,  # 1 day
    "macro_pmi": 86400,
    "valuation": 3600,   # 1 hour
    "news": 900,         # 15 min
    "margin": 1800,      # 30 min
    "spot": 900,         # 15 min (full market snapshot)
    "financials": 3600,  # 1 hour
    "outstanding": 86400,
}
NEG_TTL = 90  # seconds a failed fetch is remembered (avoid retry storms)


def _cached(key: str):
    """Return cached value, or _MISS when there is no (valid) entry.
    A cached None (negative result) is a valid hit."""
    with _lock:
        hit = _cache.get(key)
        if hit and hit[0] > time.monotonic():
            return hit[1]
    return _MISS


def _store(key: str, value, ttl: float) -> None:
    with _lock:
        _cache[key] = (time.monotonic() + ttl, value)


async def _run(fn, timeout: float = 10.0):
    """Run a sync akshare call in the executor with a hard timeout."""
    loop = asyncio.get_event_loop()
    try:
        return await asyncio.wait_for(loop.run_in_executor(None, fn), timeout=timeout)
    except asyncio.TimeoutError:
        logger.warning("research source timed out (>%.0fs)", timeout)
        return None
    except Exception as exc:
        logger.warning("research source error: %s", exc)
        return None


async def _fetch_cached(key: str, ttl: float, fn, timeout: float = 10.0, neg_ttl: float = NEG_TTL):
    """Cached fetch with positive + negative caching."""
    hit = _cached(key)
    if hit is not _MISS:
        return hit
    df = await _run(fn, timeout=timeout)
    if df is None or (hasattr(df, "empty") and df.empty):
        _store(key, None, neg_ttl)
        return None
    _store(key, df, ttl)
    return df


# ── 1. 大盘指数 (Sina) ────────────────────────────────────────────

async def get_index_daily(symbol: str = "sh000001") -> Optional[pd.DataFrame]:
    import akshare as ak
    df = await _fetch_cached(
        f"index:{symbol}", CACHE_TTL["index"],
        lambda: ak.stock_zh_index_daily(symbol=symbol), timeout=10.0)
    if df is None:
        return None
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"]).dt.date
    return df


# ── 2. 市场活跃度 / 涨跌家数 (乐咕乐股) ──────────────────────────

async def get_market_activity() -> Optional[dict]:
    import akshare as ak
    df = await _fetch_cached(
        "activity", CACHE_TTL["activity"],
        lambda: ak.stock_market_activity_legu(), timeout=10.0)
    if df is None:
        return None
    return {str(row["item"]): row["value"] for _, row in df.iterrows()}


# ── 3. 宏观 CPI / PMI ─────────────────────────────────────────────

async def get_cpi() -> Optional[pd.DataFrame]:
    import akshare as ak
    return await _fetch_cached("macro_cpi", CACHE_TTL["macro_cpi"], lambda: ak.macro_china_cpi(), timeout=15.0)


async def get_pmi() -> Optional[pd.DataFrame]:
    import akshare as ak
    return await _fetch_cached("macro_pmi", CACHE_TTL["macro_pmi"], lambda: ak.macro_china_pmi_yearly(), timeout=15.0)


# ── 4. 个股估值历史 PE/PB (百度股市通) ────────────────────────────

_PE_IND = "市盈率(TTM)"
_PB_IND = "市净率"


async def get_valuation_history(symbol: str, indicator: str, period: str = "近三年") -> Optional[pd.DataFrame]:
    import akshare as ak
    return await _fetch_cached(
        f"valuation:{symbol}:{indicator}:{period}", CACHE_TTL["valuation"],
        lambda: ak.stock_zh_valuation_baidu(symbol=symbol, indicator=indicator, period=period),
        timeout=12.0)


# ── 5. 个股新闻 (东方财富) ────────────────────────────────────────

async def get_stock_news(symbol: str, limit: int = 10) -> Optional[pd.DataFrame]:
    import akshare as ak
    return await _fetch_cached(
        f"news:{symbol}", CACHE_TTL["news"],
        lambda: ak.stock_news_em(symbol=symbol), timeout=10.0)


# ── 6. 融资融券余额 (上交所) ──────────────────────────────────────

async def get_margin_sse() -> Optional[pd.DataFrame]:
    """SSE margin balance history (used as the leverage-capital proxy)."""
    import akshare as ak
    return await _fetch_cached(
        "margin_sse", CACHE_TTL["margin"],
        lambda: ak.stock_margin_sse(start_date="20260101", end_date="20261231"),
        timeout=12.0)


# ── 7. 全市场行情快照 (新浪) ───────────────────────────────────────

async def get_market_spot() -> Optional[pd.DataFrame]:
    """Full-market snapshot (~5500 A-shares) from Sina. Slow first fetch."""
    import akshare as ak
    df = await _fetch_cached(
        "spot", CACHE_TTL["spot"],
        lambda: ak.stock_zh_a_spot(), timeout=75.0, neg_ttl=180.0)
    if df is None:
        return None
    df = df.copy()
    df["代码"] = df["代码"].astype(str).str.replace(r"^(sh|sz|bj)", "", regex=True)
    return df


# ── 8. 财务指标 (新浪) ─────────────────────────────────────────────

async def get_financial_indicators(symbol: str) -> Optional[pd.DataFrame]:
    """Key financial indicators from Sina (best effort)."""
    import akshare as ak
    return await _fetch_cached(
        f"financials:{symbol}", CACHE_TTL["financials"],
        lambda: ak.stock_financial_analysis_indicator(symbol=symbol, start_year="2023"),
        timeout=15.0)


# ── 9. 流通股本 (新浪日线, 用于计算流通市值) ───────────────────────

async def get_outstanding_share(symbol: str) -> Optional[float]:
    """Circulating shares (股) from Sina daily data; cached for a day."""
    import akshare as ak
    prefix = "sh" if symbol.startswith(("6", "9", "5")) else "sz"
    df = await _fetch_cached(
        f"os:{symbol}", CACHE_TTL["outstanding"],
        lambda: ak.stock_zh_a_daily(symbol=prefix + symbol, start_date="20260824", end_date="20260830", adjust="qfq"),
        timeout=12.0)
    if df is None or "outstanding_share" not in df.columns:
        return None
    vals = pd.to_numeric(df["outstanding_share"], errors="coerce").dropna()
    if not len(vals):
        return None
    return float(vals.iloc[-1])


def clear_research_cache() -> None:
    """Drop all cached research data (used after a daily sync)."""
    with _lock:
        _cache.clear()
