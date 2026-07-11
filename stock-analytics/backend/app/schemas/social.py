"""Schemas for forum, watchlist, trades, and user profile."""
from datetime import date, datetime
from typing import Optional, List, Literal
from pydantic import BaseModel


# ── Forum ──

class PostCreate(BaseModel):
    title: str
    content: str
    author_name: str = "投资者"


class PostResponse(BaseModel):
    id: int
    title: str
    content: str
    author_name: str
    created_at: datetime
    comment_count: int = 0

    model_config = {"from_attributes": True}


class CommentCreate(BaseModel):
    content: str
    author_name: str = "投资者"


class CommentResponse(BaseModel):
    id: int
    post_id: int
    content: str
    author_name: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PostDetailResponse(BaseModel):
    id: int
    title: str
    content: str
    author_name: str
    created_at: datetime
    comments: List[CommentResponse] = []

    model_config = {"from_attributes": True}


# ── Watchlist ──

class WatchlistAdd(BaseModel):
    symbol: str


class WatchlistItemResponse(BaseModel):
    id: int
    symbol: str
    added_at: datetime

    model_config = {"from_attributes": True}


# ── Trades ──

class TradeCreate(BaseModel):
    symbol: str
    type: Literal["buy", "sell"]
    price: float
    quantity: int
    trade_date: date
    notes: Optional[str] = None


class TradeRecordResponse(BaseModel):
    id: int
    symbol: str
    type: str
    price: float
    quantity: int
    trade_date: date
    notes: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Profile ──

class UserProfileUpdate(BaseModel):
    display_name: str = "投资者"
    avatar_emoji: str = "📈"
    bio: str = ""


class UserProfileResponse(BaseModel):
    id: int
    display_name: str
    avatar_emoji: str
    bio: Optional[str] = None
    updated_at: datetime

    model_config = {"from_attributes": True}


# ── Notes ──

class NoteCreate(BaseModel):
    symbol: str
    content: str


class NoteResponse(BaseModel):
    id: int
    symbol: str
    content: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ── Batch quote ──

class QuoteItem(BaseModel):
    symbol: str
    close: float
    change: float
    change_pct: float
    limit_warn: Optional[str] = None  # "涨停" / "跌停" / "接近涨停" / "接近跌停" / None


class BatchQuoteResponse(BaseModel):
    stocks: list[QuoteItem]
