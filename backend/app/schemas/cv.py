"""CV & Candidate Schemas"""

from typing import Optional, List, Any
from uuid import UUID
from pydantic import BaseModel


class SkillRef(BaseModel):
    id: UUID
    name: str
    category: Optional[str] = None
    normalized_name: str
    model_config = {"from_attributes": True}


class CandidateSkillResponse(BaseModel):
    id: UUID
    skill: SkillRef
    proficiency_level: Optional[str] = None
    years_experience: Optional[float] = None
    is_primary: bool
    model_config = {"from_attributes": True}


class CVResponse(BaseModel):
    id: UUID
    filename: str
    original_filename: str
    file_size: int
    file_type: str
    status: str
    parsed_data: Optional[Any] = None
    parsing_error: Optional[str] = None
    created_at: str
    parsed_at: Optional[str] = None
    model_config = {"from_attributes": True}


class CandidateResponse(BaseModel):
    id: UUID
    first_name: str
    last_name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    location: Optional[str] = None
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    current_title: Optional[str] = None
    current_company: Optional[str] = None
    years_experience: Optional[float] = None
    education_level: Optional[str] = None
    ats_score: Optional[float] = None
    availability: Optional[str] = None
    cv: CVResponse
    skills: List[CandidateSkillResponse] = []
    created_at: str
    model_config = {"from_attributes": True}


class CandidateListResponse(BaseModel):
    items: List[CandidateResponse]
    total: int
    page: int
    pages: int
