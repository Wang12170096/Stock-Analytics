"""Social models: forum, watchlist, trades, user profile."""
from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, Date, DateTime, ForeignKey, UniqueConstraint, Index, func
from app.database import Base


class ForumPost(Base):
    __tablename__ = "forum_posts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    title = Column(String(200), nullable=False)
    content = Column(String(5000), nullable=False)
    author_name = Column(String(50), nullable=False, default="投资者")
    created_at = Column(DateTime, nullable=False, default=func.now())


class ForumComment(Base):
    __tablename__ = "forum_comments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    post_id = Column(Integer, ForeignKey("forum_posts.id"), nullable=False, index=True)
    content = Column(String(2000), nullable=False)
    author_name = Column(String(50), nullable=False, default="投资者")
    created_at = Column(DateTime, nullable=False, default=func.now())


class WatchlistItem(Base):
    __tablename__ = "watchlist_items"

    id = Column(Integer, primary_key=True, autoincrement=True)
    symbol = Column(String(10), nullable=False, index=True)
    added_at = Column(DateTime, nullable=False, default=func.now())

    __table_args__ = (
        UniqueConstraint("symbol", name="uq_watchlist_symbol"),
    )


class TradeRecord(Base):
    __tablename__ = "trade_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    symbol = Column(String(10), nullable=False, index=True)
    type = Column(String(4), nullable=False)  # "buy" or "sell"
    price = Column(Float, nullable=False)
    quantity = Column(Integer, nullable=False)
    trade_date = Column(Date, nullable=False)
    notes = Column(String(500), nullable=True)
    created_at = Column(DateTime, nullable=False, default=func.now())


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id = Column(Integer, primary_key=True, autoincrement=True)
    display_name = Column(String(50), nullable=False, default="投资者")
    avatar_emoji = Column(String(10), nullable=False, default="📈")
    bio = Column(String(500), nullable=True, default="")
    updated_at = Column(DateTime, nullable=False, default=func.now())


class StockNote(Base):
    __tablename__ = "stock_notes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    symbol = Column(String(10), nullable=False, index=True)
    content = Column(String(500), nullable=False)
    created_at = Column(DateTime, nullable=False, default=func.now())
    updated_at = Column(DateTime, nullable=False, default=func.now(), onupdate=func.now())


class SyncLog(Base):
    """Record of each automatic daily data-sync run."""
    __tablename__ = "sync_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    run_at = Column(DateTime, nullable=False, default=func.now())
    status = Column(String(20), nullable=False, default="ok")  # ok / partial / error
    symbols = Column(Integer, nullable=False, default=0)
    rows_added = Column(Integer, nullable=False, default=0)
    duration_s = Column(Float, nullable=False, default=0)
    message = Column(String(500), nullable=True)
