"""Job and JobSkill Models"""

from datetime import datetime
from typing import List, Optional
from uuid import UUID
from sqlalchemy import String, Text, Integer, CheckConstraint, ForeignKey, Index, DECIMAL, JSON, Boolean, DateTime, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import UUIDMixin, TimestampMixin, SoftDeleteMixin


class Job(Base, UUIDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "jobs"

    company_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    requirements: Mapped[Optional[str]] = mapped_column(Text)
    responsibilities: Mapped[Optional[str]] = mapped_column(Text)
    location: Mapped[Optional[str]] = mapped_column(String(255))
    location_type: Mapped[Optional[str]] = mapped_column(String(50), index=True)
    employment_type: Mapped[Optional[str]] = mapped_column(String(50), index=True)
    seniority_level: Mapped[Optional[str]] = mapped_column(String(50), index=True)
    min_experience_years: Mapped[Optional[float]] = mapped_column(DECIMAL(4, 1))
    max_experience_years: Mapped[Optional[float]] = mapped_column(DECIMAL(4, 1))
    salary_min: Mapped[Optional[int]] = mapped_column(Integer)
    salary_max: Mapped[Optional[int]] = mapped_column(Integer)
    salary_currency: Mapped[str] = mapped_column(String(3), default='USD')
    salary_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    benefits: Mapped[Optional[list]] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(50), nullable=False, default='draft', index=True)
    external_id: Mapped[Optional[str]] = mapped_column(String(255))
    apply_url: Mapped[Optional[str]] = mapped_column(String(500))
    applications_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    views_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), index=True)
    closes_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    # Relationships
    company: Mapped["Company"] = relationship(back_populates="jobs")
    creator: Mapped["User"] = relationship(back_populates="created_jobs", foreign_keys=[created_by])
    skills: Mapped[List["JobSkill"]] = relationship(back_populates="job", cascade="all, delete-orphan")
    matches: Mapped[List["Match"]] = relationship(back_populates="job", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint('max_experience_years >= min_experience_years', name='check_exp_years'),
        CheckConstraint('salary_max >= salary_min', name='check_salary'),
        Index('idx_jobs_published_at', 'published_at'),
        Index('idx_jobs_created_at', 'created_at'),
    )


class JobSkill(Base, UUIDMixin):
    __tablename__ = "job_skills"

    job_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("skills.id", ondelete="CASCADE"), nullable=False, index=True)
    is_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    min_years_experience: Mapped[Optional[float]] = mapped_column(DECIMAL(4, 1))
    weight: Mapped[float] = mapped_column(DECIMAL(3, 2), nullable=False, default=1.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    # Relationships
    job: Mapped["Job"] = relationship(back_populates="skills")
    skill: Mapped["Skill"] = relationship(back_populates="job_skills")

    __table_args__ = (
        CheckConstraint('weight >= 0 AND weight <= 1', name='check_weight'),
        Index('idx_job_skills_unique', 'job_id', 'skill_id', unique=True),
    )
