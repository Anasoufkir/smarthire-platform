"""User Repository - Database operations for User model"""

from typing import Optional
from uuid import UUID
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.models.company import Company
from app.models.subscription import Subscription
from app.core.security import hash_password


class UserRepository:

    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, user_id: UUID) -> Optional[User]:
        result = await self.db.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()

    async def get_by_email(self, email: str) -> Optional[User]:
        result = await self.db.execute(
            select(User).where(User.email == email.lower())
        )
        return result.scalar_one_or_none()

    async def create_company_and_admin(
        self,
        email: str,
        password: str,
        first_name: str,
        last_name: str,
        company_name: str,
    ) -> User:
        """Create a new company with its first admin user and a trial subscription"""
        # Create company
        slug = company_name.lower().replace(" ", "-")
        company = Company(
            name=company_name,
            slug=slug,
            status="active",
        )
        self.db.add(company)
        await self.db.flush()  # get company.id without committing

        # Create subscription (trial)
        subscription = Subscription(
            company_id=company.id,
            stripe_customer_id=f"trial_{company.id}",
            plan="starter",
            status="trialing",
            max_cv_uploads_per_month=50,
            max_active_jobs=10,
            max_team_members=3,
        )
        self.db.add(subscription)

        # Create admin user
        user = User(
            company_id=company.id,
            email=email.lower(),
            password_hash=hash_password(password),
            first_name=first_name,
            last_name=last_name,
            role="admin",
            is_active=True,
            is_email_verified=False,
        )
        self.db.add(user)
        await self.db.flush()

        return user

    async def update_last_login(self, user: User) -> None:
        from datetime import datetime
        user.last_login_at = datetime.utcnow()
        user.failed_login_attempts = 0
        await self.db.flush()

    async def increment_failed_login(self, user: User) -> None:
        user.failed_login_attempts += 1
        await self.db.flush()

    async def update_profile(self, user: User, first_name: str | None, last_name: str | None) -> User:
        if first_name is not None:
            user.first_name = first_name
        if last_name is not None:
            user.last_name = last_name
        await self.db.flush()
        return user

    async def change_password(self, user: User, new_password_hash: str) -> None:
        user.password_hash = new_password_hash
        await self.db.flush()
