"""
Matching Service - Core Business Logic
Algorithme de matching candidat-job
"""

from typing import List, Dict, Optional
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import logging

from app.models import Candidate, Job, Match, CandidateSkill, JobSkill
from app.core.exceptions import NotFoundException


logger = logging.getLogger(__name__)


class MatchingService:
    """Service pour calculer les scores de matching"""

    # Poids des composantes du score
    WEIGHT_SKILLS = 0.60
    WEIGHT_EXPERIENCE = 0.30
    WEIGHT_ATS = 0.10

    # Poids interne skills
    WEIGHT_REQUIRED_SKILLS = 0.80
    WEIGHT_NICE_TO_HAVE_SKILLS = 0.20

    # Pénalités
    EXPERIENCE_GAP_PENALTY = 10
    MAX_EXPERIENCE_GAP = 10

    def __init__(self, db: AsyncSession):
        self.db = db

    async def compute_match_score(
        self,
        candidate_id: UUID,
        job_id: UUID
    ) -> Dict:
        """
        Calcule le score de matching entre un candidat et un job

        Returns:
            {
                'match_score': float (0-100),
                'skills_match_score': float,
                'experience_match_score': float,
                'ats_match_score': float,
                'matched_skills_ids': List[UUID],
                'missing_skills_ids': List[UUID],
                'matched_skills_count': int,
                'required_skills_count': int
            }
        """
        # Load candidate avec skills
        candidate = await self._get_candidate_with_skills(candidate_id)
        if not candidate:
            raise NotFoundException(f"Candidate {candidate_id}")

        # Load job avec skills
        job = await self._get_job_with_skills(job_id)
        if not job:
            raise NotFoundException(f"Job {job_id}")

        # 1. Calcul Skills Match Score
        skills_result = self._compute_skills_match(candidate, job)

        # 2. Calcul Experience Match Score
        experience_score = self._compute_experience_match(candidate, job)

        # 3. ATS Score (déjà calculé)
        ats_score = float(candidate.ats_score) if candidate.ats_score else 0.0

        # 4. Score final pondéré
        final_score = (
            self.WEIGHT_SKILLS * skills_result['skills_score'] +
            self.WEIGHT_EXPERIENCE * experience_score +
            self.WEIGHT_ATS * ats_score
        )

        return {
            'match_score': round(final_score, 2),
            'skills_match_score': round(skills_result['skills_score'], 2),
            'experience_match_score': round(experience_score, 2),
            'ats_match_score': round(ats_score, 2),
            'matched_skills_ids': skills_result['matched_skills_ids'],
            'missing_skills_ids': skills_result['missing_skills_ids'],
            'matched_skills_count': skills_result['matched_count'],
            'required_skills_count': skills_result['required_count']
        }

    def _compute_skills_match(
        self,
        candidate: Candidate,
        job: Job
    ) -> Dict:
        """Calcule le score de matching des compétences"""

        # Extract skill IDs
        candidate_skill_ids = {cs.skill_id for cs in candidate.skills}

        # Séparer required vs nice-to-have
        required_skills = [js for js in job.skills if js.is_required]
        nice_to_have_skills = [js for js in job.skills if not js.is_required]

        # 1. Required Skills Score (weighted)
        if required_skills:
            total_required_weight = sum(js.weight for js in required_skills)
            matched_required_weight = sum(
                js.weight for js in required_skills
                if js.skill_id in candidate_skill_ids
            )
            required_score = (matched_required_weight / total_required_weight) * 100
        else:
            required_score = 100  # No requirements = perfect match

        # 2. Nice-to-Have Skills Score
        if nice_to_have_skills:
            total_nice_weight = sum(js.weight for js in nice_to_have_skills)
            matched_nice_weight = sum(
                js.weight for js in nice_to_have_skills
                if js.skill_id in candidate_skill_ids
            )
            nice_ratio = matched_nice_weight / total_nice_weight
            nice_score_raw = nice_ratio * 100

            # Bonus factor (reward having some nice-to-have)
            bonus_factor = min(1.0, 0.5 + nice_ratio * 0.5)
            nice_score = nice_score_raw * bonus_factor
        else:
            nice_score = 0

        # 3. Combined Skills Score
        skills_score = (
            self.WEIGHT_REQUIRED_SKILLS * required_score +
            self.WEIGHT_NICE_TO_HAVE_SKILLS * nice_score
        )

        # 4. Track matched/missing skills
        all_job_skill_ids = {js.skill_id for js in job.skills}
        matched_skills_ids = list(candidate_skill_ids & all_job_skill_ids)
        missing_skills_ids = list(all_job_skill_ids - candidate_skill_ids)

        return {
            'skills_score': skills_score,
            'matched_skills_ids': matched_skills_ids,
            'missing_skills_ids': missing_skills_ids,
            'matched_count': len(matched_skills_ids),
            'required_count': len(required_skills)
        }

    def _compute_experience_match(
        self,
        candidate: Candidate,
        job: Job
    ) -> float:
        """Calcule le score de matching d'expérience"""

        candidate_exp = float(candidate.years_experience) if candidate.years_experience else 0.0
        job_min_exp = float(job.min_experience_years) if job.min_experience_years else 0.0
        job_max_exp = float(job.max_experience_years) if job.max_experience_years else None

        # Cas 1: Candidat au-dessus du minimum requis
        if candidate_exp >= job_min_exp:
            # Check si over-qualified
            if job_max_exp and candidate_exp > job_max_exp:
                over_qualified_gap = candidate_exp - job_max_exp
                if over_qualified_gap > 5:
                    # Léger penalty pour over-qualification
                    return max(50, 100 - over_qualified_gap * 5)
            return 100.0  # Perfect match

        # Cas 2: Candidat en dessous du minimum (under-qualified)
        gap = job_min_exp - candidate_exp

        if gap > self.MAX_EXPERIENCE_GAP:
            return 0.0  # Trop junior

        penalty = gap * self.EXPERIENCE_GAP_PENALTY
        score = max(0, 100 - penalty)

        return float(score)

    async def compute_matches_for_candidate(
        self,
        candidate_id: UUID,
        min_score: float = 50.0,
        limit: int = 50
    ) -> List[Match]:
        """
        Calcule tous les matches pour un candidat
        Contre tous les jobs actifs de sa company
        """
        candidate = await self._get_candidate_with_skills(candidate_id)
        if not candidate:
            raise NotFoundException(f"Candidate {candidate_id}")

        # Get active jobs de la company
        active_jobs = await self._get_active_jobs_by_company(candidate.company_id)

        matches = []

        for job in active_jobs:
            try:
                score_data = await self.compute_match_score(candidate_id, job.id)

                if score_data['match_score'] >= min_score:
                    # Create ou update match
                    match = await self._upsert_match(
                        candidate_id=candidate_id,
                        job_id=job.id,
                        score_data=score_data
                    )
                    matches.append(match)

                    logger.info(
                        f"Match created: Candidate {candidate_id} <> Job {job.id} "
                        f"= {score_data['match_score']}"
                    )

            except Exception as e:
                logger.error(f"Error computing match for job {job.id}: {e}")
                continue

        # Sort by score DESC et limiter
        matches.sort(key=lambda m: m.match_score, reverse=True)
        return matches[:limit]

    async def compute_matches_for_job(
        self,
        job_id: UUID,
        min_score: float = 50.0,
        limit: int = 50
    ) -> List[Match]:
        """Calcule tous les matches pour un job"""
        job = await self._get_job_with_skills(job_id)
        if not job:
            raise NotFoundException(f"Job {job_id}")

        # Get all candidates de la company
        candidates = await self._get_candidates_by_company(job.company_id)

        matches = []

        for candidate in candidates:
            try:
                score_data = await self.compute_match_score(candidate.id, job_id)

                if score_data['match_score'] >= min_score:
                    match = await self._upsert_match(
                        candidate_id=candidate.id,
                        job_id=job_id,
                        score_data=score_data
                    )
                    matches.append(match)

            except Exception as e:
                logger.error(f"Error computing match for candidate {candidate.id}: {e}")
                continue

        matches.sort(key=lambda m: m.match_score, reverse=True)
        return matches[:limit]

    # ============================================
    # HELPER METHODS
    # ============================================

    async def _get_candidate_with_skills(self, candidate_id: UUID) -> Optional[Candidate]:
        """Get candidate avec ses skills"""
        result = await self.db.execute(
            select(Candidate)
            .where(Candidate.id == candidate_id)
        )
        candidate = result.scalar_one_or_none()

        if candidate:
            # Load skills relationship
            await self.db.refresh(candidate, ['skills'])

        return candidate

    async def _get_job_with_skills(self, job_id: UUID) -> Optional[Job]:
        """Get job avec ses skills"""
        result = await self.db.execute(
            select(Job)
            .where(Job.id == job_id)
        )
        job = result.scalar_one_or_none()

        if job:
            # Load skills relationship
            await self.db.refresh(job, ['skills'])

        return job

    async def _get_active_jobs_by_company(self, company_id: UUID) -> List[Job]:
        """Get active jobs pour une company"""
        result = await self.db.execute(
            select(Job)
            .where(Job.company_id == company_id)
            .where(Job.status == 'active')
        )
        jobs = result.scalars().all()

        # Load skills for each job
        for job in jobs:
            await self.db.refresh(job, ['skills'])

        return list(jobs)

    async def _get_candidates_by_company(self, company_id: UUID) -> List[Candidate]:
        """Get all candidates pour une company"""
        result = await self.db.execute(
            select(Candidate)
            .where(Candidate.company_id == company_id)
        )
        candidates = result.scalars().all()

        # Load skills for each candidate
        for candidate in candidates:
            await self.db.refresh(candidate, ['skills'])

        return list(candidates)

    async def _upsert_match(
        self,
        candidate_id: UUID,
        job_id: UUID,
        score_data: Dict
    ) -> Match:
        """Create ou update un match"""
        # Check if match exists
        result = await self.db.execute(
            select(Match)
            .where(Match.candidate_id == candidate_id)
            .where(Match.job_id == job_id)
        )
        match = result.scalar_one_or_none()

        if match:
            # Update existing match
            match.match_score = score_data['match_score']
            match.skills_match_score = score_data['skills_match_score']
            match.experience_match_score = score_data['experience_match_score']
            match.ats_match_score = score_data['ats_match_score']
            match.matched_skills_ids = score_data['matched_skills_ids']
            match.missing_skills_ids = score_data['missing_skills_ids']
            match.matched_skills_count = score_data['matched_skills_count']
            match.required_skills_count = score_data['required_skills_count']
        else:
            # Create new match
            match = Match(
                candidate_id=candidate_id,
                job_id=job_id,
                match_score=score_data['match_score'],
                skills_match_score=score_data['skills_match_score'],
                experience_match_score=score_data['experience_match_score'],
                ats_match_score=score_data['ats_match_score'],
                matched_skills_ids=score_data['matched_skills_ids'],
                missing_skills_ids=score_data['missing_skills_ids'],
                matched_skills_count=score_data['matched_skills_count'],
                required_skills_count=score_data['required_skills_count']
            )
            self.db.add(match)

        await self.db.commit()
        await self.db.refresh(match)

        return match
