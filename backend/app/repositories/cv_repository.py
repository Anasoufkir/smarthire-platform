"""CV & Candidate Repository"""

import math
import re
from typing import Optional, List
from uuid import UUID
from datetime import datetime, timezone
from sqlalchemy import select, func, or_
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.cv import CV
from app.models.candidate import Candidate
from app.models.skill import CandidateSkill, Skill


class CVRepository:

    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_cv(
        self,
        company_id: UUID,
        uploaded_by: UUID,
        filename: str,
        original_filename: str,
        file_size: int,
        file_type: str,
        local_path: str,
    ) -> CV:
        cv = CV(
            company_id=company_id,
            uploaded_by=uploaded_by,
            filename=filename,
            original_filename=original_filename,
            s3_bucket="local",
            s3_key=local_path,
            file_size=file_size,
            file_type=file_type,
            status="uploaded",
        )
        self.db.add(cv)
        await self.db.flush()
        return cv

    async def update_cv_parsed(self, cv: CV, parsed_data: dict, error: Optional[str] = None) -> CV:
        if error:
            cv.status = "failed"
            cv.parsing_error = error
        else:
            cv.status = "parsed"
            cv.parsed_data = parsed_data
            cv.parsed_at = datetime.now(timezone.utc)
        await self.db.flush()
        return cv

    async def create_candidate(
        self,
        company_id: UUID,
        cv_id: UUID,
        parsed: dict,
    ) -> Candidate:
        years_exp = parsed.get("years_experience")
        if years_exp is not None:
            years_exp = min(float(years_exp), 50.0)

        candidate = Candidate(
            company_id=company_id,
            cv_id=cv_id,
            first_name=parsed.get("first_name", "Unknown"),
            last_name=parsed.get("last_name", "Unknown"),
            email=parsed.get("email"),
            phone=parsed.get("phone"),
            location=parsed.get("location"),
            linkedin_url=parsed.get("linkedin_url"),
            github_url=parsed.get("github_url"),
            current_title=parsed.get("current_title"),
            current_company=parsed.get("current_company"),
            years_experience=years_exp,
            education_level=parsed.get("education_level"),
        )
        self.db.add(candidate)
        await self.db.flush()

        # Persist parsed skills into normalized Skill + CandidateSkill tables
        parsed_skills = parsed.get("skills") or []
        for skill_item in parsed_skills:
            if isinstance(skill_item, str):
                clean_name = skill_item.strip()
                years_exp_skill: Optional[float] = None
            elif isinstance(skill_item, dict):
                clean_name = str(skill_item.get("name") or "").strip()
                raw_years = skill_item.get("years_experience")
                try:
                    years_exp_skill = float(raw_years) if raw_years is not None else None
                except (TypeError, ValueError):
                    years_exp_skill = None
            else:
                continue

            if not clean_name:
                continue
            normalized_name = self._normalize_skill(clean_name)
            if not normalized_name:
                continue

            skill = await self._get_or_create_skill(clean_name, normalized_name)
            await self._attach_candidate_skill(
                candidate_id=candidate.id,
                skill_id=skill.id,
                years_experience=years_exp_skill,
            )

        await self.db.flush()
        return candidate

    @staticmethod
    def _normalize_skill(value: str) -> str:
        return re.sub(r"\s+", " ", value.lower().strip())

    async def _get_or_create_skill(self, display_name: str, normalized_name: str) -> Skill:
        result = await self.db.execute(
            select(Skill).where(Skill.normalized_name == normalized_name).limit(1)
        )
        skill = result.scalar_one_or_none()
        if skill:
            return skill

        skill = Skill(
            name=display_name.strip(),
            normalized_name=normalized_name,
            category=None,
            is_approved=True,
            usage_count=0,
        )
        self.db.add(skill)
        await self.db.flush()
        return skill

    async def _attach_candidate_skill(
        self,
        candidate_id: UUID,
        skill_id: UUID,
        years_experience: Optional[float] = None,
    ) -> CandidateSkill:
        result = await self.db.execute(
            select(CandidateSkill).where(
                CandidateSkill.candidate_id == candidate_id,
                CandidateSkill.skill_id == skill_id,
            ).limit(1)
        )
        existing = result.scalar_one_or_none()
        if existing:
            return existing

        candidate_skill = CandidateSkill(
            candidate_id=candidate_id,
            skill_id=skill_id,
            proficiency_level=None,
            years_experience=years_experience,
            is_primary=False,
            source="cv_parser",
        )
        self.db.add(candidate_skill)
        return candidate_skill

    async def get_cv_by_id(self, cv_id: UUID, company_id: UUID) -> Optional[CV]:
        result = await self.db.execute(
            select(CV).where(CV.id == cv_id, CV.company_id == company_id)
        )
        return result.scalar_one_or_none()

    async def list_cvs(self, company_id: UUID, page: int = 1, per_page: int = 20) -> tuple[List[CV], int]:
        query = select(CV).where(CV.company_id == company_id).order_by(CV.created_at.desc())
        count = await self.db.scalar(select(func.count()).select_from(query.subquery()))
        items = list((await self.db.execute(
            query.offset((page - 1) * per_page).limit(per_page)
        )).scalars().all())
        return items, count or 0


class CandidateRepository:

    def __init__(self, db: AsyncSession):
        self.db = db

    async def list(
        self,
        company_id: UUID,
        page: int = 1,
        per_page: int = 20,
        search: Optional[str] = None,
    ) -> tuple[List[Candidate], int]:
        query = (
            select(Candidate)
            .options(
                selectinload(Candidate.cv),
                selectinload(Candidate.skills).selectinload(CandidateSkill.skill),
            )
            .where(Candidate.company_id == company_id)
        )
        if search:
            query = query.where(
                or_(
                    Candidate.first_name.ilike(f"%{search}%"),
                    Candidate.last_name.ilike(f"%{search}%"),
                    Candidate.email.ilike(f"%{search}%"),
                    Candidate.current_title.ilike(f"%{search}%"),
                )
            )
        count = await self.db.scalar(select(func.count()).select_from(query.subquery()))
        items = list((await self.db.execute(
            query.order_by(Candidate.created_at.desc())
                 .offset((page - 1) * per_page)
                 .limit(per_page)
        )).scalars().all())
        return items, count or 0

    async def get_by_id(self, candidate_id: UUID, company_id: UUID) -> Optional[Candidate]:
        result = await self.db.execute(
            select(Candidate)
            .options(
                selectinload(Candidate.cv),
                selectinload(Candidate.skills).selectinload(CandidateSkill.skill),
            )
            .where(Candidate.id == candidate_id, Candidate.company_id == company_id)
        )
        return result.scalar_one_or_none()
