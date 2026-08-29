"""Multi-dimension scoring for the stock research report.

Every dimension returns a score in [-2, +2] with transparent inputs and a
plain-language reasoning string. Rules are simple, documented heuristics —
they summarise the data, they do not claim to predict the market.
"""
import logging
import re
from datetime import date
from typing import Optional

import numpy as np
import pandas as pd

from . import sources

logger = logging.getLogger(__name__)

# ── shared helpers ───────────────────────────────────────────────

def _level(score: float) -> str:
    if score >= 0.7:
        return "偏多"
    if score <= -0.7:
        return "偏空"
    return "中性"


def _num(v, digits: int = 2):
    try:
        return round(float(v), digits)
    except (TypeError, ValueError):
        return None


def _pct_change(a, b):
    try:
        return (float(a) / float(b) - 1) * 100
    except (TypeError, ZeroDivisionError, ValueError):
        return None


def _last_valid(series: pd.Series, n_back: int = 0):
    """Get the n-th latest non-null value from a series."""
    vals = series.dropna()
    if len(vals) <= n_back:
        return None
    return vals.iloc[-1 - n_back]


# ── 1. 技术面 (from own DB indicators) ───────────────────────────

async def score_technical(symbol: str, db) -> dict:
    from sqlalchemy import select
    from app.models.stock import StockDailyPrice, TechnicalIndicator

    prices = (await db.execute(
        select(StockDailyPrice).where(StockDailyPrice.symbol == symbol)
        .order_by(StockDailyPrice.trading_date)
    )).scalars().all()
    inds = (await db.execute(
        select(TechnicalIndicator).where(TechnicalIndicator.symbol == symbol)
        .order_by(TechnicalIndicator.trading_date)
    )).scalars().all()
    if len(prices) < 30 or not inds:
        return {"available": False, "reason": "历史数据不足(少于30个交易日)"}

    last = inds[-1]
    prev = inds[-2] if len(inds) > 1 else None
    closes = np.array([p.close for p in prices], dtype=np.float64)
    latest = float(closes[-1])
    score = 0.0
    points = []

    if last.ma5 is not None and last.ma20 is not None:
        if last.ma5 > last.ma20:
            score += 0.75
            points.append(("MA5/MA20", "多头排列(MA5>MA20)"))
        else:
            score -= 0.75
            points.append(("MA5/MA20", "空头排列(MA5<MA20)"))
    if last.ma20 is not None:
        if latest > last.ma20:
            score += 0.5
            points.append(("收盘 vs MA20", "价格在20日线上方"))
        else:
            score -= 0.5
            points.append(("收盘 vs MA20", "价格在20日线下方"))

    if last.rsi is not None:
        if last.rsi > 70:
            score -= 0.5
            points.append(("RSI", f"{last.rsi:.1f} — 超买区间(短期过热)"))
        elif last.rsi < 30:
            score += 0.5
            points.append(("RSI", f"{last.rsi:.1f} — 超卖区间(短线超跌)"))
        else:
            points.append(("RSI", f"{last.rsi:.1f} — 中性区间"))

    if last.macd is not None and last.macd_signal is not None:
        if last.macd > last.macd_signal:
            score += 0.5
            points.append(("MACD", "快线在信号线上方(金叉状态)"))
        else:
            score -= 0.5
            points.append(("MACD", "快线在信号线下方(死叉状态)"))
        if last.macd_hist is not None and prev is not None and prev.macd_hist is not None:
            if last.macd_hist > prev.macd_hist:
                score += 0.25
                points.append(("MACD柱", "动能柱放大"))
            else:
                score -= 0.25
                points.append(("MACD柱", "动能柱收缩"))

    if len(closes) >= 21:
        mom20 = _pct_change(closes[-1], closes[-21])
        if mom20 is not None:
            if mom20 > 0:
                score += 0.5
                points.append(("20日动量", f"+{mom20:.1f}%"))
            else:
                score -= 0.5
                points.append(("20日动量", f"{mom20:.1f}%"))

    score = max(-2.0, min(2.0, score))
    reasoning = _technical_reason(points)
    return {
        "available": True,
        "score": round(score, 2),
        "level": _level(score),
        "data_points": [{"label": k, "value": v} for k, v in points],
        "reasoning": reasoning,
    }


def _technical_reason(points) -> str:
    parts = [v for _, v in points]
    if not parts:
        return "技术指标不足,暂无法研判。"
    return "；".join(parts[:5]) + "。综合以上技术信号给出当前技术面判断。"


# ── 2. 市场环境 (上证指数, Sina) ─────────────────────────────────

