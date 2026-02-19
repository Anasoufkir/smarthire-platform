"""Company Endpoints"""

import uuid
from pathlib import Path
from fastapi import APIRouter, HTTPException, UploadFile, File, Request
from sqlalchemy import select, func

from app.api.v1.dependencies import CurrentUser, DBSession
from app.models.company import Company
from app.models.user import User
from app.models.cv import CV
from app.models.job import Job
from app.models.subscription import Subscription

router = APIRouter(prefix="/company", tags=["Company"])

LOGO_DIR = Path("uploads/logos")
LOGO_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/svg+xml"}
MAX_LOGO_SIZE = 2 * 1024 * 1024  # 2 MB


@router.get("/me")
async def get_my_company(current_user: CurrentUser, db: DBSession):
    """Get the current user's company details."""
    result = await db.execute(
        select(Company).where(Company.id == current_user.company_id)
    )
    company = result.scalar_one_or_none()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    # Count team members
    members_result = await db.execute(
        select(func.count(User.id)).where(
            User.company_id == current_user.company_id,
            User.is_active == True,
        )
    )
    member_count = members_result.scalar() or 0

    return {
        "id": str(company.id),
        "name": company.name,
        "slug": company.slug,
        "website": company.website,
        "industry": company.industry,
        "size": company.size,
        "logo_url": company.logo_url,
        "description": company.description,
        "status": company.status,
        "created_at": company.created_at.isoformat() if company.created_at else None,
        "member_count": member_count,
    }


@router.post("/me/logo")
async def upload_company_logo(
    request: Request,
    current_user: CurrentUser,
    db: DBSession,
    file: UploadFile = File(...),
):
    """Upload or replace the company logo."""
    content_type = file.content_type or ""
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Image type not allowed. Use JPEG, PNG, WebP or SVG.",
        )

    file_bytes = await file.read()
    if len(file_bytes) > MAX_LOGO_SIZE:
        raise HTTPException(status_code=400, detail="Logo too large. Max 2 MB.")

    ext_map = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/svg+xml": ".svg",
    }
    ext = ext_map[content_type]
    filename = f"{current_user.company_id}{ext}"
    logo_path = LOGO_DIR / filename

    with open(logo_path, "wb") as f:
        f.write(file_bytes)

    public_url = f"{str(request.base_url).rstrip('/')}/uploads/logos/{filename}"

    # Update company record
    result = await db.execute(
        select(Company).where(Company.id == current_user.company_id)
    )
    company = result.scalar_one_or_none()
    if company:
        company.logo_url = public_url
        await db.flush()

    return {"logo_url": public_url}


@router.get("/me/users")
async def list_company_users(current_user: CurrentUser, db: DBSession):
    """List all users in the current company (admin only)."""
    if current_user.role not in ("admin",):
        raise HTTPException(status_code=403, detail="Admin access required")

    result = await db.execute(
        select(User).where(User.company_id == current_user.company_id).order_by(User.created_at)
    )
    users = result.scalars().all()

    return [
        {
            "id": str(u.id),
            "email": u.email,
            "first_name": u.first_name,
            "last_name": u.last_name,
            "role": u.role,
            "is_active": u.is_active,
            "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]


@router.patch("/me/users/{user_id}/role")
async def update_user_role(
    user_id: str,
    payload: dict,
    current_user: CurrentUser,
    db: DBSession,
):
    """Change a team member's role (admin only)."""
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")

    new_role = payload.get("role")
    if new_role not in ("admin", "recruiter", "viewer"):
        raise HTTPException(status_code=400, detail="Invalid role. Use admin, recruiter, or viewer.")

    result = await db.execute(
        select(User).where(
            User.id == uuid.UUID(user_id),
            User.company_id == current_user.company_id,
        )
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if str(user.id) == str(current_user.id):
        raise HTTPException(status_code=400, detail="Cannot change your own role")

    user.role = new_role
    await db.flush()
    return {"id": str(user.id), "role": user.role}


@router.patch("/me/users/{user_id}/status")
async def toggle_user_status(
    user_id: str,
    payload: dict,
    current_user: CurrentUser,
    db: DBSession,
):
    """Activate or deactivate a team member (admin only)."""
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")

    result = await db.execute(
        select(User).where(
            User.id == uuid.UUID(user_id),
            User.company_id == current_user.company_id,
        )
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if str(user.id) == str(current_user.id):
        raise HTTPException(status_code=400, detail="Cannot deactivate yourself")

    user.is_active = payload.get("is_active", not user.is_active)
    await db.flush()
    return {"id": str(user.id), "is_active": user.is_active}
