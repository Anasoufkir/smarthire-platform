"""Job Repository - Database operations for Job model"""

from typing import Optional, List
from uuid import UUID
from datetime import datetime, timezone
from sqlalchemy import select, func, or_
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.job import Job, JobSkill
from app.models.skill import Skill
from app.schemas.job import JobCreate, JobUpdate


class JobRepository:

    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, job_id: UUID, company_id: UUID) -> Optional[Job]:
        result = await self.db.execute(
            select(Job)
            .options(selectinload(Job.skills).selectinload(JobSkill.skill))
            .where(Job.id == job_id, Job.company_id == company_id, Job.deleted_at.is_(None))
        )
        return result.scalar_one_or_none()

    async def list(
        self,
        company_id: UUID,
        page: int = 1,
        per_page: int = 20,
        status: Optional[str] = None,
        search: Optional[str] = None,
    ) -> tuple[List[Job], int]:
        query = (
            select(Job)
            .options(selectinload(Job.skills).selectinload(JobSkill.skill))
            .where(Job.company_id == company_id, Job.deleted_at.is_(None))
        )
        if status:
            query = query.where(Job.status == status)
        if search:
            query = query.where(
                or_(
                    Job.title.ilike(f"%{search}%"),
                    Job.description.ilike(f"%{search}%"),
                )
            )

        count_query = select(func.count()).select_from(query.subquery())
        total_result = await self.db.execute(count_query)
        total = total_result.scalar_one()

        query = query.order_by(Job.created_at.desc())
        query = query.offset((page - 1) * per_page).limit(per_page)
        result = await self.db.execute(query)
        jobs = list(result.scalars().all())

        return jobs, total

    async def create(self, company_id: UUID, created_by: UUID, data: JobCreate) -> Job:
        job = Job(
            company_id=company_id,
            created_by=created_by,
            title=data.title,
            description=data.description,
            requirements=data.requirements,
            responsibilities=data.responsibilities,
            location=data.location,
            location_type=data.location_type,
            employment_type=data.employment_type,
            seniority_level=data.seniority_level,
            min_experience_years=data.min_experience_years,
            max_experience_years=data.max_experience_years,
            salary_min=data.salary_min,
            salary_max=data.salary_max,
            salary_currency=data.salary_currency,
            salary_public=data.salary_public,
            status="draft",
        )
        self.db.add(job)
        await self.db.flush()

        # Add skills
        for skill_data in data.skills:
            job_skill = JobSkill(
                job_id=job.id,
                skill_id=skill_data.skill_id,
                is_required=skill_data.is_required,
                min_years_experience=skill_data.min_years_experience,
                weight=skill_data.weight,
            )
            self.db.add(job_skill)

        await self.db.flush()

        # Reload with relationships
        await self.db.refresh(job)
        result = await self.db.execute(
            select(Job)
            .options(selectinload(Job.skills).selectinload(JobSkill.skill))
            .where(Job.id == job.id)
        )
        return result.scalar_one()

    async def update(self, job: Job, data: JobUpdate) -> Job:
        update_data = data.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(job, field, value)

        # Auto-set published_at when status changes to active
        if data.status == "active" and job.published_at is None:
            job.published_at = datetime.now(timezone.utc)

        await self.db.flush()

        result = await self.db.execute(
            select(Job)
            .options(selectinload(Job.skills).selectinload(JobSkill.skill))
            .where(Job.id == job.id)
        )
        return result.scalar_one()

    async def delete(self, job: Job) -> None:
        """Soft delete"""
        job.deleted_at = datetime.now(timezone.utc)
        await self.db.flush()

    async def publish(self, job: Job) -> Job:
        job.status = "active"
        if job.published_at is None:
            job.published_at = datetime.now(timezone.utc)
        await self.db.flush()
        result = await self.db.execute(
            select(Job)
            .options(selectinload(Job.skills).selectinload(JobSkill.skill))
            .where(Job.id == job.id)
        )
        return result.scalar_one()

    async def close(self, job: Job) -> Job:
        job.status = "closed"
        await self.db.flush()
        result = await self.db.execute(
            select(Job)
            .options(selectinload(Job.skills).selectinload(JobSkill.skill))
            .where(Job.id == job.id)
        )
        return result.scalar_one()

    async def get_skill_by_id(self, skill_id: UUID) -> Optional[Skill]:
        result = await self.db.execute(select(Skill).where(Skill.id == skill_id))
        return result.scalar_one_or_none()
