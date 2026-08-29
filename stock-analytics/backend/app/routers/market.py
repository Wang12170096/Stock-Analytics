"""Market-wide endpoints: full-market snapshot, gainers/losers, activity."""
import logging
from typing import Optional

import pandas as pd
from fastapi import APIRouter, Query

from app.research import sources

router = APIRouter(prefix="/api/market", tags=["market"])
logger = logging.getLogger(__name__)

_SINA_COLS = {
    "code": "代码", "name": "名称", "price": "最新价", "change": "涨跌额",
    "change_pct": "涨跌幅", "volume": "成交量", "amount": "成交额",
}


def _clean_spot(df: pd.DataFrame) -> Optional[pd.DataFrame]:
    if df is None or df.empty:
        return None
    cols = list(df.columns)
    rename = {v: k for k, v in _SINA_COLS.items() if v in cols}
    df = df.rename(columns=rename).copy()
    for col in ("price", "change", "change_pct", "volume", "amount"):
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
    if "code" not in df.columns:
        return None
    return df


def _rows(df: pd.DataFrame, n: int = 20) -> list:
    out = []
    for _, r in df.head(n).iterrows():
        out.append({
            "symbol": str(r.get("code", "")),
            "name": str(r.get("name", "")),
            "price": round(float(r["price"]), 2) if pd.notna(r.get("price")) else None,
            "change_pct": round(float(r["change_pct"]), 2) if pd.notna(r.get("change_pct")) else None,
            "volume": int(r["volume"]) if pd.notna(r.get("volume")) else None,
            "amount": round(float(r["amount"]) / 1e8, 2) if pd.notna(r.get("amount")) else None,
        })
    return out


@router.get("/overview")
async def market_overview(limit: int = Query(20, ge=5, le=50)):
    """Full-market snapshot: summary + gainers / losers / most active.
    Falls back to the local database (seeded symbols) when the live snapshot is unavailable."""
    spot = _clean_spot(await sources.get_market_spot())
    if spot is None:
        from fastapi import HTTPException
        db_overview = await _db_overview(limit)
        if db_overview is None:
            raise HTTPException(503, detail="行情快照获取失败,请稍后重试")
        return db_overview

    n = len(spot)
    up = int((spot["change_pct"] > 0).sum()) if "change_pct" in spot else 0
    down = int((spot["change_pct"] < 0).sum()) if "change_pct" in spot else 0
    flat = n - up - down
    limit_up = int((spot["change_pct"] >= 9.9).sum()) if "change_pct" in spot else 0
    limit_down = int((spot["change_pct"] <= -9.9).sum()) if "change_pct" in spot else 0

    gainers = _rows(spot.sort_values("change_pct", ascending=False), limit)
    losers = _rows(spot.sort_values("change_pct", ascending=True), limit)
    active = _rows(spot.sort_values("volume", ascending=False), limit)
    amounts = _rows(spot.sort_values("amount", ascending=False), limit)

    ts = ""
    if "时间" in spot.columns:
        ts = str(spot["时间"].iloc[-1]) if len(spot) else ""

    return {
        "source": "spot",
        "total": n,
        "as_of": ts,
        "summary": {
            "up": up, "down": down, "flat": flat,
            "limit_up": limit_up, "limit_down": limit_down,
            "up_ratio_pct": round(up / n * 100, 1) if n else 0,
        },
        "gainers": gainers,
        "losers": losers,
        "active": active,
        "amount_rank": amounts,
    }


async def _db_overview(limit: int) -> Optional[dict]:
    """Fallback: build the overview from the local stock_daily_prices table."""
    from sqlalchemy import select, func
    from app.database import async_session
    from app.models.stock import StockDailyPrice

    rn = func.row_number().over(
        partition_by=StockDailyPrice.symbol,
        order_by=StockDailyPrice.trading_date.desc(),
    ).label("rn")
    subq = select(
        StockDailyPrice.symbol, StockDailyPrice.close, StockDailyPrice.trading_date, rn
    ).subquery()
    async with async_session() as db:
        rows = (await db.execute(
            select(subq.c.symbol, subq.c.close, subq.c.trading_date)
            .where(subq.c.rn <= 2)
            .order_by(subq.c.symbol, subq.c.trading_date.desc())
        )).all()

    latest: dict = {}
    for sym, close, tdate in rows:
        latest.setdefault(sym, []).append((float(close), str(tdate)))

    items = []
    for sym, recs in latest.items():
        close = recs[0][0]
        prev = recs[1][0] if len(recs) > 1 else close
        pct = round((close / prev - 1) * 100, 2) if prev else 0.0
        items.append({"symbol": sym, "name": "", "price": round(close, 2),
                      "change_pct": pct, "volume": None, "amount": None})

    def ranked(key, reverse):
        return sorted(items, key=lambda x: (x[key] is None, x[key] or 0), reverse=reverse)[:limit]

    n = len(items)
    up = sum(1 for i in items if i["change_pct"] > 0)
    down = sum(1 for i in items if i["change_pct"] < 0)
    limit_up = sum(1 for i in items if i["change_pct"] >= 9.9)
    limit_down = sum(1 for i in items if i["change_pct"] <= -9.9)

    return {
        "source": "db",
        "total": n,
        "as_of": latest[next(iter(latest))][0][1] if latest else "",
        "summary": {
            "up": up, "down": down, "flat": n - up - down,
            "limit_up": limit_up, "limit_down": limit_down,
            "up_ratio_pct": round(up / n * 100, 1) if n else 0,
        },
        "gainers": ranked("change_pct", True),
        "losers": ranked("change_pct", False),
        "active": ranked("change_pct", True),
        "amount_rank": ranked("change_pct", True),
        "note": "实时快照暂不可用,当前展示本地行情池(热门股)",
    }