async def score_market() -> dict:
    df = await sources.get_index_daily("sh000001")
    if df is None or len(df) < 40:
        return {"available": False, "reason": "大盘指数数据获取失败"}

    closes = df["close"].astype(float)
    dates = df["date"].astype(str)
    ma20 = closes.rolling(20).mean()
    latest = float(closes.iloc[-1])
    ma20v = float(ma20.iloc[-1])
    score = 0.0
    points = []

    if latest > ma20v:
        score += 0.8
        points.append(("上证 vs MA20", f"{_num(latest)} 在20日线上方"))
    else:
        score -= 0.8
        points.append(("上证 vs MA20", f"{_num(latest)} 在20日线下方"))

    mom20 = _pct_change(closes.iloc[-1], closes.iloc[-21])
    mom5 = _pct_change(closes.iloc[-1], closes.iloc[-6])
    if mom20 is not None:
        if mom20 > 0:
            score += 0.6
            points.append(("指数20日涨幅", f"+{mom20:.1f}%"))
        else:
            score -= 0.6
            points.append(("指数20日涨幅", f"{mom20:.1f}%"))
    if mom5 is not None and mom20 is not None:
        if mom5 > mom20:
            score += 0.6
            points.append(("短期动量", "强于中期(短线转强)"))
        else:
            score -= 0.6
            points.append(("短期动量", "弱于中期(短线转弱)"))

    score = max(-2.0, min(2.0, score))
    return {
        "available": True,
        "score": round(score, 2),
        "level": _level(score),
        "data_points": [{"label": k, "value": v} for k, v in points] + [{"label": "指数日期", "value": dates.iloc[-1]}],
        "reasoning": "基于上证指数相对20日均线的位置、指数20日涨跌幅与短期动量强弱,评估当前市场整体环境。",
    }


# ── 3. 情绪面 (市场活跃度 + 个股量价) ────────────────────────────

async def score_sentiment(symbol: str, db) -> dict:
    from sqlalchemy import select
    from app.models.stock import StockDailyPrice

    act = await sources.get_market_activity()
    prices = (await db.execute(
        select(StockDailyPrice).where(StockDailyPrice.symbol == symbol)
        .order_by(StockDailyPrice.trading_date)
    )).scalars().all()
    score = 0.0
    points = []

    if act:
        up = _num(act.get("上涨"))
        down = _num(act.get("下跌"))
        limit_up = _num(act.get("涨停"))
        limit_down = _num(act.get("跌停"))
        if up is not None and down is not None and (up + down) > 0:
            ratio = up / (up + down)
            if ratio > 0.6:
                score += 0.7
                points.append(("涨跌家数", f"上涨{up:.0f}家 / 下跌{down:.0f}家(偏强)"))
            elif ratio < 0.4:
                score -= 0.7
                points.append(("涨跌家数", f"上涨{up:.0f}家 / 下跌{down:.0f}家(偏弱)"))
            else:
                points.append(("涨跌家数", f"上涨{up:.0f}家 / 下跌{down:.0f}家"))
        if limit_up is not None and limit_down is not None:
            if limit_up > limit_down * 2:
                score += 0.5
                points.append(("涨停/跌停", f"{limit_up:.0f} / {limit_down:.0f}(赚钱效应强)"))
            elif limit_down > limit_up * 2:
                score -= 0.5
                points.append(("涨停/跌停", f"{limit_up:.0f} / {limit_down:.0f}(亏钱效应强)"))
            else:
                points.append(("涨停/跌停", f"{limit_up:.0f} / {limit_down:.0f}"))

    if len(prices) >= 21:
        vols = np.array([p.volume for p in prices], dtype=np.float64)
        closes = np.array([p.close for p in prices], dtype=np.float64)
        avg_vol = float(vols[-21:-1].mean()) if vols[-21:-1].mean() > 0 else 0
        last_vol = float(vols[-1])
        if avg_vol > 0:
            vol_ratio = last_vol / avg_vol
            up_day = closes[-1] >= closes[-2]
            if vol_ratio > 1.5:
                score += 0.4 if up_day else -0.4
                points.append(("量比", f"{vol_ratio:.2f}({'放量上涨' if up_day else '放量下跌'})"))
            elif vol_ratio < 0.7:
                score += 0.2 if not up_day else -0.2
                points.append(("量比", f"{vol_ratio:.2f}({'缩量企稳' if not up_day else '缩量滞涨'})"))
            else:
                points.append(("量比", f"{vol_ratio:.2f}"))
        rets = np.diff(closes) / (closes[:-1] + 1e-10)
        vol_pct = float(np.std(rets[-20:]) * 100) if len(rets) >= 20 else float(np.std(rets) * 100)
        if vol_pct > 3.5:
            score -= 0.4
            points.append(("20日波动率", f"{vol_pct:.1f}%(偏高,风险加大)"))
        else:
            points.append(("20日波动率", f"{vol_pct:.1f}%"))

    if not points:
        return {"available": False, "reason": "情绪面数据不足"}
    score = max(-2.0, min(2.0, score))
    return {
        "available": True,
        "score": round(score, 2),
        "level": _level(score),
        "data_points": [{"label": k, "value": v} for k, v in points],
        "reasoning": "结合全市场涨跌家数与涨停/跌停分布判断市场情绪,再叠加个股量价关系(量比与波动率)评估该股的情绪状态。",
    }


