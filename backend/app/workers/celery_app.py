"""Celery application instance for workers, beat, and Flower."""

from celery import Celery

from app.core.config import settings


celery_app = Celery(
    "smarthire",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=["app.workers.tasks"],
)

# Basic defaults for JSON payloads and UTC scheduling.
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
)
