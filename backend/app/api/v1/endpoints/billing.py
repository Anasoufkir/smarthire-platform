"""Billing & Subscription Endpoints"""

from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException
from sqlalchemy import select, func

from app.api.v1.dependencies import CurrentUser, DBSession
from app.models.subscription import Subscription
from app.models.cv import CV
from app.models.job import Job
from app.models.user import User

router = APIRouter(prefix="/billing", tags=["Billing"])


@router.get("/subscription")
async def get_subscription(current_user: CurrentUser, db: DBSession):
    """Get the current company's subscription with real-time usage from the database."""
    result = await db.execute(
        select(Subscription).where(Subscription.company_id == current_user.company_id)
    )
    sub = result.scalar_one_or_none()
    if not sub:
        raise HTTPException(status_code=404, detail="Subscription not found")

    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    # Real CV upload count this month
    cv_count_result = await db.execute(
        select(func.count(CV.id)).where(
            CV.company_id == current_user.company_id,
            CV.created_at >= month_start,
        )
    )
    cv_uploads_this_month = cv_count_result.scalar() or 0

    # Real active jobs count
    active_jobs_result = await db.execute(
        select(func.count(Job.id)).where(
            Job.company_id == current_user.company_id,
            Job.status == "active",
        )
    )
    active_jobs_count = active_jobs_result.scalar() or 0

    # Real team members count (active users)
    members_result = await db.execute(
        select(func.count(User.id)).where(
            User.company_id == current_user.company_id,
            User.is_active == True,
        )
    )
    team_members_count = members_result.scalar() or 0

    return {
        "plan": sub.plan,
        "status": sub.status,
        "cancel_at_period_end": sub.cancel_at_period_end,
        "current_period_start": sub.current_period_start.isoformat() if sub.current_period_start else None,
        "current_period_end": sub.current_period_end.isoformat() if sub.current_period_end else None,
        "trial_end": sub.trial_end.isoformat() if sub.trial_end else None,
        "quotas": {
            "max_cv_uploads_per_month": sub.max_cv_uploads_per_month,
            "max_active_jobs": sub.max_active_jobs,
            "max_team_members": sub.max_team_members,
        },
        "usage": {
            "cv_uploads_this_month": cv_uploads_this_month,
            "active_jobs_count": active_jobs_count,
            "team_members_count": team_members_count,
        },
    }
