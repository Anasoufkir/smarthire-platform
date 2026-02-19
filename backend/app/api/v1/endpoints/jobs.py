"""Job Endpoints: CRUD for job postings"""

import math
from typing import Optional
from uuid import UUID
from pathlib import Path
from fastapi import APIRouter, HTTPException, Query, status, UploadFile, File, Form, Request

from app.api.v1.dependencies import CurrentUser, DBSession
from app.repositories.job_repository import JobRepository
from app.repositories.cv_repository import CVRepository
from app.models.job import Job
from app.core.config import settings
from app.services.cv_parser import parse_cv, extract_profile_image
from sqlalchemy import select
from app.schemas.job import (
    JobCreate,
    JobUpdate,
    JobResponse,
    JobListResponse,
)

router = APIRouter(prefix="/jobs", tags=["Jobs"])

ALLOWED_TYPES = {
    "application/pdf": ".pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
}
MAX_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
UPLOAD_DIR = Path("uploads/cvs")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
PHOTO_DIR = Path("uploads/cv_photos")
PHOTO_DIR.mkdir(parents=True, exist_ok=True)


def _build_apply_url(job_id: UUID) -> str:
    return f"{settings.FRONTEND_BASE_URL.rstrip('/')}/apply/{job_id}"


def _job_response(job) -> JobResponse:
    """Convert Job ORM object to JobResponse, handling datetime serialization."""
    data = {
        "id": job.id,
        "title": job.title,
        "description": job.description,
        "requirements": job.requirements,
        "responsibilities": job.responsibilities,
        "location": job.location,
        "location_type": job.location_type,
        "employment_type": job.employment_type,
        "seniority_level": job.seniority_level,
        "min_experience_years": float(job.min_experience_years) if job.min_experience_years is not None else None,
        "max_experience_years": float(job.max_experience_years) if job.max_experience_years is not None else None,
        "salary_min": job.salary_min,
        "salary_max": job.salary_max,
        "salary_currency": job.salary_currency,
        "salary_public": job.salary_public,
        "status": job.status,
        "apply_url": job.apply_url,
        "applications_count": job.applications_count,
        "views_count": job.views_count,
        "published_at": job.published_at.isoformat() if job.published_at else None,
        "created_at": job.created_at.isoformat() if job.created_at else "",
        "skills": [
            {
                "id": js.id,
                "is_required": js.is_required,
                "min_years_experience": float(js.min_years_experience) if js.min_years_experience is not None else None,
                "weight": float(js.weight),
                "skill": {
                    "id": js.skill.id,
                    "name": js.skill.name,
                    "category": js.skill.category,
                    "normalized_name": js.skill.normalized_name,
                },
            }
            for js in job.skills
        ],
    }
    return JobResponse(**data)


@router.get("", response_model=JobListResponse)
async def list_jobs(
    current_user: CurrentUser,
    db: DBSession,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
):
    """List all jobs for the current company."""
    repo = JobRepository(db)
    jobs, total = await repo.list(
        company_id=current_user.company_id,
        page=page,
        per_page=per_page,
        status=status,
        search=search,
    )
    pages = math.ceil(total / per_page) if total > 0 else 1
    return JobListResponse(
        items=[_job_response(j) for j in jobs],
        total=total,
        page=page,
        pages=pages,
    )


@router.post("", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def create_job(
    payload: JobCreate,
    current_user: CurrentUser,
    db: DBSession,
):
    """Create a new job posting (saved as draft)."""
    repo = JobRepository(db)

    # Validate skill IDs exist
    for skill_data in payload.skills:
        skill = await repo.get_skill_by_id(skill_data.skill_id)
        if not skill:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Skill {skill_data.skill_id} not found",
            )

    job = await repo.create(
        company_id=current_user.company_id,
        created_by=current_user.id,
        data=payload,
    )
    if not job.apply_url:
        job.apply_url = _build_apply_url(job.id)
        await db.flush()
    return _job_response(job)


