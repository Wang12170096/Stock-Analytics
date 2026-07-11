"""Seed the database with A-share stock data only."""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from datetime import date, timedelta
import numpy as np
import pandas as pd
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.database import Base
from app.models.stock import StockDailyPrice, TechnicalIndicator, Prediction
from app.indicators.technical import compute_ma, compute_rsi, compute_macd
from app.config import settings

STOCKS = [
    # 沪市主板
    ("600519", "贵州茅台", 1800.0, 0.015, 0.0004),
    ("600036", "招商银行", 35.0,  0.016, 0.0003),
    ("601318", "中国平安", 50.0,  0.014, 0.0002),
    ("600276", "恒瑞医药", 45.0,  0.019, 0.0003),
    ("600887", "伊利股份", 28.0,  0.012, 0.0003),
    ("600030", "中信证券", 22.0,  0.017, 0.0003),
    ("601398", "工商银行", 5.5,   0.010, 0.0002),
    ("601166", "兴业银行", 18.0,  0.013, 0.0002),
    ("601012", "隆基绿能", 28.0,  0.021, 0.0002),
    ("600900", "长江电力", 23.0,  0.010, 0.0003),
    ("600809", "山西汾酒", 240.0, 0.020, 0.0005),
    ("600031", "三一重工", 18.0,  0.016, 0.0003),
    ("600585", "海螺水泥", 25.0,  0.013, 0.0002),
    ("600690", "海尔智家", 28.0,  0.014, 0.0003),
    ("601899", "紫金矿业", 14.0,  0.018, 0.0004),
    ("600050", "中国联通", 5.0,   0.012, 0.0002),
    ("601857", "中国石油", 8.0,   0.011, 0.0002),
    ("600104", "上汽集团", 16.0,  0.013, 0.0002),
    ("600048", "保利发展", 12.0,  0.016, 0.0002),
    ("601088", "中国神华", 32.0,  0.012, 0.0003),
    ("600309", "万华化学", 85.0,  0.016, 0.0004),
    ("600570", "恒生电子", 35.0,  0.020, 0.0003),
    ("600436", "片仔癀",   260.0, 0.018, 0.0005),
    ("601888", "中国中免", 120.0, 0.020, 0.0004),
    ("600406", "国电南瑞", 25.0,  0.015, 0.0003),
    # 深市主板
    ("000858", "五粮液",   160.0, 0.018, 0.0003),
    ("000333", "美的集团", 65.0,  0.015, 0.0004),
    ("000651", "格力电器", 38.0,  0.014, 0.0003),
    ("000001", "平安银行", 13.0,  0.014, 0.0002),
    ("002415", "海康威视", 32.0,  0.017, 0.0003),
    ("000568", "泸州老窖", 200.0, 0.020, 0.0005),
    ("002594", "比亚迪",   260.0, 0.018, 0.0005),
    ("000002", "万科A",    12.0,  0.018, 0.0001),
    ("002475", "立讯精密", 38.0,  0.019, 0.0004),
    ("000725", "京东方A",  4.0,   0.015, 0.0002),
    ("002142", "宁波银行", 25.0,  0.015, 0.0003),
    ("000063", "中兴通讯", 30.0,  0.017, 0.0003),
    ("002352", "顺丰控股", 48.0,  0.015, 0.0003),
    ("000538", "云南白药", 55.0,  0.013, 0.0002),
    ("002714", "牧原股份", 45.0,  0.020, 0.0003),
    ("002230", "科大讯飞", 50.0,  0.020, 0.0004),
    # 创业板
    ("300750", "宁德时代", 210.0, 0.020, 0.0005),
    ("300059", "东方财富", 18.0,  0.022, 0.0004),
    ("300015", "爱尔眼科", 20.0,  0.019, 0.0003),
    ("300124", "汇川技术", 65.0,  0.017, 0.0004),
    ("300274", "阳光电源", 90.0,  0.022, 0.0005),
    ("300014", "亿纬锂能", 55.0,  0.021, 0.0004),
    ("300760", "迈瑞医疗", 280.0, 0.015, 0.0004),
    ("300498", "温氏股份", 20.0,  0.016, 0.0002),
    # 科创板
    ("688981", "中芯国际", 55.0,  0.020, 0.0004),
    ("688036", "传音控股", 120.0, 0.018, 0.0004),
    ("688111", "金山办公", 300.0, 0.022, 0.0005),
]

