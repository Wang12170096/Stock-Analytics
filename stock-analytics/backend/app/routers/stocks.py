import asyncio
import logging
from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.stock import StockDailyPrice, TechnicalIndicator, Prediction
from app.schemas.stock import (
    StockPriceResponse, IndicatorResponse, PredictionResponse,
    StockDetailResponse, AnalysisResponse, SignalResult, BollingerBand,
)
from app.fetcher import fetch_stock_data, search_symbols, POPULAR_STOCKS
from app.indicators.technical import compute_and_store_indicators
from app.predictor.forecast import predict_price
from app.research import build_research_report

router = APIRouter(prefix="/api/stocks", tags=["stocks"])
logger = logging.getLogger(__name__)


@router.get("/popular")
async def get_popular_stocks():
    return {"stocks": POPULAR_STOCKS}


@router.get("/search")
async def search_stocks(q: str = Query(..., min_length=1)):
    return {"results": await search_symbols(q)}


@router.get("/batch")
async def batch_quotes(symbols: str = Query(...), db: AsyncSession = Depends(get_db)):
    """Get latest prices + change for multiple symbols at once (single query)."""
    from app.schemas.social import BatchQuoteResponse, QuoteItem

    sym_list = [s.strip().upper() for s in symbols.split(",") if s.strip()]
    if not sym_list:
        raise HTTPException(400, detail="symbols 不能为空")

    # One query: latest 2 trading days per symbol via window function
    rn = func.row_number().over(
        partition_by=StockDailyPrice.symbol,
        order_by=StockDailyPrice.trading_date.desc(),
    ).label("rn")
    subq = select(
        StockDailyPrice.symbol, StockDailyPrice.close, StockDailyPrice.trading_date, rn
    ).where(StockDailyPrice.symbol.in_(sym_list)).subquery()
    rows = (await db.execute(
        select(subq.c.symbol, subq.c.close, subq.c.trading_date)
        .where(subq.c.rn <= 2)
        .order_by(subq.c.symbol, subq.c.trading_date.desc())
    )).all()

    by_symbol: dict = {}
    for sym, close, tdate in rows:
        by_symbol.setdefault(sym, []).append((close, tdate))

    items = []
    for sym in sym_list:
        recs = by_symbol.get(sym, [])
        if not recs:
            items.append(QuoteItem(symbol=sym, close=0, change=0, change_pct=0, limit_warn=None))
            continue
        latest_close = float(recs[0][0])
        prev_close = float(recs[1][0]) if len(recs) > 1 else latest_close
        change = latest_close - prev_close
        change_pct = round(change / prev_close * 100, 2) if prev_close != 0 else 0

        limit_warn = None
        pct = abs(change_pct)
        is_star = sym.startswith("688")
        is_gem = sym.startswith("300")
        limit_threshold = 20 if (is_star or is_gem) else 10
        near_threshold = limit_threshold * 0.8
        if len(recs) >= 2:
            if change_pct >= limit_threshold:
                limit_warn = "涨停"
            elif change_pct <= -limit_threshold:
                limit_warn = "跌停"
            elif change_pct >= near_threshold:
                limit_warn = "接近涨停"
            elif change_pct <= -near_threshold:
                limit_warn = "接近跌停"

        items.append(QuoteItem(
            symbol=sym, close=round(latest_close, 2),
            change=round(change, 2), change_pct=change_pct,
            limit_warn=limit_warn,
        ))
    return BatchQuoteResponse(stocks=items)


@router.get("/{symbol}")
async def get_stock_detail(
    symbol: str,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: AsyncSession = Depends(get_db),
):
    """Get stock data purely from cache (no live fetch)."""
    symbol = symbol.upper().strip()

    # Query prices
    q = select(StockDailyPrice).where(StockDailyPrice.symbol == symbol)
    if start_date:
        q = q.where(StockDailyPrice.trading_date >= start_date)
    if end_date:
        q = q.where(StockDailyPrice.trading_date <= end_date)
    q = q.order_by(StockDailyPrice.trading_date)
    prices = (await db.execute(q)).scalars().all()

    if not prices:
        # Try live fetch (from akshare) for this symbol
        try:
            import asyncio
            await asyncio.wait_for(fetch_stock_data(symbol, db), timeout=15)
            prices = (await db.execute(q)).scalars().all()
        except Exception as e:
            import logging
            logging.getLogger(__name__).warning(f"Live fetch failed for {symbol}: {e}")

    if not prices:
        raise HTTPException(404, detail=f"未找到 {symbol} 的数据。请确认代码正确，首次查询需网络连接获取数据。")

    ind = (await db.execute(
        select(TechnicalIndicator).where(TechnicalIndicator.symbol == symbol).order_by(TechnicalIndicator.trading_date)
    )).scalars().all()

    pr = (await db.execute(
        select(Prediction).where(Prediction.symbol == symbol).order_by(Prediction.target_date)
    )).scalars().all()

    return StockDetailResponse(
        symbol=symbol,
        prices=[StockPriceResponse.model_validate(p) for p in prices],
        indicators=[IndicatorResponse.model_validate(i) for i in ind],
        prediction=[PredictionResponse.model_validate(p) for p in pr] if pr else None,
    )