# ── 4. 宏观面 (CPI + PMI) ────────────────────────────────────────

async def score_macro() -> dict:
    cpi = await sources.get_cpi()
    pmi = await sources.get_pmi()
    if cpi is None and pmi is None:
        return {"available": False, "reason": "宏观数据获取失败"}
    score = 0.0
    points = []

    if pmi is not None and len(pmi):
        pmi_df = pmi.copy()
        name_col = pmi_df.columns[0]
        date_col = pmi_df.columns[1]
        val_col = pmi_df.columns[2] if len(pmi_df.columns) > 2 else None
        if name_col is not None and val_col is not None:
            pmi_df = pmi_df[pmi_df[name_col].astype(str).str.contains("制造业", na=False)]
            if len(pmi_df):
                pmi_df = pmi_df.sort_values(date_col)
                latest_row = pmi_df.iloc[-1]
                val = _num(latest_row[val_col])
                prev_val = _num(pmi_df.iloc[-2][val_col]) if len(pmi_df) > 1 else None
                period = str(latest_row[date_col])
                if val is not None:
                    if val > 50:
                        score += 0.8
                        points.append(("制造业PMI", f"{val:.1f}({period},荣枯线上方)"))
                    else:
                        score -= 0.8
                        points.append(("制造业PMI", f"{val:.1f}({period},荣枯线下方)"))
                    if prev_val is not None:
                        if val > prev_val:
                            score += 0.4
                            points.append(("PMI环比", "较上月回升"))
                        elif val < prev_val:
                            score -= 0.4
                            points.append(("PMI环比", "较上月回落"))

    if cpi is not None and len(cpi):
        cpi_df = cpi.copy()
        month_col = cpi_df.columns[0]
        yoy_col = next((c for c in cpi_df.columns if "同比增长" in str(c) and "全国" in str(c)), None)
        if yoy_col is None and len(cpi_df.columns) > 2:
            yoy_col = cpi_df.columns[2]  # positional fallback: 全国-同比增长
        if yoy_col:
            cpi_df = cpi_df.sort_values(month_col)
            yoy = _num(cpi_df.iloc[-1][yoy_col])
            period = str(cpi_df.iloc[-1][month_col])
            if yoy is not None:
                if yoy > 3:
                    score -= 0.5
                    points.append(("CPI同比", f"{yoy:.1f}%({period},通胀偏高)"))
                elif yoy < 0:
                    score -= 0.3
                    points.append(("CPI同比", f"{yoy:.1f}%({period},需求偏弱)"))
                else:
                    points.append(("CPI同比", f"{yoy:.1f}%({period},温和)"))

    if not points:
        return {"available": False, "reason": "宏观数据不完整"}
    score = max(-2.0, min(2.0, score))
    return {
        "available": True,
        "score": round(score, 2),
        "level": _level(score),
        "data_points": [{"label": k, "value": v} for k, v in points],
        "reasoning": "宏观维度以最新制造业PMI是否位于荣枯线上方及其环比方向为主,辅以CPI同比判断通胀与政策空间。",
    }


# ── 5. 估值面 (百度 PE/PB 历史百分位) ────────────────────────────

async def score_valuation(symbol: str) -> dict:
    pe = await sources.get_valuation_history(symbol, sources._PE_IND)
    pb = await sources.get_valuation_history(symbol, sources._PB_IND)
    if pe is None and pb is None:
        return {"available": False, "reason": "估值数据源不可用"}
    score = 0.0
    points = []

    for label, df, high_ok in (("PE(TTM)", pe, True), ("PB", pb, True)):
        if df is None or len(df) < 30:
            continue
        vals = pd.to_numeric(df["value"], errors="coerce").dropna()
        if len(vals) < 30:
            continue
        cur = float(vals.iloc[-1])
        # 亏损公司 PE 无意义:直接标注,不参与评分
        if label.startswith("PE") and cur <= 0:
            points.append((label, "公司处于亏损状态(TTM),市盈率不适用"))
            continue
        pct = float((vals <= cur).mean() * 100)
        if pct <= 20:
            score += 0.9
            points.append((label, f"{cur:.2f}(处于近三年{int(pct)}%分位,偏低)"))
        elif pct >= 80:
            score -= 0.9
            points.append((label, f"{cur:.2f}(处于近三年{int(pct)}%分位,偏高)"))
        elif pct <= 40:
            score += 0.3
            points.append((label, f"{cur:.2f}(近三年{int(pct)}%分位,略偏低)"))
        elif pct >= 60:
            score -= 0.3
            points.append((label, f"{cur:.2f}(近三年{int(pct)}%分位,略偏高)"))
        else:
            points.append((label, f"{cur:.2f}(近三年{int(pct)}%分位,中性)"))

    if not points:
        return {"available": False, "reason": "估值历史数据不足"}
    score = max(-2.0, min(2.0, score))
    return {
        "available": True,
        "score": round(score, 2),
        "level": _level(score),
        "data_points": [{"label": k, "value": v} for k, v in points],
        "reasoning": "估值维度使用百度股市通的PE(TTM)与PB近三年历史,计算当前值所处百分位:低分位视为相对低估,高分位视为相对高估。",
    }


