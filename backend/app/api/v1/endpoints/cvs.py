"""CV Upload & Candidate Endpoints"""

import math
import uuid
import os
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, HTTPException, UploadFile, File, Query, status, Request

from app.api.v1.dependencies import CurrentUser, DBSession
from app.repositories.cv_repository import CVRepository, CandidateRepository
from app.services.cv_parser import parse_cv, extract_profile_image
from app.schemas.cv import CVResponse, CandidateResponse, CandidateListResponse

router = APIRouter(tags=["CVs & Candidates"])

# Local storage directory (replaces S3 for dev)
UPLOAD_DIR = Path("uploads/cvs")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
PHOTO_DIR = Path("uploads/cv_photos")
PHOTO_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_TYPES = {
    "application/pdf": ".pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
}
MAX_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB


def _cv_response(cv) -> dict:
    return {
        "id": cv.id,
        "filename": cv.filename,
        "original_filename": cv.original_filename,
        "file_size": cv.file_size,
        "file_type": cv.file_type,
        "status": cv.status,
        "parsed_data": cv.parsed_data,
        "parsing_error": cv.parsing_error,
        "created_at": cv.created_at.isoformat() if cv.created_at else "",
        "parsed_at": cv.parsed_at.isoformat() if cv.parsed_at else None,
    }


def _candidate_response(c) -> dict:
    parsed = c.cv.parsed_data or {}
    return {
        "id": c.id,
        "first_name": c.first_name,
        "last_name": c.last_name,
        "email": c.email,
        "phone": c.phone,
        "location": c.location,
        "linkedin_url": c.linkedin_url,
        "github_url": c.github_url,
        "current_title": c.current_title,
        "current_company": c.current_company,
        "years_experience": float(c.years_experience) if c.years_experience is not None else None,
        "education_level": c.education_level,
        "ats_score": float(c.ats_score) if c.ats_score is not None else None,
        "availability": c.availability,
        "cv": _cv_response(c.cv),
        "certifications": parsed.get("certifications", []) if isinstance(parsed.get("certifications", []), list) else [],
        "skills": [
            {
                "id": cs.id,
                "proficiency_level": cs.proficiency_level,
                "years_experience": float(cs.years_experience) if cs.years_experience is not None else None,
                "is_primary": cs.is_primary,
                "skill": {
                    "id": cs.skill.id,
                    "name": cs.skill.name,
                    "category": cs.skill.category,
                    "normalized_name": cs.skill.normalized_name,
                },
            }
            for cs in c.skills
        ],
        "created_at": c.created_at.isoformat() if c.created_at else "",
    }


# ============================================
# CV ENDPOINTS
# ============================================

@router.post("/cvs/upload", status_code=status.HTTP_201_CREATED)
async def upload_cv(
    request: Request,
    current_user: CurrentUser,
    db: DBSession,
    file: UploadFile = File(...),
):
    """
    Upload a CV (PDF or DOCX).
    Parses the file and creates a Candidate record automatically.
    """
    # Validate file type
    content_type = file.content_type or ""
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File type not allowed. Use PDF or DOCX. Got: {content_type}",
        )

    # Read file
    file_bytes = await file.read()

    # Validate size
    if len(file_bytes) > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File too large. Max size is 10MB.",
        )

    # Save file locally
    ext = ALLOWED_TYPES[content_type]
    unique_name = f"{uuid.uuid4()}{ext}"
    local_path = str(UPLOAD_DIR / unique_name)
    with open(local_path, "wb") as f:
        f.write(file_bytes)

    repo = CVRepository(db)

    # Create CV record
    cv = await repo.create_cv(
        company_id=current_user.company_id,
        uploaded_by=current_user.id,
        filename=unique_name,
        original_filename=file.filename or unique_name,
        file_size=len(file_bytes),
        file_type=content_type,
        local_path=local_path,
    )

    # Parse CV
    parsed = parse_cv(file_bytes, content_type)
    error = parsed.get("error") if not parsed.get("first_name") else None

    # Extract profile image from CV (best effort) and expose public URL.
    profile_image_bytes = extract_profile_image(file_bytes, content_type)
    if profile_image_bytes:
        image_name = f"{uuid.uuid4()}.jpg"
        image_path = PHOTO_DIR / image_name
        with open(image_path, "wb") as imgf:
            imgf.write(profile_image_bytes)
        public_path = f"/uploads/cv_photos/{image_name}"
        parsed["profile_image_url"] = f"{str(request.base_url).rstrip('/')}{public_path}"

    await repo.update_cv_parsed(cv, parsed_data=parsed, error=error)

    # Create candidate from parsed data
    candidate = None
    if not error:
        candidate = await repo.create_candidate(
            company_id=current_user.company_id,
            cv_id=cv.id,
            parsed=parsed,
        )

    return {
        "cv": _cv_response(cv),
        "candidate_id": str(candidate.id) if candidate else None,
        "parsed": {
            "name": f"{parsed.get('first_name', '')} {parsed.get('last_name', '')}".strip(),
            "email": parsed.get("email"),
            "phone": parsed.get("phone"),
            "title": parsed.get("current_title"),
            "current_company": parsed.get("current_company"),
            "education": parsed.get("education_level"),
            "education_detail": parsed.get("education_detail"),
            "years_experience": parsed.get("years_experience"),
            "location": parsed.get("location"),
            "skills": parsed.get("skills", []),
            "languages": parsed.get("languages", []),
            "summary": parsed.get("summary"),
            "profile_image_url": parsed.get("profile_image_url"),
            "word_count": parsed.get("word_count", 0),
            "parsed_by": parsed.get("parsed_by", "regex"),
        },
    }


@router.get("/cvs")
async def list_cvs(
    current_user: CurrentUser,
    db: DBSession,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
):
    """List all CVs uploaded by the company."""
    repo = CVRepository(db)
    cvs, total = await repo.list_cvs(current_user.company_id, page, per_page)
    pages = math.ceil(total / per_page) if total > 0 else 1
    return {
        "items": [_cv_response(cv) for cv in cvs],
        "total": total,
        "page": page,
        "pages": pages,
    }


@router.get("/cvs/{cv_id}")
async def get_cv(cv_id: str, current_user: CurrentUser, db: DBSession):
    """Get a specific CV."""
    repo = CVRepository(db)
    cv = await repo.get_cv_by_id(uuid.UUID(cv_id), current_user.company_id)
    if not cv:
        raise HTTPException(status_code=404, detail="CV not found")
    return _cv_response(cv)


# ============================================
# CANDIDATE ENDPOINTS
# ============================================

@router.get("/candidates")
async def list_candidates(
    current_user: CurrentUser,
    db: DBSession,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None),
):
    """List all candidates for the company."""
    repo = CandidateRepository(db)
    candidates, total = await repo.list(
        company_id=current_user.company_id,
        page=page,
        per_page=per_page,
        search=search,
    )
    pages = math.ceil(total / per_page) if total > 0 else 1
    return {
        "items": [_candidate_response(c) for c in candidates],
        "total": total,
        "page": page,
        "pages": pages,
    }


@router.get("/candidates/{candidate_id}")
async def get_candidate(candidate_id: str, current_user: CurrentUser, db: DBSession):
    """Get a specific candidate with full details."""
    repo = CandidateRepository(db)
    candidate = await repo.get_by_id(uuid.UUID(candidate_id), current_user.company_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    return _candidate_response(candidate)
