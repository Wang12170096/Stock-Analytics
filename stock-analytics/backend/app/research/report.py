"""Assemble the multi-dimension research report for a symbol."""
import logging
from datetime import date, datetime

import pandas as pd
from sqlalchemy.ext.asyncio import AsyncSession

from . import scoring
from . import sources

logger = logging.getLogger(__name__)

# dimension: (key, name, icon, weight, scorer)
DIMENSIONS = [
    ("technical", "技术面", "📊", 0.30, scoring.score_technical),
    ("market", "市场环境", "📈", 0.15, scoring.score_market),
    ("capital", "资金面", "💰", 0.12, scoring.score_capital),
    ("valuation", "估值面", "⚖️", 0.13, scoring.score_valuation),
    ("sentiment", "情绪面", "🔥", 0.10, scoring.score_sentiment),
    ("macro", "宏观面", "🏛️", 0.10, scoring.score_macro),
    ("news", "消息面", "📰", 0.10, scoring.score_news),
]


def _conclusion(score: float) -> dict:
    if score >= 40:
        return {"label": "偏多", "icon": "🟢", "hint": "多个维度共振偏多,但请注意任何研判都不构成买卖建议。"}
    if score >= 20:
        return {"label": "谨慎偏多", "icon": "🟢", "hint": "偏多因素占优,但强度有限,需结合仓位控制风险。"}
    if score <= -40:
        return {"label": "偏空", "icon": "🔴", "hint": "多个维度共振偏空,保持谨慎。"}
    if score <= -20:
        return {"label": "谨慎偏空", "icon": "🔴", "hint": "偏空因素占优,注意下行风险。"}
    return {"label": "震荡", "icon": "🟡", "hint": "多空因素交织,方向不明朗,宜观望。"}


def _confidence(weight_used: float, total: float, available_cnt: int, total_cnt: int) -> dict:
    coverage = weight_used / total if total else 0
    if coverage >= 0.85:
        level = "高"
    elif coverage >= 0.6:
        level = "中"
    else:
        level = "低"
    return {
        "level": level,
        "coverage_pct": round(coverage * 100),
        "available": f"{available_cnt}/{total_cnt} 个维度有数据",
    }


async def _fundamentals(symbol: str, db: AsyncSession) -> dict:
    """基本面速览: 最新收盘、流通市值(收盘价×流通股本)、PE/PB 现值。"""
    from sqlalchemy import select
    from app.models.stock import StockDailyPrice

    out = {"symbol": symbol}
    close = (await db.execute(
        select(StockDailyPrice.close)
        .where(StockDailyPrice.symbol == symbol)
        .order_by(StockDailyPrice.trading_date.desc()).limit(1)
    )).scalar_one_or_none()
    if close is not None:
        out["latest_close"] = round(float(close), 2)
        os_share = await sources.get_outstanding_share(symbol)
        if os_share:
            out["circulating_mktcap_yi"] = round(float(close) * os_share / 1e8, 1)

    pe = await sources.get_valuation_history(symbol, sources._PE_IND)
    pb = await sources.get_valuation_history(symbol, sources._PB_IND)
    for key, df in (("pe_ttm", pe), ("pb", pb)):
        if df is not None and len(df):
            vals = pd.to_numeric(df["value"], errors="coerce").dropna()
            if len(vals):
                out[key] = round(float(vals.iloc[-1]), 2)
    return out


async def _run_dimension(key, name, icon, weight, scorer, symbol, db) -> dict:
    """Run one dimension scorer (all dimensions run concurrently)."""
    try:
        if key in ("technical", "sentiment"):
            r = await scorer(symbol, db)
        elif key in ("capital", "valuation", "news"):
            r = await scorer(symbol)
        else:  # market / macro take no args
            r = await scorer()
    except Exception as exc:
        logger.warning("research dimension %s failed for %s: %s", key, symbol, exc)
        r = {"available": False, "reason": "该维度计算异常"}
    r["key"] = key
    r["name"] = name
    r["icon"] = icon
    r["weight"] = weight
    return r


async def build_research_report(symbol: str, db: AsyncSession) -> dict:
    """Build the full research report. All external calls run with cache+timeout."""
    import asyncio

    results = await asyncio.gather(*[
        _run_dimension(key, name, icon, weight, scorer, symbol, db)
        for key, name, icon, weight, scorer in DIMENSIONS
    ])

    total_weight = sum(w for _, _, _, w, _ in DIMENSIONS)
    weight_used = 0.0
    available_cnt = 0
    for r in results:
        if r.get("available"):
            weight_used += float(r["weight"])
            available_cnt += 1

    # Normalize: composite uses only available weights
    score = 0.0
    for r in results:
        if r.get("available"):
            score += float(r["score"]) * float(r["weight"]) / weight_used
    composite = round(max(-100.0, min(100.0, score * 50)), 1)

    conclusion = _conclusion(composite)
    conf = _confidence(weight_used, total_weight, available_cnt, len(DIMENSIONS))

    # dimension summary sentence for the overview
    summary_parts = []
    for r in results:
        if r.get("available"):
            summary_parts.append(f"{r['name']}{r['level']}({r['score']:+.1f})")
        else:
            summary_parts.append(f"{r['name']}缺数据")
    summary = "；".join(summary_parts) + "。"

    unavailable = [
        {"name": r["name"], "reason": r.get("reason", "数据不可用")}
        for r in results if not r.get("available")
    ]

    try:
        fundamentals = await _fundamentals(symbol, db)
    except Exception as exc:
        logger.warning("fundamentals failed for %s: %s", symbol, exc)
        fundamentals = {"symbol": symbol}

    return {
        "symbol": symbol,
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "composite_score": composite,
        "conclusion": conclusion,
        "confidence": conf,
        "summary": summary,
        "fundamentals": fundamentals,
        "dimensions": results,
        "unavailable": unavailable,
        "methodology": "评分规则为透明规则启发式:每个维度基于真实数据给出-2~+2分(权重见各维度),加权合成-100~+100的综合分。"
                      "数据来源:技术面(本站行情库)、市场环境(新浪指数)、估值(百度股市通)、情绪(乐咕市场活跃度+本站量价)、"
                      "宏观(国家统计局CPI/PMI)、消息(东方财富个股新闻关键词)、资金(沪深交易所融资融券)。"
                      "本报告仅汇总当前可获取的公开数据供参考,不构成任何投资建议。",
        "disclaimer": "多维研判基于公开数据与简单规则模型生成,仅供参考,不构成投资建议。市场有风险,决策需谨慎。",
    }