# ── 6. 消息面 (个股新闻关键词) ────────────────────────────────────

_BULL_WORDS = ["增长", "中标", "回购", "增持", "分红", "超预期", "签约", "合作", "获批", "扭亏", "创新高", "放量", "上调", "订单", "突破"]
_BEAR_WORDS = ["减持", "亏损", "处罚", "下滑", "退市", "诉讼", "质押", "违规", "下调", "警示", "冻结", "调查", "商誉减值", "计提", "立案"]


async def score_news(symbol: str) -> dict:
    df = await sources.get_stock_news(symbol)
    if df is None or not len(df):
        return {"available": False, "reason": "近期无新闻数据"}
    title_col = next((c for c in df.columns if "标题" in str(c)), df.columns[1])
    content_col = next((c for c in df.columns if "内容" in str(c)), None)
    time_col = next((c for c in df.columns if "时间" in str(c)), None)

    bull, bear = 0, 0
    samples = []
    for _, row in df.iterrows():
        text = str(row[title_col])
        if content_col is not None:
            text += " " + str(row[content_col])[:120]
        t = text.lower()
        b = sum(1 for w in _BULL_WORDS if w in t)
        r = sum(1 for w in _BEAR_WORDS if w in t)
        bull += b
        bear += r
        samples.append(str(row[title_col])[:60])
    net = bull - bear
    score = max(-1.0, min(1.0, net / 3.0))
    level = "偏多" if score >= 0.4 else ("偏空" if score <= -0.4 else "中性")
    latest = str(row[time_col]) if time_col is not None and len(df) else ""
    return {
        "available": True,
        "score": round(score, 2),
        "level": level,
        "data_points": [
            {"label": "利好词命中", "value": str(bull)},
            {"label": "利空词命中", "value": str(bear)},
            {"label": "最新新闻", "value": samples[0] if samples else "—"},
            {"label": "发布时间", "value": latest},
        ],
        "reasoning": f"对最近{len(df)}条个股新闻标题做简单关键词情绪打分(利好词:增长/回购/中标等;利空词:减持/亏损/处罚等),净得分{score:+.2f}。仅作情绪参考,不替代基本面研究。",
    }


# ── 7. 资金面 (融资融券余额趋势) ─────────────────────────────────

async def score_capital(symbol: str) -> dict:
    # 沪市融资余额整体趋势作为资金面代理指标(深市接口无有效区间数据)
    df = await sources.get_margin_sse()
    score = 0.0
    points = []

    if df is not None and len(df) >= 10:
        date_col = next((c for c in df.columns if "日期" in str(c)), None)
        bal_col = next((c for c in df.columns if "融资余额" in str(c) and "融券" not in str(c)), None)
        if date_col is not None and bal_col is not None:
            d = df.sort_values(date_col)
            vals = pd.to_numeric(d[bal_col], errors="coerce").dropna()
            if len(vals) >= 10:
                cur = float(vals.iloc[-1])
                prev = float(vals.iloc[-5]) if len(vals) >= 5 else float(vals.iloc[0])
                chg = _pct_change(cur, prev)
                period = str(d.iloc[-1][date_col])
                if chg is not None:
                    if chg > 0:
                        score += 0.8
                        points.append(("沪市融资余额", f"{cur/1e8:.0f}亿({period},近5日+{chg:.2f}%)"))
                    elif chg < -1:
                        score -= 0.8
                        points.append(("沪市融资余额", f"{cur/1e8:.0f}亿({period},近5日{chg:.2f}%)"))
                    else:
                        points.append(("沪市融资余额", f"{cur/1e8:.0f}亿({period},近5日{chg:+.2f}%)"))

    if not points:
        return {"available": False, "reason": "融资融券数据不可用(资金面暂缺)"}
    score = max(-2.0, min(2.0, score))
    return {
        "available": True,
        "score": round(score, 2),
        "level": _level(score),
        "data_points": [{"label": k, "value": v} for k, v in points],
        "reasoning": "资金面使用上交所融资余额近5日变化作为杠杆资金情绪的代理指标(北向资金明细自2024年8月起不再披露,深市接口无区间数据)。",
    }
