"""Match Repository - DB operations for candidate-job matching."""

import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy import select, delete, func
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.match import Match
from app.models.candidate import Candidate
from app.models.job import Job, JobSkill
from app.models.skill import CandidateSkill, Skill
from app.services.matching import compute_match

logger = logging.getLogger(__name__)


class MatchRepository:

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # Run matching for a job against all candidates in the same company
    # ------------------------------------------------------------------

    async def run_matching_for_job(self, job_id: UUID, company_id: UUID) -> list[Match]:
        """
        (Re)compute match scores for every candidate in the company
        against the given job.  Upserts existing Match rows.
        Returns the list of Match objects sorted by score desc.
        """
        # Load job with its skills
        job_result = await self.db.execute(
            select(Job)
            .where(Job.id == job_id, Job.company_id == company_id, Job.deleted_at.is_(None))
            .options(selectinload(Job.skills).selectinload(JobSkill.skill))
        )
        job = job_result.scalar_one_or_none()
        if not job:
            raise ValueError("Job not found")

        # Load all candidates for the company with their skills
        cand_result = await self.db.execute(
            select(Candidate)
            .where(Candidate.company_id == company_id)
            .options(
                selectinload(Candidate.skills).selectinload(CandidateSkill.skill),
                selectinload(Candidate.cv),
            )
        )
        candidates = cand_result.scalars().all()

        # Prepare job skill data
        job_required_skills = [
            js.skill.name for js in job.skills if js.is_required
        ]
        job_optional_skills = [
            js.skill.name for js in job.skills if not js.is_required
        ]
        job_text = " ".join(filter(None, [job.title, job.description, job.requirements or ""]))

        matches = []
        for candidate in candidates:
            cand_skill_names = [cs.skill.name for cs in candidate.skills]
            parsed_data = (candidate.cv.parsed_data or {}) if getattr(candidate, "cv", None) else {}
            candidate_certifications = []
            for cert in parsed_data.get("certifications", []):
                if isinstance(cert, str):
                    candidate_certifications.append(cert)
                elif isinstance(cert, dict):
                    name = cert.get("name")
                    if name:
                        candidate_certifications.append(str(name))

            scores = compute_match(
                candidate_skill_names=cand_skill_names,
                candidate_years_experience=(
                    float(candidate.years_experience) if candidate.years_experience is not None else None
                ),
                candidate_education_level=candidate.education_level,
                candidate_certifications=candidate_certifications,
                job_required_skill_names=job_required_skills,
                job_optional_skill_names=job_optional_skills,
                job_min_experience_years=(
                    float(job.min_experience_years) if job.min_experience_years is not None else None
                ),
                job_max_experience_years=(
                    float(job.max_experience_years) if job.max_experience_years is not None else None
                ),
                job_seniority_level=job.seniority_level,
                job_description_text=job_text,
            )

            # Build matched/missing skill ID lists (by name lookup)
            matched_ids = [
                str(js.skill_id) for js in job.skills
                if js.skill.name in scores["matched_skills"]
            ]
            missing_ids = [
                str(js.skill_id) for js in job.skills
                if js.skill.name in scores["missing_skills"]
            ]

            # Upsert: check for existing match
            existing_result = await self.db.execute(
                select(Match).where(
                    Match.candidate_id == candidate.id,
                    Match.job_id == job_id,
                )
            )
            match = existing_result.scalar_one_or_none()

            if match:
                match.match_score = scores["match_score"]
                match.skills_match_score = scores["skills_match_score"]
                match.experience_match_score = scores["experience_match_score"]
                match.ats_match_score = scores["ats_match_score"]
                match.matched_skills_ids = matched_ids
                match.missing_skills_ids = missing_ids
                match.matched_skills_count = len(matched_ids)
                match.required_skills_count = len(job_required_skills)
                # Keep existing status unless it was pending
                if match.status == "pending":
                    match.status = "pending"
            else:
                match = Match(
                    candidate_id=candidate.id,
                    job_id=job_id,
                    match_score=scores["match_score"],
                    skills_match_score=scores["skills_match_score"],
                    experience_match_score=scores["experience_match_score"],
                    ats_match_score=scores["ats_match_score"],
                    matched_skills_ids=matched_ids,
                    missing_skills_ids=missing_ids,
                    matched_skills_count=len(matched_ids),
                    required_skills_count=len(job_required_skills),
                    status="pending",
                )
                self.db.add(match)

            matches.append(match)

        await self.db.commit()

        # Return sorted by score
        matches.sort(key=lambda m: float(m.match_score), reverse=True)
        return matches

    # ------------------------------------------------------------------
    # List matches for a job (with candidate/job eager loaded)
    # ------------------------------------------------------------------

    async def get_matches_for_job(
        self,
        job_id: UUID,
        company_id: UUID,
        status: Optional[str] = None,
        page: int = 1,
        per_page: int = 20,
    ) -> tuple[list[Match], int]:
        q = (
            select(Match)
            .join(Match.candidate)
            .where(
                Match.job_id == job_id,
                Candidate.company_id == company_id,
            )
            .options(
                selectinload(Match.candidate).selectinload(Candidate.skills).selectinload(CandidateSkill.skill),
                selectinload(Match.candidate).selectinload(Candidate.cv),
                selectinload(Match.job).selectinload(Job.skills).selectinload(JobSkill.skill),
            )
            .order_by(Match.match_score.desc())
        )
        if status:
            q = q.where(Match.status == status)

        total_result = await self.db.execute(select(func.count()).select_from(q.subquery()))
        total = total_result.scalar_one()

        offset = (page - 1) * per_page
        result = await self.db.execute(q.offset(offset).limit(per_page))
        return result.scalars().all(), total

    # ------------------------------------------------------------------
    # List matches for a candidate
    # ------------------------------------------------------------------

    async def get_matches_for_candidate(
        self,
        candidate_id: UUID,
        company_id: UUID,
        page: int = 1,
        per_page: int = 20,
    ) -> tuple[list[Match], int]:
        q = (
            select(Match)
            .join(Match.candidate)
            .where(
                Match.candidate_id == candidate_id,
                Candidate.company_id == company_id,
            )
            .options(
                selectinload(Match.job).selectinload(Job.skills).selectinload(JobSkill.skill),
            )
            .order_by(Match.match_score.desc())
        )

        total_result = await self.db.execute(select(func.count()).select_from(q.subquery()))
        total = total_result.scalar_one()

        offset = (page - 1) * per_page
        result = await self.db.execute(q.offset(offset).limit(per_page))
        return result.scalars().all(), total

    # ------------------------------------------------------------------
    # Get single match
    # ------------------------------------------------------------------

    async def get_match_by_id(self, match_id: UUID, company_id: UUID) -> Optional[Match]:
        result = await self.db.execute(
            select(Match)
            .join(Match.candidate)
            .where(
                Match.id == match_id,
                Candidate.company_id == company_id,
            )
            .options(
                selectinload(Match.candidate).selectinload(Candidate.skills).selectinload(CandidateSkill.skill),
                selectinload(Match.job),
            )
        )
        return result.scalar_one_or_none()

    # ------------------------------------------------------------------
    # Update match status / notes
    # ------------------------------------------------------------------

    async def update_match(
        self,
        match_id: UUID,
        company_id: UUID,
        reviewer_id: UUID,
        status: Optional[str] = None,
        recruiter_notes: Optional[str] = None,
    ) -> Optional[Match]:
        match = await self.get_match_by_id(match_id, company_id)
        if not match:
            return None

        if status is not None:
            match.status = status
        if recruiter_notes is not None:
            match.recruiter_notes = recruiter_notes

        match.reviewed_by = reviewer_id
        match.reviewed_at = datetime.now(timezone.utc)

        await self.db.commit()
        await self.db.refresh(match)
        return match
