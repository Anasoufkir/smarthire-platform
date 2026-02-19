"""Matching Endpoints"""

import math
import uuid
from typing import Optional
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel

from app.api.v1.dependencies import CurrentUser, DBSession
from app.repositories.match_repository import MatchRepository

router = APIRouter(tags=["Matching"])

VALID_STATUSES = {"pending", "shortlisted", "rejected", "hired"}


# ----------------------------------------
# Response helpers
# ----------------------------------------

def _candidate_brief(c) -> dict:
    parsed = (c.cv.parsed_data or {}) if getattr(c, "cv", None) else {}
    certs = parsed.get("certifications", [])
    return {
        "id": str(c.id),
        "first_name": c.first_name,
        "last_name": c.last_name,
        "email": c.email,
        "current_title": c.current_title,
        "years_experience": float(c.years_experience) if c.years_experience is not None else None,
        "education_level": c.education_level,
        "skills": [
            {
                "name": cs.skill.name,
                "years_experience": float(cs.years_experience) if cs.years_experience is not None else None,
            }
            for cs in c.skills
        ],
        "certifications": certs if isinstance(certs, list) else [],
    }


def _job_brief(j) -> dict:
    required_skills = []
    if hasattr(j, "skills") and j.skills:
        required_skills = [
            {
                "name": js.skill.name,
                "is_required": js.is_required,
                "min_years_experience": float(js.min_years_experience) if js.min_years_experience is not None else None,
                "weight": float(js.weight),
            }
            for js in j.skills
        ]
    return {
        "id": str(j.id),
        "title": j.title,
        "location": j.location,
        "employment_type": j.employment_type,
        "seniority_level": j.seniority_level,
        "min_experience_years": float(j.min_experience_years) if j.min_experience_years is not None else None,
        "required_skills": required_skills,
    }


def _match_response(m, include_candidate=True, include_job=False) -> dict:
    result = {
        "id": str(m.id),
        "match_score": float(m.match_score),
        "skills_match_score": float(m.skills_match_score) if m.skills_match_score is not None else None,
        "experience_match_score": float(m.experience_match_score) if m.experience_match_score is not None else None,
        "ats_match_score": float(m.ats_match_score) if m.ats_match_score is not None else None,
        "matched_skills_count": m.matched_skills_count,
        "required_skills_count": m.required_skills_count,
        "matched_skills": m.matched_skills_ids or [],
        "missing_skills": m.missing_skills_ids or [],
        "status": m.status,
        "recruiter_notes": m.recruiter_notes,
        "reviewed_at": m.reviewed_at.isoformat() if m.reviewed_at else None,
        "created_at": m.created_at.isoformat() if m.created_at else "",
    }
    if include_candidate and hasattr(m, "candidate") and m.candidate:
        result["candidate"] = _candidate_brief(m.candidate)
    if include_job and hasattr(m, "job") and m.job:
        result["job"] = _job_brief(m.job)
    return result


# ----------------------------------------
# Schemas
# ----------------------------------------

class MatchUpdateRequest(BaseModel):
    status: Optional[str] = None
    recruiter_notes: Optional[str] = None


# ----------------------------------------
# Endpoints
# ----------------------------------------

@router.post("/jobs/{job_id}/run-matching", status_code=status.HTTP_200_OK)
async def run_matching(job_id: str, current_user: CurrentUser, db: DBSession):
    """
    Trigger (re)computation of match scores for all candidates against a job.
    Idempotent — safe to call multiple times.
    """
    repo = MatchRepository(db)
    try:
        matches = await repo.run_matching_for_job(
            uuid.UUID(job_id), current_user.company_id
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

    return {
        "message": f"Matching complete — {len(matches)} candidate(s) evaluated",
        "total_matched": len(matches),
        "top_score": float(matches[0].match_score) if matches else 0.0,
    }


@router.get("/jobs/{job_id}/matches")
async def list_job_matches(
    job_id: str,
    current_user: CurrentUser,
    db: DBSession,
    status_filter: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
):
    """List all candidate matches for a job, ranked by score."""
    if status_filter and status_filter not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Use: {', '.join(VALID_STATUSES)}")

    repo = MatchRepository(db)
    matches, total = await repo.get_matches_for_job(
        uuid.UUID(job_id),
        current_user.company_id,
        status=status_filter,
        page=page,
        per_page=per_page,
    )
    pages = math.ceil(total / per_page) if total > 0 else 1
    return {
        "items": [_match_response(m, include_candidate=True, include_job=True) for m in matches],
        "total": total,
        "page": page,
        "pages": pages,
    }


@router.get("/candidates/{candidate_id}/matches")
async def list_candidate_matches(
    candidate_id: str,
    current_user: CurrentUser,
    db: DBSession,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
):
    """List all job matches for a candidate."""
    repo = MatchRepository(db)
    matches, total = await repo.get_matches_for_candidate(
        uuid.UUID(candidate_id),
        current_user.company_id,
        page=page,
        per_page=per_page,
    )
    pages = math.ceil(total / per_page) if total > 0 else 1
    return {
        "items": [_match_response(m, include_candidate=False, include_job=True) for m in matches],
        "total": total,
        "page": page,
        "pages": pages,
    }


@router.patch("/matches/{match_id}", status_code=status.HTTP_200_OK)
async def update_match(
    match_id: str,
    body: MatchUpdateRequest,
    current_user: CurrentUser,
    db: DBSession,
):
    """Update a match's status (shortlisted/rejected/hired) and/or recruiter notes."""
    if body.status and body.status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Use: {', '.join(VALID_STATUSES)}")

    repo = MatchRepository(db)
    match = await repo.update_match(
        uuid.UUID(match_id),
        current_user.company_id,
        reviewer_id=current_user.id,
        status=body.status,
        recruiter_notes=body.recruiter_notes,
    )
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")

    return _match_response(match, include_candidate=True)
