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


def _fit_arima_forecast(closes: np.ndarray, days: int) -> Optional[dict]:
    """Fit ARIMA model and forecast. Runs in executor to avoid blocking."""
    try:
        from statsmodels.tsa.arima.model import ARIMA

        model = ARIMA(closes, order=(5, 1, 0))
        fitted = model.fit()
        forecast_result = fitted.get_forecast(steps=days)
        preds = forecast_result.predicted_mean
        conf_int = forecast_result.conf_int()

        return {
            "predicted_mean": preds.tolist(),
            "lower": conf_int.iloc[:, 0].tolist(),
            "upper": conf_int.iloc[:, 1].tolist(),
        }
    except Exception as exc:
        logger.warning("ARIMA failed, falling back to naive forecast: %s", exc)
        # Fallback: simple naive forecast with std-based confidence
        last_val = closes[-1]
        std = np.std(closes[-20:]) if len(closes) >= 20 else np.std(closes)
        preds = [float(last_val)] * days
        lower = [float(last_val - 1.96 * std * np.sqrt(i + 1)) for i in range(days)]
        upper = [float(last_val + 1.96 * std * np.sqrt(i + 1)) for i in range(days)]
        return {
            "predicted_mean": preds,
            "lower": lower,
            "upper": upper,
        }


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

    today = date.today()
    predictions = []
    for i in range(days):
        target_date = last_date + timedelta(days=i + 1)
        # Skip weekends (rough heuristic)
        while target_date.weekday() >= 5:
            target_date += timedelta(days=1)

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
