from datetime import date, datetime
from typing import Optional, List
from pydantic import BaseModel


class StockPriceResponse(BaseModel):
    symbol: str
    trading_date: date
    open: float
    high: float
    low: float
    close: float
    volume: int
    model_config = {"from_attributes": True}


class IndicatorResponse(BaseModel):
    symbol: str
    trading_date: date
    ma5: Optional[float] = None
    ma20: Optional[float] = None
    rsi: Optional[float] = None
    macd: Optional[float] = None
    macd_signal: Optional[float] = None
    macd_hist: Optional[float] = None
    model_config = {"from_attributes": True}


class PredictionResponse(BaseModel):
    symbol: str
    target_date: date
    predicted_price: float
    lower_bound: float
    upper_bound: float
    model_name: str
    model_config = {"from_attributes": True}


class StockDetailResponse(BaseModel):
    symbol: str
    prices: List[StockPriceResponse]
    indicators: List[IndicatorResponse]
    prediction: Optional[List[PredictionResponse]] = None


class PredictRequest(BaseModel):
    symbol: str
    days: int = 5


# Analysis schemas
class BollingerBand(BaseModel):
    trading_date: date
    middle: float
    upper: float
    lower: float


class SignalResult(BaseModel):
    rsi_value: float | None
    rsi_signal: str          # overbought / oversold / normal
    macd_signal: str          # golden_cross / dead_cross / bullish / bearish / neutral
    ma5_direction: str        # above_price / below_price / flat
    ma20_direction: str
    ma5_ma20_relation: str    # golden_cross / dead_cross / parallel


class AnalysisResponse(BaseModel):
    symbol: str
    trading_days: int
    date_range: tuple[str, str]
    latest_close: float
    price_change: float
    price_change_pct: float
    period_high: float
    period_low: float
    avg_volume: int
    daily_volatility_pct: float
    signals: SignalResult
    bollinger_bands: list[BollingerBand]
