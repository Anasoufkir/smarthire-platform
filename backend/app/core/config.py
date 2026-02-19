"""
Application Configuration
Using Pydantic Settings for environment variables
"""

from typing import List, Optional
from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
import json
import secrets


class Settings(BaseSettings):
    """Application settings"""
    
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    # ============================================
    # APPLICATION
    # ============================================
    PROJECT_NAME: str = "SmartHire AI Platform"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = Field(default="development", env="ENVIRONMENT")
    DEBUG: bool = Field(default=False, env="DEBUG")
    API_V1_PREFIX: str = "/api/v1"
    FRONTEND_BASE_URL: str = Field(default="http://localhost:3001", env="FRONTEND_BASE_URL")

    # ============================================
    # SECURITY
    # ============================================
    SECRET_KEY: str = Field(default_factory=lambda: secrets.token_urlsafe(32), env="SECRET_KEY")
    JWT_SECRET_KEY: str = Field(default_factory=lambda: secrets.token_urlsafe(32), env="JWT_SECRET_KEY")
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    JWT_REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    PASSWORD_MIN_LENGTH: int = 8

    # ============================================
    # CORS & HOSTS
    # ============================================
    CORS_ORIGINS: List[str] = Field(
        default=["http://localhost:3000", "http://localhost:8000"],
        env="CORS_ORIGINS"
    )
    ALLOWED_HOSTS: List[str] = Field(
        default=["localhost", "127.0.0.1"],
        env="ALLOWED_HOSTS"
    )

    @field_validator("CORS_ORIGINS", "ALLOWED_HOSTS", mode="before")
    @classmethod
    def parse_list_from_string(cls, v):
        """Parse JSON array or comma-separated string to list"""
        if isinstance(v, str):
            v = v.strip()
            if v.startswith("["):
                return json.loads(v)
            return [item.strip() for item in v.split(",") if item.strip()]
        if isinstance(v, list):
            return v
        return v

    # ============================================
    # DATABASE
    # ============================================
    DATABASE_URL: str = Field(
        default="postgresql+asyncpg://postgres:postgres@localhost:5432/smarthire",
        env="DATABASE_URL"
    )
    DB_POOL_SIZE: int = Field(default=20, env="DB_POOL_SIZE")
    DB_MAX_OVERFLOW: int = Field(default=10, env="DB_MAX_OVERFLOW")
    DB_ECHO: bool = Field(default=False, env="DB_ECHO")

    # ============================================
    # REDIS
    # ============================================
    REDIS_URL: str = Field(default="redis://localhost:6379/0", env="REDIS_URL")
    REDIS_CACHE_TTL: int = 3600  # 1 hour
    REDIS_SESSION_TTL: int = 86400  # 24 hours

    # ============================================
    # CELERY
    # ============================================
    CELERY_BROKER_URL: str = Field(default="redis://localhost:6379/1", env="CELERY_BROKER_URL")
    CELERY_RESULT_BACKEND: str = Field(default="redis://localhost:6379/2", env="CELERY_RESULT_BACKEND")

    # ============================================
    # S3 / MinIO
    # ============================================
    S3_ENDPOINT: str = Field(default="http://localhost:9000", env="S3_ENDPOINT")
    S3_ACCESS_KEY: str = Field(default="minioadmin", env="S3_ACCESS_KEY")
    S3_SECRET_KEY: str = Field(default="minioadmin", env="S3_SECRET_KEY")
    S3_BUCKET_CVS: str = Field(default="cvs", env="S3_BUCKET_CVS")
    S3_REGION: str = Field(default="us-east-1", env="S3_REGION")
    S3_USE_SSL: bool = Field(default=False, env="S3_USE_SSL")

    # ============================================
    # FILE UPLOAD
    # ============================================
    MAX_FILE_SIZE_MB: int = 10
    ALLOWED_FILE_TYPES: List[str] = [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ]
    ALLOWED_FILE_EXTENSIONS: List[str] = [".pdf", ".docx"]

    # ============================================
    # RATE LIMITING
    # ============================================
    RATE_LIMIT_PER_MINUTE_AUTHENTICATED: int = 100
    RATE_LIMIT_PER_MINUTE_ANONYMOUS: int = 20
    RATE_LIMIT_PER_HOUR_AUTHENTICATED: int = 1000
    RATE_LIMIT_PER_HOUR_ANONYMOUS: int = 100

    # ============================================
    # AI
    # ============================================
    ANTHROPIC_API_KEY: str = Field(default="", env="ANTHROPIC_API_KEY")
    GROQ_API_KEY: str = Field(default="", env="GROQ_API_KEY")
    GROQ_API_KEY: str = Field(default="", env="GROQ_API_KEY")

    # ============================================
    # STRIPE
    # ============================================
    STRIPE_SECRET_KEY: str = Field(default="", env="STRIPE_SECRET_KEY")
    STRIPE_PUBLISHABLE_KEY: str = Field(default="", env="STRIPE_PUBLISHABLE_KEY")
    STRIPE_WEBHOOK_SECRET: str = Field(default="", env="STRIPE_WEBHOOK_SECRET")
    STRIPE_PRICE_STARTER: str = Field(default="price_starter", env="STRIPE_PRICE_STARTER")
    STRIPE_PRICE_PROFESSIONAL: str = Field(default="price_professional", env="STRIPE_PRICE_PROFESSIONAL")
    STRIPE_PRICE_ENTERPRISE: str = Field(default="price_enterprise", env="STRIPE_PRICE_ENTERPRISE")

    # ============================================
    # EMAIL
    # ============================================
    SMTP_HOST: str = Field(default="smtp.sendgrid.net", env="SMTP_HOST")
    SMTP_PORT: int = Field(default=587, env="SMTP_PORT")
    SMTP_USER: str = Field(default="", env="SMTP_USER")
    SMTP_PASSWORD: str = Field(default="", env="SMTP_PASSWORD")
    EMAIL_FROM: str = Field(default="noreply@smarthire.ai", env="EMAIL_FROM")

    # ============================================
    # LOGGING
    # ============================================
    LOG_LEVEL: str = Field(default="INFO", env="LOG_LEVEL")
    LOG_FORMAT: str = "json"  # 'json' or 'text'

    # ============================================
    # MONITORING
    # ============================================
    SENTRY_DSN: Optional[str] = Field(default=None, env="SENTRY_DSN")

    # ============================================
    # SUBSCRIPTION PLANS
    # ============================================
    PLAN_STARTER_CV_LIMIT: int = 50
    PLAN_STARTER_JOB_LIMIT: int = 10
    PLAN_STARTER_TEAM_LIMIT: int = 3

    PLAN_PROFESSIONAL_CV_LIMIT: int = 200
    PLAN_PROFESSIONAL_JOB_LIMIT: int = 50
    PLAN_PROFESSIONAL_TEAM_LIMIT: int = 10

    PLAN_ENTERPRISE_CV_LIMIT: int = 1000
    PLAN_ENTERPRISE_JOB_LIMIT: int = 200
    PLAN_ENTERPRISE_TEAM_LIMIT: int = 50



# Singleton instance
settings = Settings()
