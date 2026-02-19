"""
Script to create the first admin user
Usage: python create_admin.py
"""
import asyncio
import sys
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import async_session_maker, engine
from app.models.company import Company
from app.models.user import User
from app.core.security import get_password_hash
from sqlalchemy import select


async def create_admin_user():
    """Create initial admin user and company"""

    async with async_session_maker() as session:
        try:
            # Check if admin already exists
            result = await session.execute(
                select(User).where(User.email == "admin@smarthire.com")
            )
            existing_user = result.scalar_one_or_none()

            if existing_user:
                print("❌ Admin user already exists!")
                print(f"📧 Email: admin@smarthire.com")
                return

            # Create company first
            company = Company(
                name="SmartHire Demo Company",
                subscription_tier="enterprise",
                is_active=True
            )
            session.add(company)
            await session.flush()  # Get company.id

            # Create admin user
            admin = User(
                company_id=company.id,
                email="admin@smarthire.com",
                hashed_password=get_password_hash("admin123456"),
                first_name="Admin",
                last_name="User",
                role="admin",
                is_active=True
            )
            session.add(admin)
            await session.commit()

            print("✅ Admin user created successfully!")
            print("=" * 50)
            print(f"📧 Email: admin@smarthire.com")
            print(f"🔑 Password: admin123456")
            print(f"🏢 Company: SmartHire Demo Company")
            print(f"👤 Role: admin")
            print("=" * 50)
            print("⚠️  Please change the password after first login!")

        except Exception as e:
            print(f"❌ Error creating admin user: {e}")
            await session.rollback()
            sys.exit(1)


async def init_db():
    """Initialize database tables"""
    from app.models import Base

    async with engine.begin() as conn:
        print("🔄 Creating database tables...")
        await conn.run_sync(Base.metadata.create_all)
        print("✅ Database tables created!")


async def main():
    print("🚀 SmartHire Platform - Admin User Creation")
    print("=" * 50)

    # Initialize database
    await init_db()

    # Create admin user
    await create_admin_user()


if __name__ == "__main__":
    asyncio.run(main())
