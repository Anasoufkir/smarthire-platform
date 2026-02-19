"""Skill and CandidateSkill Models"""

from datetime import datetime
from typing import List, Optional
from uuid import UUID
from sqlalchemy import String, Text, Boolean, Integer, ForeignKey, Index, DECIMAL, JSON, DateTime, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import UUIDMixin, TimestampMixin


class Skill(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "skills"

    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    normalized_name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    category: Mapped[Optional[str]] = mapped_column(String(100), index=True)
    parent_skill_id: Mapped[Optional[UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("skills.id", ondelete="SET NULL"))
    synonyms: Mapped[Optional[list]] = mapped_column(JSON)
    description: Mapped[Optional[str]] = mapped_column(Text)
    is_approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    usage_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, index=True)

    # Relationships
    parent_skill: Mapped[Optional["Skill"]] = relationship(back_populates="child_skills", foreign_keys=[parent_skill_id], remote_side="Skill.id")
    child_skills: Mapped[List["Skill"]] = relationship(back_populates="parent_skill")
    candidate_skills: Mapped[List["CandidateSkill"]] = relationship(back_populates="skill")
    job_skills: Mapped[List["JobSkill"]] = relationship(back_populates="skill")

    __table_args__ = (
        Index('idx_skills_usage_count', 'usage_count'),
    )


class CandidateSkill(Base, UUIDMixin):
    __tablename__ = "candidate_skills"

    candidate_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("candidates.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("skills.id", ondelete="CASCADE"), nullable=False, index=True)
    proficiency_level: Mapped[Optional[str]] = mapped_column(String(50), index=True)
    years_experience: Mapped[Optional[float]] = mapped_column(DECIMAL(4, 1))
    last_used_year: Mapped[Optional[int]] = mapped_column(Integer)
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    source: Mapped[Optional[str]] = mapped_column(String(50))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    # Relationships
    candidate: Mapped["Candidate"] = relationship(back_populates="skills")
    skill: Mapped["Skill"] = relationship(back_populates="candidate_skills")

    __table_args__ = (
        Index('idx_candidate_skills_unique', 'candidate_id', 'skill_id', unique=True),
    )