@router.get("/{symbol}/research")
async def get_research(symbol: str, db: AsyncSession = Depends(get_db)):
    """Multi-dimension research report (technical/market/capital/valuation/emotion/macro/news)."""
    symbol = symbol.upper().strip()
    # Make sure we have price data for this symbol before researching
    has = (await db.execute(
        select(StockDailyPrice.id).where(StockDailyPrice.symbol == symbol).limit(1)
    )).scalar_one_or_none()
    if has is None:
        try:
            await asyncio.wait_for(fetch_stock_data(symbol, db), timeout=60)
        except Exception as e:
            logger.warning(f"Live fetch failed for {symbol}: {e}")
    report = await build_research_report(symbol, db)
    return report


@router.get("/{symbol}/predict")
async def get_prediction(
    symbol: str,
    days: int = Query(5, ge=1, le=30),
    db: AsyncSession = Depends(get_db),
):
    symbol = symbol.upper().strip()
    preds = await predict_price(symbol, days, db)
    if not preds:
        raise HTTPException(400, detail="数据不足（至少需要 30 个交易日）")
    return {
        "symbol": symbol,
        "predictions": [PredictionResponse.model_validate(p) for p in preds],
        "disclaimer": "预测结果仅供参考，不构成投资建议",
    }


@router.get("/{symbol}/analysis")
async def get_stock_analysis(symbol: str, db: AsyncSession = Depends(get_db)):
    """Enhanced analysis with Bollinger Bands and market signals."""
    symbol = symbol.upper().strip()
    prices = (await db.execute(
        select(StockDailyPrice).where(StockDailyPrice.symbol == symbol).order_by(StockDailyPrice.trading_date)
    )).scalars().all()
    if not prices:
        raise HTTPException(404, detail=f"未找到 {symbol} 的数据。请确认代码正确，首次查询需网络连接获取数据。")

    inds = (await db.execute(
        select(TechnicalIndicator).where(TechnicalIndicator.symbol == symbol).order_by(TechnicalIndicator.trading_date)
    )).scalars().all()

    import numpy as np
    closes = np.array([p.close for p in prices])
    dates_list = [p.trading_date for p in prices]

    # Bollinger Bands
    ma20_list = [i.ma20 for i in inds]
    boll = []
    for i in range(len(closes)):
        if i < len(ma20_list) and ma20_list[i] is not None:
            window = closes[max(0, i - 19):i + 1]
            s = float(np.std(window))
            boll.append(BollingerBand(trading_date=dates_list[i], middle=round(float(ma20_list[i]), 2), upper=round(float(ma20_list[i]) + 2 * s, 2), lower=round(float(ma20_list[i]) - 2 * s, 2)))

    # Signals
    last = inds[-1] if inds else None
    rets = np.diff(closes) / (closes[:-1] + 1e-10)
    latest, prev = closes[-1], closes[-2] if len(closes) > 1 else closes[-1]

    rsi_val = last.rsi if last and last.rsi is not None else None
    rsi_sig = "overbought" if rsi_val and rsi_val > 70 else ("oversold" if rsi_val and rsi_val < 30 else "normal")
    macd_val = last.macd if last and last.macd is not None else 0
    macd_sig_val = last.macd_signal if last and last.macd_signal is not None else 0
    ma5 = last.ma5 if last and last.ma5 is not None else None
    ma20 = last.ma20 if last and last.ma20 is not None else None

    return AnalysisResponse(
        symbol=symbol, trading_days=len(prices),
        date_range=(str(dates_list[0]), str(dates_list[-1])),
        latest_close=round(float(latest), 2), price_change=round(float(latest - prev), 2),
        price_change_pct=round(float((latest - prev) / prev * 100), 2) if prev != 0 else 0,
        period_high=round(float(closes.max()), 2), period_low=round(float(closes.min()), 2),
        avg_volume=int(np.mean([p.volume for p in prices])),
        daily_volatility_pct=round(float(np.std(rets) * 100), 2),
        signals=SignalResult(
            rsi_value=round(float(rsi_val), 1) if rsi_val else None,
            rsi_signal=rsi_sig,
            macd_signal="golden_cross" if macd_val > macd_sig_val else "dead_cross",
            ma5_direction="above_price" if ma5 and latest > ma5 else ("below_price" if ma5 else "flat"),
            ma20_direction="above_price" if ma20 and latest > ma20 else ("below_price" if ma20 else "flat"),
            ma5_ma20_relation="golden_cross" if ma5 and ma20 and ma5 > ma20 else ("dead_cross" if ma5 and ma20 else "parallel"),
        ),
        bollinger_bands=boll[-120:] if len(boll) > 120 else boll,
    )


@router.get("/{symbol}/history")
async def get_stock_history(
    symbol: str,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: AsyncSession = Depends(get_db),
):
    symbol = symbol.upper().strip()
    q = select(StockDailyPrice).where(StockDailyPrice.symbol == symbol)
    if start_date: q = q.where(StockDailyPrice.trading_date >= start_date)
    if end_date: q = q.where(StockDailyPrice.trading_date <= end_date)
    q = q.order_by(StockDailyPrice.trading_date)
    prices = (await db.execute(q)).scalars().all()
    return {"symbol": symbol, "prices": [StockPriceResponse.model_validate(p) for p in prices]}


@router.get("/{symbol}/indicators")
async def get_stock_indicators(symbol: str, db: AsyncSession = Depends(get_db)):
    symbol = symbol.upper().strip()
    ind = (await db.execute(
        select(TechnicalIndicator).where(TechnicalIndicator.symbol == symbol).order_by(TechnicalIndicator.trading_date)
    )).scalars().all()
    return {"symbol": symbol, "indicators": [IndicatorResponse.model_validate(i) for i in ind]}
