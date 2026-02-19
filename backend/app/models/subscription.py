"""Subscription Model"""

from datetime import datetime
from typing import List, Optional
from uuid import UUID
from sqlalchemy import String, Boolean, Integer, ForeignKey, Index, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy import Uuid

from app.db.session import Base
from app.models.base import UUIDMixin, TimestampMixin


class Subscription(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "subscriptions"

    company_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    stripe_customer_id: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    stripe_subscription_id: Mapped[Optional[str]] = mapped_column(String(255), unique=True, index=True)
    plan: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    current_period_start: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    current_period_end: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), index=True)
    cancel_at_period_end: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    canceled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    trial_start: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    trial_end: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    # Quotas
    max_cv_uploads_per_month: Mapped[int] = mapped_column(Integer, nullable=False, default=50)
    max_active_jobs: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    max_team_members: Mapped[int] = mapped_column(Integer, nullable=False, default=3)

    # Usage
    cv_uploads_this_month: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    active_jobs_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    team_members_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    last_usage_reset_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    # Relationships
    company: Mapped["Company"] = relationship(back_populates="subscription")
    payments: Mapped[List["Payment"]] = relationship(back_populates="subscription")
