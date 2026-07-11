"""Forum, watchlist, trade journal, and user profile router."""
import logging
from datetime import date, datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func, delete
from sqlalchemy.ext.asyncio import AsyncSession
import numpy as np

from app.database import get_db
from app.models.social import ForumPost, ForumComment, WatchlistItem, TradeRecord, UserProfile, StockNote
from app.schemas.social import (
    PostCreate, PostResponse, PostDetailResponse,
    CommentCreate, CommentResponse,
    WatchlistAdd, WatchlistItemResponse,
    TradeCreate, TradeRecordResponse,
    UserProfileUpdate, UserProfileResponse,
    NoteCreate, NoteResponse,
    BatchQuoteResponse, QuoteItem,
)

router = APIRouter(tags=["social"])
logger = logging.getLogger(__name__)


# ━━━━━━━━━━━━━━━━  Forum  ━━━━━━━━━━━━━━━━

@router.get("/api/forum/posts", response_model=list[PostResponse])
async def list_posts(db: AsyncSession = Depends(get_db)):
    """List all posts with comment counts, newest first."""
    rows = (await db.execute(
        select(
            ForumPost,
            func.count(ForumComment.id).label("comment_count"),
        )
        .outerjoin(ForumComment, ForumComment.post_id == ForumPost.id)
        .group_by(ForumPost.id)
        .order_by(ForumPost.created_at.desc())
    )).all()

    return [
        PostResponse(
            id=post.id,
            title=post.title,
            content=post.content,
            author_name=post.author_name,
            created_at=post.created_at,
            comment_count=comment_count,
        )
        for post, comment_count in rows
    ]


@router.post("/api/forum/posts", response_model=PostResponse, status_code=201)
async def create_post(body: PostCreate, db: AsyncSession = Depends(get_db)):
    """Create a new forum post."""
    post = ForumPost(
        title=body.title,
        content=body.content,
        author_name=body.author_name,
    )
    db.add(post)
    await db.commit()
    await db.refresh(post)
    return PostResponse(
        id=post.id,
        title=post.title,
        content=post.content,
        author_name=post.author_name,
        created_at=post.created_at,
        comment_count=0,
    )


@router.get("/api/forum/posts/{post_id}", response_model=PostDetailResponse)
async def get_post(post_id: int, db: AsyncSession = Depends(get_db)):
    """Get a single post with its comments."""
    post = await db.get(ForumPost, post_id)
    if not post:
        raise HTTPException(404, detail="帖子不存在")

    comments = (await db.execute(
        select(ForumComment)
        .where(ForumComment.post_id == post_id)
        .order_by(ForumComment.created_at)
    )).scalars().all()

    return PostDetailResponse(
        id=post.id,
        title=post.title,
        content=post.content,
        author_name=post.author_name,
        created_at=post.created_at,
        comments=[CommentResponse.model_validate(c) for c in comments],
    )


@router.post("/api/forum/posts/{post_id}/comments", response_model=CommentResponse, status_code=201)
async def create_comment(post_id: int, body: CommentCreate, db: AsyncSession = Depends(get_db)):
    """Add a comment to a post."""
    post = await db.get(ForumPost, post_id)
    if not post:
        raise HTTPException(404, detail="帖子不存在")

    comment = ForumComment(
        post_id=post_id,
        content=body.content,
        author_name=body.author_name,
    )
    db.add(comment)
    await db.commit()
    await db.refresh(comment)
    return CommentResponse.model_validate(comment)


# ━━━━━━━━━━━━━━━━  Watchlist  ━━━━━━━━━━━━━━━━

@router.get("/api/watchlist", response_model=list[WatchlistItemResponse])
async def list_watchlist(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(WatchlistItem).order_by(WatchlistItem.added_at.desc())
    )
    return [WatchlistItemResponse.model_validate(w) for w in result.scalars().all()]


