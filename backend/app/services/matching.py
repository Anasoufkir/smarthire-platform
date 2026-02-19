"""
Matching Service - Scores candidates against job requirements.

Algorithm:
  - Skills score   (60%): intersection of candidate skills vs job required skills
  - Experience score (30%): candidate years_experience vs job min_experience_years
  - Education score  (10%): candidate education_level vs seniority_level heuristic

If the job has no skills attached, falls back to keyword matching
between job description/requirements text and candidate skill names.
"""

import re
import logging
from typing import Optional

logger = logging.getLogger(__name__)

# Education level → numeric weight
_EDU_RANK = {
    "associate": 1,
    "bachelor": 2,
    "master": 3,
    "phd": 4,
}

# Seniority → minimum education expectation (soft)
_SENIORITY_EDU = {
    "intern": 0,
    "junior": 1,
    "mid": 2,
    "senior": 2,
    "lead": 2,
    "principal": 3,
    "staff": 3,
}


def _normalize(name: str) -> str:
    """Lowercase, strip, collapse whitespace."""
    return re.sub(r"\s+", " ", name.strip().lower())


def _skills_score_structured(
    candidate_skill_names: list[str],
    job_required_names: list[str],
    job_optional_names: list[str],
) -> tuple[float, list[str], list[str]]:
    """
    Compare candidate skills vs job skills using normalized names.
    Returns (score 0-100, matched_required, missing_required).
    """
    cand_set = {_normalize(s) for s in candidate_skill_names}
    req_set = {_normalize(s) for s in job_required_names}
    opt_set = {_normalize(s) for s in job_optional_names}

    if not req_set and not opt_set:
        return 0.0, [], []

    matched_required = [s for s in job_required_names if _normalize(s) in cand_set]
    missing_required = [s for s in job_required_names if _normalize(s) not in cand_set]
    matched_optional = [s for s in job_optional_names if _normalize(s) in cand_set]

    # Score: required carries 80%, optional carries 20%
    if req_set:
        req_score = len(matched_required) / len(req_set) * 80
    else:
        req_score = 80.0  # no required skills → full score on required part

    if opt_set:
        opt_score = len(matched_optional) / len(opt_set) * 20
    else:
        opt_score = 20.0

    return min(req_score + opt_score, 100.0), matched_required, missing_required


def _skills_score_text(
    candidate_skill_names: list[str],
    job_text: str,
) -> tuple[float, list[str], list[str]]:
    """
    Fallback: check how many candidate skills appear in the job description text.
    Returns (score 0-100, matched, []).
    """
    text_lower = _normalize(job_text)
    matched = [s for s in candidate_skill_names if _normalize(s) in text_lower]
    if not candidate_skill_names:
        return 50.0, [], []  # neutral score when no data
    score = min(len(matched) / max(len(candidate_skill_names), 1) * 100, 100.0)
    return score, matched, []


def _experience_score(
    candidate_years: Optional[float],
    job_min_years: Optional[float],
    job_max_years: Optional[float],
) -> float:
    """Score experience match 0-100."""
    if job_min_years is None:
        return 100.0  # no requirement → full score
    if candidate_years is None:
        return 50.0  # unknown → neutral

    if candidate_years >= job_min_years:
        # Cap bonus at double the required (don't over-reward)
        if job_max_years and candidate_years > job_max_years:
            # Overqualified — slight penalty
            return max(80.0, 100.0 - (candidate_years - job_max_years) * 5)
        return 100.0
    else:
        # Partial: proportional to how close
        ratio = candidate_years / job_min_years
        return round(ratio * 100, 1)


def _education_score(
    candidate_edu: Optional[str],
    job_seniority: Optional[str],
) -> float:
    """Score education match 0-100 (soft check)."""
    if not job_seniority or not candidate_edu:
        return 75.0  # neutral when no data
    min_rank = _SENIORITY_EDU.get(job_seniority.lower(), 0)
    cand_rank = _EDU_RANK.get(candidate_edu.lower(), 0)
    if cand_rank >= min_rank:
        return 100.0
    # One level below → 60, two below → 30
    diff = min_rank - cand_rank
    return max(0.0, 100.0 - diff * 35)


