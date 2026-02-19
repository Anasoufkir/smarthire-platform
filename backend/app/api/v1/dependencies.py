"""FastAPI Dependencies"""

from uuid import UUID
from typing import Annotated
from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.core.security import get_token_payload
from app.core.exceptions import AuthenticationException, AuthorizationException
from app.models.user import User
from app.repositories.user_repository import UserRepository


async def get_current_user(
    payload: dict = Depends(get_token_payload),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Get the currently authenticated user from JWT token"""
    user_id_str = payload.get("sub")
    if not user_id_str:
        raise AuthenticationException("Invalid token: missing subject")

    try:
        user_id = UUID(user_id_str)
    except ValueError:
        raise AuthenticationException("Invalid token: malformed user ID")

    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)

    if not user:
        raise AuthenticationException("User not found")
    if not user.is_active:
        raise AuthenticationException("User account is disabled")

    return user


async def get_current_active_admin(
    current_user: User = Depends(get_current_user),
) -> User:
    """Require admin role"""
    if current_user.role != "admin":
        raise AuthorizationException("Admin access required")
    return current_user


async def get_current_recruiter_or_admin(
    current_user: User = Depends(get_current_user),
) -> User:
    """Require recruiter or admin role"""
    if current_user.role not in ("admin", "recruiter"):
        raise AuthorizationException("Recruiter or admin access required")
    return current_user


# Type aliases for cleaner endpoint signatures
CurrentUser = Annotated[User, Depends(get_current_user)]
AdminUser = Annotated[User, Depends(get_current_active_admin)]
RecruiterUser = Annotated[User, Depends(get_current_recruiter_or_admin)]
DBSession = Annotated[AsyncSession, Depends(get_db)]
