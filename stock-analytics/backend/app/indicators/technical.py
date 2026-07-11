import pandas as pd
import numpy as np
from datetime import date
from typing import List
from app.models.stock import StockDailyPrice, TechnicalIndicator
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import logging

logger = logging.getLogger(__name__)


def compute_ma(series: pd.Series, window: int) -> pd.Series:
    """Simple moving average."""
    return series.rolling(window=window, min_periods=window).mean()


def compute_rsi(series: pd.Series, window: int = 14) -> pd.Series:
    """Relative Strength Index."""
    delta = series.diff()
    gain = delta.where(delta > 0, 0.0)
    loss = (-delta).where(delta < 0, 0.0)
    avg_gain = gain.rolling(window=window, min_periods=window).mean()
    avg_loss = loss.rolling(window=window, min_periods=window).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    rsi = 100 - (100 / (1 + rs))
    return rsi


def compute_macd(series: pd.Series) -> tuple:
    """MACD: returns (macd, signal, histogram)."""
    ema12 = series.ewm(span=12, adjust=False).mean()
    ema26 = series.ewm(span=26, adjust=False).mean()
    macd_line = ema12 - ema26
    signal_line = macd_line.ewm(span=9, adjust=False).mean()
    histogram = macd_line - signal_line
    return macd_line, signal_line, histogram


async def compute_and_store_indicators(symbol: str, db: AsyncSession) -> int:
    """Compute MA5, MA20, RSI, MACD for a symbol and store to DB using bulk merge.
    Returns number of indicator rows inserted/updated."""
    result = await db.execute(
        select(StockDailyPrice)
        .where(StockDailyPrice.symbol == symbol)
        .order_by(StockDailyPrice.trading_date)
    )
    rows = result.scalars().all()
    if not rows:
        return 0

    # Build DataFrame sorted by date
    data = [{"trading_date": r.trading_date, "close": r.close} for r in rows]
    df = pd.DataFrame(data).sort_values("trading_date")
    closes = df["close"]
    dates = df["trading_date"]

    ma5 = compute_ma(closes, 5)
    ma20 = compute_ma(closes, 20)
    rsi = compute_rsi(closes, 14)
    macd_line, signal_line, macd_hist = compute_macd(closes)

    # Fetch existing indicators in one query
    existing_result = await db.execute(
        select(TechnicalIndicator)
        .where(
            TechnicalIndicator.symbol == symbol,
            TechnicalIndicator.trading_date.in_(dates.tolist()),
        )
    )
    existing_map = {
        (rec.symbol, rec.trading_date): rec
        for rec in existing_result.scalars().all()
    }

    count = 0
    for i, d in enumerate(dates):
        key = (symbol, d)
        rec = existing_map.get(key)
        if rec is None:
            rec = TechnicalIndicator(symbol=symbol, trading_date=d)
            db.add(rec)

        rec.ma5 = float(ma5.iloc[i]) if pd.notna(ma5.iloc[i]) else None
        rec.ma20 = float(ma20.iloc[i]) if pd.notna(ma20.iloc[i]) else None
        rec.rsi = float(rsi.iloc[i]) if pd.notna(rsi.iloc[i]) else None
        rec.macd = float(macd_line.iloc[i]) if pd.notna(macd_line.iloc[i]) else None
        rec.macd_signal = float(signal_line.iloc[i]) if pd.notna(signal_line.iloc[i]) else None
        rec.macd_hist = float(macd_hist.iloc[i]) if pd.notna(macd_hist.iloc[i]) else None
        count += 1

    await db.commit()
    return count


async def get_indicators(symbol: str, db: AsyncSession) -> List[TechnicalIndicator]:
    result = await db.execute(
        select(TechnicalIndicator)
        .where(TechnicalIndicator.symbol == symbol)
        .order_by(TechnicalIndicator.trading_date)
    )
    return list(result.scalars().all())
