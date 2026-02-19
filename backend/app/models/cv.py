"""CV Model"""

from datetime import datetime
from typing import Optional
from uuid import UUID
from sqlalchemy import String, Text, BigInteger, DateTime, ForeignKey, Index, JSON, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import UUIDMixin, TimestampMixin


class CV(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "cvs"

    company_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    uploaded_by: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    filename: Mapped[str] = mapped_column(String(500), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(500), nullable=False)
    s3_bucket: Mapped[str] = mapped_column(String(255), nullable=False)
    s3_key: Mapped[str] = mapped_column(String(500), nullable=False)
    file_size: Mapped[int] = mapped_column(BigInteger, nullable=False)
    file_type: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[str] = mapped_column(String(50), nullable=False, default='uploaded', index=True)
    parsed_data: Mapped[Optional[dict]] = mapped_column(JSON)
    parsing_error: Mapped[Optional[str]] = mapped_column(Text)
    language: Mapped[str] = mapped_column(String(10), default='en')
    parsed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    # Relationships
    company: Mapped["Company"] = relationship(back_populates="cvs")
    uploader: Mapped["User"] = relationship(back_populates="uploaded_cvs", foreign_keys=[uploaded_by])
    candidate: Mapped[Optional["Candidate"]] = relationship(back_populates="cv", uselist=False)

    __table_args__ = (
        Index('idx_cvs_created_at', 'created_at'),
    )
