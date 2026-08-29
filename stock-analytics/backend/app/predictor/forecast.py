import asyncio
import logging
import warnings
from datetime import date, timedelta
from typing import List, Optional
import numpy as np
import pandas as pd
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.stock import StockDailyPrice, Prediction
from app.config import settings

logger = logging.getLogger(__name__)
warnings.filterwarnings("ignore", category=FutureWarning)


def _extract_conf_int(conf_int) -> tuple:
    """Extract (lower, upper) lists from a conf_int result.
    statsmodels may return a DataFrame or a numpy array depending on version."""
    if hasattr(conf_int, "iloc"):
        return conf_int.iloc[:, 0].tolist(), conf_int.iloc[:, 1].tolist()
    conf = np.asarray(conf_int, dtype=np.float64)
    return conf[:, 0].tolist(), conf[:, 1].tolist()


def _fit_arima_forecast(closes: np.ndarray, days: int) -> Optional[dict]:
    """Fit ARIMA model and forecast. Runs in executor to avoid blocking."""
    try:
        from statsmodels.tsa.arima.model import ARIMA

        model = ARIMA(closes, order=(5, 1, 0))
        fitted = model.fit()
        forecast_result = fitted.get_forecast(steps=days)
        preds = forecast_result.predicted_mean
        lower, upper = _extract_conf_int(forecast_result.conf_int())

        return {
            "predicted_mean": preds.tolist(),
            "lower": lower,
            "upper": upper,
        }
    except Exception as exc:
        logger.warning("ARIMA failed, falling back to naive forecast: %s", exc)
        # Fallback: simple naive forecast with std-based confidence
        last_val = float(closes[-1])
        std = float(np.std(closes[-20:])) if len(closes) >= 20 else float(np.std(closes))
        preds = [last_val] * days
        lower = [last_val - 1.96 * std * np.sqrt(i + 1) for i in range(days)]
        upper = [last_val + 1.96 * std * np.sqrt(i + 1) for i in range(days)]
        return {
            "predicted_mean": preds,
            "lower": lower,
            "upper": upper,
        }


def _next_trading_days(last_date: date, days: int) -> list:
    """Return the next `days` unique trading days (Mon-Fri) after last_date."""
    result = []
    d = last_date
    while len(result) < days:
        d += timedelta(days=1)
        if d.weekday() < 5:
            result.append(d)
    return result


async def predict_price(
    symbol: str,
    days: int,
    db: AsyncSession,
) -> List[Prediction]:
    """Generate price prediction for a symbol.
    Uses ARIMA if available, falls back to naive forecast.
    Clears stale predictions for this symbol before inserting."""
    result = await db.execute(
        select(StockDailyPrice.close, StockDailyPrice.trading_date)
        .where(StockDailyPrice.symbol == symbol)
        .order_by(StockDailyPrice.trading_date)
    )
    rows = result.all()
    if len(rows) < 30:
        return []

    closes = np.array([r[0] for r in rows], dtype=np.float64)
    last_date = rows[-1][1]

    loop = asyncio.get_event_loop()
    forecast = await loop.run_in_executor(
        None, _fit_arima_forecast, closes, days
    )

    if forecast is None:
        return []

    # Remove stale predictions for this symbol before inserting new ones
    await db.execute(
        delete(Prediction).where(Prediction.symbol == symbol)
    )
    await db.flush()

    today = date.today()
    predictions = []
    for i, target_date in enumerate(_next_trading_days(last_date, days)):
        pred = Prediction(
            symbol=symbol,
            target_date=target_date,
            predicted_price=float(forecast["predicted_mean"][i]),
            lower_bound=float(forecast["lower"][i]),
            upper_bound=float(forecast["upper"][i]),
            model_name="ARIMA(5,1,0)",
            created_at=today,
        )
        db.add(pred)
        predictions.append(pred)

    await db.commit()
    return predictions


async def get_predictions(symbol: str, db: AsyncSession) -> List[Prediction]:
    """Get stored predictions for a symbol."""
    result = await db.execute(
        select(Prediction)
        .where(Prediction.symbol == symbol)
        .order_by(Prediction.target_date)
    )
    return list(result.scalars().all())
