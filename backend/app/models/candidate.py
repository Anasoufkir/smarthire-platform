"""Candidate Model"""

from datetime import datetime
from typing import List, Optional
from uuid import UUID
from sqlalchemy import String, Text, Integer, CheckConstraint, ForeignKey, Index, DECIMAL
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy import Uuid

from app.db.session import Base
from app.models.base import UUIDMixin, TimestampMixin


class Candidate(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "candidates"

    company_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    cv_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("cvs.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    first_name: Mapped[str] = mapped_column(String(100), nullable=False)
    last_name: Mapped[str] = mapped_column(String(100), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), index=True)
    phone: Mapped[Optional[str]] = mapped_column(String(50))
    location: Mapped[Optional[str]] = mapped_column(String(255))
    linkedin_url: Mapped[Optional[str]] = mapped_column(String(500))
    github_url: Mapped[Optional[str]] = mapped_column(String(500))
    portfolio_url: Mapped[Optional[str]] = mapped_column(String(500))
    current_title: Mapped[Optional[str]] = mapped_column(String(255))
    current_company: Mapped[Optional[str]] = mapped_column(String(255))
    years_experience: Mapped[Optional[float]] = mapped_column(DECIMAL(4, 1), index=True)
    education_level: Mapped[Optional[str]] = mapped_column(String(50))
    desired_salary_min: Mapped[Optional[int]] = mapped_column(Integer)
    desired_salary_max: Mapped[Optional[int]] = mapped_column(Integer)
    desired_salary_currency: Mapped[str] = mapped_column(String(3), default='USD')
    ats_score: Mapped[Optional[float]] = mapped_column(DECIMAL(5, 2), index=True)
    availability: Mapped[Optional[str]] = mapped_column(String(50))
    work_authorization: Mapped[Optional[str]] = mapped_column(String(50))
    notes: Mapped[Optional[str]] = mapped_column(Text)

    # Relationships
    company: Mapped["Company"] = relationship(back_populates="candidates")
    cv: Mapped["CV"] = relationship(back_populates="candidate")
    skills: Mapped[List["CandidateSkill"]] = relationship(back_populates="candidate", cascade="all, delete-orphan")
    matches: Mapped[List["Match"]] = relationship(back_populates="candidate", cascade="all, delete-orphan")

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}"

    __table_args__ = (
        CheckConstraint('years_experience >= 0 AND years_experience <= 50', name='check_years_experience'),
        CheckConstraint('ats_score >= 0 AND ats_score <= 100', name='check_ats_score'),
        Index('idx_candidates_created_at', 'created_at'),
        Index('idx_candidates_ats_score', 'ats_score'),
        Index('idx_candidates_name', 'first_name', 'last_name'),
    )
