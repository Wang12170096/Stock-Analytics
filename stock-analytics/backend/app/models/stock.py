from datetime import date
from sqlalchemy import Column, Integer, Float, Date, String, UniqueConstraint, Index
from app.database import Base


class StockDailyPrice(Base):
    __tablename__ = "stock_daily_prices"

    id = Column(Integer, primary_key=True, autoincrement=True)
    symbol = Column(String(10), nullable=False, index=True)
    trading_date = Column(Date, nullable=False)
    open = Column(Float)
    high = Column(Float)
    low = Column(Float)
    close = Column(Float)
    volume = Column(Integer)

    __table_args__ = (
        UniqueConstraint("symbol", "trading_date", name="uq_symbol_date"),
        Index("ix_symbol_date", "symbol", "trading_date"),
    )


class TechnicalIndicator(Base):
    __tablename__ = "technical_indicators"

    id = Column(Integer, primary_key=True, autoincrement=True)
    symbol = Column(String(10), nullable=False, index=True)
    trading_date = Column(Date, nullable=False)
    ma5 = Column(Float, nullable=True)
    ma20 = Column(Float, nullable=True)
    rsi = Column(Float, nullable=True)
    macd = Column(Float, nullable=True)
    macd_signal = Column(Float, nullable=True)
    macd_hist = Column(Float, nullable=True)

    __table_args__ = (
        UniqueConstraint("symbol", "trading_date", name="uq_indicator_symbol_date"),
        Index("ix_indicator_symbol_date", "symbol", "trading_date"),
    )


class Prediction(Base):
    __tablename__ = "predictions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    symbol = Column(String(10), nullable=False, index=True)
    target_date = Column(Date, nullable=False)
    predicted_price = Column(Float, nullable=False)
    lower_bound = Column(Float, nullable=False)
    upper_bound = Column(Float, nullable=False)
    model_name = Column(String(50), default="ARIMA")
    created_at = Column(Date, nullable=False)

    __table_args__ = (
        UniqueConstraint("symbol", "target_date", name="uq_prediction_symbol_date"),
        Index("ix_prediction_symbol_date", "symbol", "target_date"),
    )