@router.post("/api/watchlist", response_model=WatchlistItemResponse, status_code=201)
async def add_to_watchlist(body: WatchlistAdd, db: AsyncSession = Depends(get_db)):
    symbol = body.symbol.upper().strip()
    existing = (await db.execute(
        select(WatchlistItem).where(WatchlistItem.symbol == symbol)
    )).scalar_one_or_none()
    if existing:
        raise HTTPException(400, detail=f"{symbol} 已在自选列表中")

    item = WatchlistItem(symbol=symbol)
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return WatchlistItemResponse.model_validate(item)


@router.delete("/api/watchlist/{symbol}", status_code=204)
async def remove_from_watchlist(symbol: str, db: AsyncSession = Depends(get_db)):
    symbol = symbol.upper().strip()
    result = await db.execute(
        delete(WatchlistItem).where(WatchlistItem.symbol == symbol)
    )
    await db.commit()
    if result.rowcount == 0:
        raise HTTPException(404, detail=f"{symbol} 不在自选列表中")


# ━━━━━━━━━━━━━━━━  Trade Journal  ━━━━━━━━━━━━━━━━

@router.get("/api/trades", response_model=list[TradeRecordResponse])
async def list_trades(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(TradeRecord).order_by(TradeRecord.trade_date.desc(), TradeRecord.created_at.desc())
    )
    return [TradeRecordResponse.model_validate(t) for t in result.scalars().all()]


@router.post("/api/trades", response_model=TradeRecordResponse, status_code=201)
async def create_trade(body: TradeCreate, db: AsyncSession = Depends(get_db)):
    trade = TradeRecord(
        symbol=body.symbol.upper().strip(),
        type=body.type,
        price=body.price,
        quantity=body.quantity,
        trade_date=body.trade_date,
        notes=body.notes,
    )
    db.add(trade)
    await db.commit()
    await db.refresh(trade)
    return TradeRecordResponse.model_validate(trade)


# ━━━━━━━━━━━━━━━━  User Profile  ━━━━━━━━━━━━━━━━

@router.get("/api/profile", response_model=UserProfileResponse)
async def get_profile(db: AsyncSession = Depends(get_db)):
    """Get the user profile. Auto-creates default profile if none exists."""
    profile = (await db.execute(select(UserProfile))).scalar_one_or_none()
    if not profile:
        profile = UserProfile()
        db.add(profile)
        await db.commit()
        await db.refresh(profile)
    return UserProfileResponse.model_validate(profile)


@router.put("/api/profile", response_model=UserProfileResponse)
async def update_profile(body: UserProfileUpdate, db: AsyncSession = Depends(get_db)):
    """Update the user profile."""
    profile = (await db.execute(select(UserProfile))).scalar_one_or_none()
    if not profile:
        profile = UserProfile()
        db.add(profile)

    profile.display_name = body.display_name
    profile.avatar_emoji = body.avatar_emoji
    profile.bio = body.bio
    profile.updated_at = datetime.utcnow()

    await db.commit()
    await db.refresh(profile)
    return UserProfileResponse.model_validate(profile)


# ━━━━━━━━━━━━━━━━  Stock Notes  ━━━━━━━━━━━━━━━━

@router.get("/api/notes", response_model=list[NoteResponse])
async def list_notes(symbol: Optional[str] = None, db: AsyncSession = Depends(get_db)):
    q = select(StockNote)
    if symbol:
        q = q.where(StockNote.symbol == symbol.upper().strip())
    q = q.order_by(StockNote.updated_at.desc())
    result = await db.execute(q)
    return [NoteResponse.model_validate(n) for n in result.scalars().all()]


@router.post("/api/notes", response_model=NoteResponse, status_code=201)
async def create_note(body: NoteCreate, db: AsyncSession = Depends(get_db)):
    note = StockNote(symbol=body.symbol.upper().strip(), content=body.content)
    db.add(note)
    await db.commit()
    await db.refresh(note)
    return NoteResponse.model_validate(note)


@router.delete("/api/notes/{note_id}", status_code=204)
async def delete_note(note_id: int, db: AsyncSession = Depends(get_db)):
    note = await db.get(StockNote, note_id)
    if not note:
        raise HTTPException(404, detail="笔记不存在")
    await db.delete(note)
    await db.commit()


# ━━━━━━━━━━━━━━━━  Batch Quote (moved to stocks.py)  ━━━━━━━━━━━━━━━━
