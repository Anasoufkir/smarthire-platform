"""Match Model"""

from datetime import datetime
from typing import List, Optional
from uuid import UUID
from sqlalchemy import String, Text, Integer, CheckConstraint, ForeignKey, Index, DECIMAL, JSON, DateTime, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import UUIDMixin, TimestampMixin


class Match(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "matches"

    candidate_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("candidates.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    match_score: Mapped[float] = mapped_column(DECIMAL(5, 2), nullable=False, index=True)
    skills_match_score: Mapped[Optional[float]] = mapped_column(DECIMAL(5, 2))
    experience_match_score: Mapped[Optional[float]] = mapped_column(DECIMAL(5, 2))
    ats_match_score: Mapped[Optional[float]] = mapped_column(DECIMAL(5, 2))
    matched_skills_ids: Mapped[Optional[list]] = mapped_column(JSON)
    missing_skills_ids: Mapped[Optional[list]] = mapped_column(JSON)
    matched_skills_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    required_skills_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(50), nullable=False, default='pending', index=True)
    recruiter_notes: Mapped[Optional[str]] = mapped_column(Text)
    reviewed_by: Mapped[Optional[UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    # Relationships
    candidate: Mapped["Candidate"] = relationship(back_populates="matches")
    job: Mapped["Job"] = relationship(back_populates="matches")
    reviewer: Mapped[Optional["User"]] = relationship(back_populates="reviewed_matches", foreign_keys=[reviewed_by])

    __table_args__ = (
        CheckConstraint('match_score >= 0 AND match_score <= 100', name='check_match_score'),
        Index('idx_matches_unique', 'candidate_id', 'job_id', unique=True),
        Index('idx_matches_match_score', 'match_score'),
        Index('idx_matches_job_score', 'job_id', 'match_score'),
        Index('idx_matches_created_at', 'created_at'),
    )