def trading_days(n: int, end: date):
    ds = []; d = end
    while len(ds) < n:
        d -= timedelta(days=1)
        if d.weekday() < 5: ds.append(d)
    return ds[::-1]

def seed(db_url: str):
    engine = create_engine(db_url.replace("+aiosqlite", ""))
    Base.metadata.create_all(engine)
    today = date.today()
    n = 500
    all_dates = trading_days(n, today)

    with Session(engine) as session:
        for t in [Prediction, TechnicalIndicator, StockDailyPrice]:
            session.query(t).delete()
        session.commit()

        for symbol, name, base, vol, drift in STOCKS:
            print(f"  {symbol} ({name})...")
            np.random.seed(abs(hash(symbol)) % (2**31))

            prices = [base]
            for _ in range(n - 1):
                prices.append(prices[-1] * math.exp(drift + vol * np.random.randn()))
            closes = np.array(prices)

            o = closes * (1 + np.random.normal(0, vol*0.3, n))
            h = np.maximum(o, closes) * (1 + abs(np.random.normal(0, vol*0.4, n)))
            l = np.minimum(o, closes) * (1 - abs(np.random.normal(0, vol*0.4, n)))
            for i in range(n):
                hi, lo = max(o[i], closes[i]), min(o[i], closes[i])
                h[i], l[i] = max(h[i], hi), min(l[i], lo)

            vols = np.abs(np.random.normal(500_000, 300_000, n)).astype(int)

            for i in range(n):
                session.add(StockDailyPrice(symbol=symbol, trading_date=all_dates[i],
                    open=round(float(o[i]),2), high=round(float(h[i]),2),
                    low=round(float(l[i]),2), close=round(float(closes[i]),2), volume=int(vols[i])))
            session.commit()

            cs = pd.Series(closes)
            ma5 = compute_ma(cs,5); ma20 = compute_ma(cs,20)
            rsi = compute_rsi(cs,14)
            macd, sig, hist = compute_macd(cs)

            for i in range(n):
                session.add(TechnicalIndicator(symbol=symbol, trading_date=all_dates[i],
                    ma5=float(ma5.iloc[i]) if pd.notna(ma5.iloc[i]) else None,
                    ma20=float(ma20.iloc[i]) if pd.notna(ma20.iloc[i]) else None,
                    rsi=float(rsi.iloc[i]) if pd.notna(rsi.iloc[i]) else None,
                    macd=float(macd.iloc[i]) if pd.notna(macd.iloc[i]) else None,
                    macd_signal=float(sig.iloc[i]) if pd.notna(sig.iloc[i]) else None,
                    macd_hist=float(hist.iloc[i]) if pd.notna(hist.iloc[i]) else None))
            session.commit()

            last_c, last_d = closes[-1], all_dates[-1]
            std_c = np.std(closes[-20:])
            td_list = []
            d = last_d
            while len(td_list) < 5:
                d += timedelta(days=1)
                if d.weekday() < 5:
                    td_list.append(d)
            for n_d, td in enumerate(td_list, 1):
                p = last_c * (1 + drift*n_d + np.random.normal(0, vol*math.sqrt(n_d)*0.5))
                b = 1.96 * std_c * math.sqrt(n_d) * 0.8
                session.add(Prediction(symbol=symbol, target_date=td,
                    predicted_price=round(float(p),2), lower_bound=round(float(p-b),2),
                    upper_bound=round(float(p+b),2), model_name="ARIMA(5,1,0)", created_at=today))
            session.commit()

        print(f"\n  Done! {len(STOCKS)} stocks, {n} trading days each")
        print(f"  Range: {all_dates[0]} ~ {all_dates[-1]}")

if __name__ == "__main__":
    seed(settings.DATABASE_URL)
