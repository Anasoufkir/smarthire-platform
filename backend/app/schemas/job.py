"""Job Schemas"""

from typing import Optional, List
from uuid import UUID
from pydantic import BaseModel, field_validator


# ============================================
# SKILL (embedded in job responses)
# ============================================

class SkillBase(BaseModel):
    id: UUID
    name: str
    category: Optional[str] = None
    normalized_name: str

    model_config = {"from_attributes": True}


class JobSkillResponse(BaseModel):
    id: UUID
    skill: SkillBase
    is_required: bool
    min_years_experience: Optional[float] = None
    weight: float

    model_config = {"from_attributes": True}


class JobSkillCreate(BaseModel):
    skill_id: UUID
    is_required: bool = True
    min_years_experience: Optional[float] = None
    weight: float = 1.0


# ============================================
# JOB
# ============================================

class JobCreate(BaseModel):
    title: str
    description: str
    requirements: Optional[str] = None
    responsibilities: Optional[str] = None
    location: Optional[str] = None
    location_type: Optional[str] = None   # on_site | remote | hybrid
    employment_type: Optional[str] = None  # full_time | part_time | contract | internship
    seniority_level: Optional[str] = None
    min_experience_years: Optional[float] = None
    max_experience_years: Optional[float] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    salary_currency: str = "USD"
    salary_public: bool = False
    skills: List[JobSkillCreate] = []

    @field_validator("title")
    @classmethod
    def title_not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Title cannot be empty")
        return v.strip()

    @field_validator("description")
    @classmethod
    def description_not_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Description cannot be empty")
        return v.strip()


class JobUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    requirements: Optional[str] = None
    responsibilities: Optional[str] = None
    location: Optional[str] = None
    location_type: Optional[str] = None
    employment_type: Optional[str] = None
    seniority_level: Optional[str] = None
    min_experience_years: Optional[float] = None
    max_experience_years: Optional[float] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    salary_currency: Optional[str] = None
    salary_public: Optional[bool] = None
    status: Optional[str] = None


class JobResponse(BaseModel):
    id: UUID
    title: str
    description: str
    requirements: Optional[str] = None
    responsibilities: Optional[str] = None
    location: Optional[str] = None
    location_type: Optional[str] = None
    employment_type: Optional[str] = None
    seniority_level: Optional[str] = None
    min_experience_years: Optional[float] = None
    max_experience_years: Optional[float] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    salary_currency: str
    salary_public: bool
    status: str
    apply_url: Optional[str] = None
    applications_count: int
    views_count: int
    published_at: Optional[str] = None
    created_at: str
    skills: List[JobSkillResponse] = []

    model_config = {"from_attributes": True}


class JobListResponse(BaseModel):
    items: List[JobResponse]
    total: int
    page: int
    pages: int
