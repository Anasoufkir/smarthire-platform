"""API v1 Router"""

from fastapi import APIRouter
from app.api.v1.endpoints import auth, jobs, cvs, matches, billing, company

api_router = APIRouter()

api_router.include_router(auth.router)
api_router.include_router(jobs.router)
api_router.include_router(cvs.router)
api_router.include_router(matches.router)
api_router.include_router(billing.router)
api_router.include_router(company.router)