def _certification_score(candidate_certifications: list[str], job_text: str) -> float:
    """
    Certification relevance score 0-100.
    If job text mentions provider/authority (AWS/Azure/GCP/K8s/Terraform...), reward matching certs strongly.
    Otherwise, reward presence of relevant certs moderately.
    """
    if not candidate_certifications:
        return 0.0

    certs_norm = [_normalize(c) for c in candidate_certifications if c]
    text = _normalize(job_text or "")

    authority_patterns = {
        "aws": ["aws", "amazon web services"],
        "azure": ["azure", "microsoft"],
        "google": ["gcp", "google cloud", "google"],
        "kubernetes": ["kubernetes", "cka", "ckad", "cks"],
        "hashicorp": ["terraform", "hashicorp"],
        "cisco": ["cisco"],
        "oracle": ["oracle"],
    }

    required_authorities = []
    for auth, keys in authority_patterns.items():
        if any(k in text for k in keys):
            required_authorities.append(auth)

    def cert_matches_authority(cert: str, authority: str) -> bool:
        keys = authority_patterns.get(authority, [])
        return any(k in cert for k in keys)

    if required_authorities:
        matched = 0
        for auth in required_authorities:
            if any(cert_matches_authority(c, auth) for c in certs_norm):
                matched += 1
        return round((matched / len(required_authorities)) * 100, 2)

    # Generic boost when no explicit authority in job text
    # 1 cert=35, 2 certs=60, 3+=80
    unique = len(set(certs_norm))
    if unique <= 0:
        return 0.0
    if unique == 1:
        return 35.0
    if unique == 2:
        return 60.0
    return 80.0


def compute_match(
    *,
    # Candidate data
    candidate_skill_names: list[str],
    candidate_years_experience: Optional[float],
    candidate_education_level: Optional[str],
    candidate_certifications: list[str],
    # Job data
    job_required_skill_names: list[str],
    job_optional_skill_names: list[str],
    job_min_experience_years: Optional[float],
    job_max_experience_years: Optional[float],
    job_seniority_level: Optional[str],
    job_description_text: str = "",
) -> dict:
    """
    Compute an overall match score and sub-scores.

    Returns a dict with:
      match_score, skills_match_score, experience_match_score,
      ats_match_score (education proxy), matched_skills, missing_skills.
    """
    has_job_skills = bool(job_required_skill_names or job_optional_skill_names)

    if has_job_skills:
        skills_score, matched_skills, missing_skills = _skills_score_structured(
            candidate_skill_names,
            job_required_skill_names,
            job_optional_skill_names,
        )
    else:
        # Fall back to text matching
        combined_text = job_description_text
        skills_score, matched_skills, missing_skills = _skills_score_text(
            candidate_skill_names, combined_text
        )

    exp_score = _experience_score(
        candidate_years_experience,
        job_min_experience_years,
        job_max_experience_years,
    )

    edu_score = _education_score(candidate_education_level, job_seniority_level)
    cert_score = _certification_score(candidate_certifications, job_description_text)
    ats_score = (edu_score * 0.7) + (cert_score * 0.3)

    # Weighted overall score
    overall = (
        skills_score * 0.55
        + exp_score * 0.30
        + ats_score * 0.15
    )
    overall = round(min(overall, 100.0), 2)

    logger.debug(
        "Match scores — overall=%.1f skills=%.1f exp=%.1f edu=%.1f",
        overall, skills_score, exp_score, ats_score,
    )

    return {
        "match_score": overall,
        "skills_match_score": round(skills_score, 2),
        "experience_match_score": round(exp_score, 2),
        "ats_match_score": round(ats_score, 2),
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
    }
