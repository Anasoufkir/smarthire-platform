"""Company Model"""

from datetime import datetime
from typing import List, Optional

from sqlalchemy import DateTime, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import UUIDMixin, TimestampMixin, SoftDeleteMixin


class Company(Base, UUIDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "companies"

    name: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    website: Mapped[Optional[str]] = mapped_column(String(500))
    industry: Mapped[Optional[str]] = mapped_column(String(100))
    size: Mapped[Optional[str]] = mapped_column(String(50))  # 'startup', 'small', 'medium', 'enterprise'
    logo_url: Mapped[Optional[str]] = mapped_column(String(500))
    description: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(50), nullable=False, default='active', index=True)
    trial_ends_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    # Relationships
    users: Mapped[List["User"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    cvs: Mapped[List["CV"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    candidates: Mapped[List["Candidate"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    jobs: Mapped[List["Job"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    subscription: Mapped[Optional["Subscription"]] = relationship(back_populates="company", uselist=False)
    payments: Mapped[List["Payment"]] = relationship(back_populates="company")
    audit_logs: Mapped[List["AuditLog"]] = relationship(back_populates="company")

    __table_args__ = (
        Index('idx_companies_status', 'status'),
        Index('idx_companies_created_at', 'created_at'),
    )