@router.get("/{job_id}", response_model=JobResponse)
async def get_job(
    job_id: UUID,
    current_user: CurrentUser,
    db: DBSession,
):
    """Get a specific job by ID."""
    repo = JobRepository(db)
    job = await repo.get_by_id(job_id, current_user.company_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    if not job.apply_url:
        job.apply_url = _build_apply_url(job.id)
        await db.flush()
    return _job_response(job)


@router.patch("/{job_id}", response_model=JobResponse)
async def update_job(
    job_id: UUID,
    payload: JobUpdate,
    current_user: CurrentUser,
    db: DBSession,
):
    """Update a job posting."""
    repo = JobRepository(db)
    job = await repo.get_by_id(job_id, current_user.company_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    if job.status == "closed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot edit a closed job",
        )

    job = await repo.update(job, payload)
    return _job_response(job)


@router.post("/{job_id}/publish", response_model=JobResponse)
async def publish_job(
    job_id: UUID,
    current_user: CurrentUser,
    db: DBSession,
):
    """Publish a draft job (set status to active)."""
    repo = JobRepository(db)
    job = await repo.get_by_id(job_id, current_user.company_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    if job.status not in ("draft", "paused"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot publish a job with status '{job.status}'",
        )

    job = await repo.publish(job)
    if not job.apply_url:
        job.apply_url = _build_apply_url(job.id)
        await db.flush()
    return _job_response(job)


@router.post("/{job_id}/close", response_model=JobResponse)
async def close_job(
    job_id: UUID,
    current_user: CurrentUser,
    db: DBSession,
):
    """Close a job posting."""
    repo = JobRepository(db)
    job = await repo.get_by_id(job_id, current_user.company_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    job = await repo.close(job)
    return _job_response(job)


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_job(
    job_id: UUID,
    current_user: CurrentUser,
    db: DBSession,
):
    """Soft-delete a job posting."""
    repo = JobRepository(db)
    job = await repo.get_by_id(job_id, current_user.company_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    await repo.delete(job)


@router.get("/public/{job_id}")
async def get_public_job(job_id: UUID, db: DBSession):
    """Public job details for external applicants (e.g., LinkedIn apply URL)."""
    result = await db.execute(
        select(Job).where(
            Job.id == job_id,
            Job.deleted_at.is_(None),
            Job.status == "active",
        )
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    job.views_count = (job.views_count or 0) + 1
    if not job.apply_url:
        job.apply_url = _build_apply_url(job.id)
    await db.flush()

    return {
        "id": str(job.id),
        "title": job.title,
        "description": job.description,
        "requirements": job.requirements,
        "responsibilities": job.responsibilities,
        "location": job.location,
        "location_type": job.location_type,
        "employment_type": job.employment_type,
        "seniority_level": job.seniority_level,
        "apply_url": job.apply_url,
        "published_at": job.published_at.isoformat() if job.published_at else None,
    }


@router.post("/public/{job_id}/apply", status_code=status.HTTP_201_CREATED)
async def apply_to_public_job(
    job_id: UUID,
    request: Request,
    db: DBSession,
    file: UploadFile = File(...),
    first_name: Optional[str] = Form(default=None),
    last_name: Optional[str] = Form(default=None),
    email: Optional[str] = Form(default=None),
    phone: Optional[str] = Form(default=None),
):
    """
    Public application endpoint to receive CV directly on SmartHire.
    Intended for LinkedIn external apply flow via apply_url.
    """
    result = await db.execute(
        select(Job).where(
            Job.id == job_id,
            Job.deleted_at.is_(None),
            Job.status == "active",
        )
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    content_type = file.content_type or ""
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File type not allowed. Use PDF or DOCX. Got: {content_type}",
        )

    file_bytes = await file.read()
    if len(file_bytes) > MAX_SIZE_BYTES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File too large. Max size is 10MB.")

    import uuid
    ext = ALLOWED_TYPES[content_type]
    unique_name = f"{uuid.uuid4()}{ext}"
    local_path = str(UPLOAD_DIR / unique_name)
    with open(local_path, "wb") as f:
        f.write(file_bytes)

    cv_repo = CVRepository(db)
    cv = await cv_repo.create_cv(
        company_id=job.company_id,
        uploaded_by=job.created_by,
        filename=unique_name,
        original_filename=file.filename or unique_name,
        file_size=len(file_bytes),
        file_type=content_type,
        local_path=local_path,
    )

    parsed = parse_cv(file_bytes, content_type)
    profile_image_bytes = extract_profile_image(file_bytes, content_type)
    if profile_image_bytes:
        image_name = f"{uuid.uuid4()}.jpg"
        image_path = PHOTO_DIR / image_name
        with open(image_path, "wb") as imgf:
            imgf.write(profile_image_bytes)
        parsed["profile_image_url"] = f"{str(request.base_url).rstrip('/')}/uploads/cv_photos/{image_name}"

    # Override parser values with explicit form values when provided.
    if first_name:
        parsed["first_name"] = first_name.strip()
    if last_name:
        parsed["last_name"] = last_name.strip()
    if email:
        parsed["email"] = email.strip().lower()
    if phone:
        parsed["phone"] = phone.strip()

    error = parsed.get("error") if not parsed.get("first_name") else None
    await cv_repo.update_cv_parsed(cv, parsed_data=parsed, error=error)

    candidate = None
    if not error:
        candidate = await cv_repo.create_candidate(company_id=job.company_id, cv_id=cv.id, parsed=parsed)
        job.applications_count = (job.applications_count or 0) + 1
        await db.flush()

    return {
        "ok": True,
        "job_id": str(job.id),
        "candidate_id": str(candidate.id) if candidate else None,
        "message": "Application received successfully",
    }
