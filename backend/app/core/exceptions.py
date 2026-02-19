"""
Custom Exceptions
"""

from fastapi import status


class SmartHireException(Exception):
    """Base exception for SmartHire application"""

    def __init__(
        self,
        message: str,
        status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail: str = None
    ):
        self.message = message
        self.status_code = status_code
        self.detail = detail
        super().__init__(self.message)


class AuthenticationException(SmartHireException):
    """Authentication failed"""

    def __init__(self, message: str = "Authentication failed", detail: str = None):
        super().__init__(
            message=message,
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=detail
        )


class AuthorizationException(SmartHireException):
    """Authorization failed (insufficient permissions)"""

    def __init__(self, message: str = "Insufficient permissions", detail: str = None):
        super().__init__(
            message=message,
            status_code=status.HTTP_403_FORBIDDEN,
            detail=detail
        )


class NotFoundException(SmartHireException):
    """Resource not found"""

    def __init__(self, resource: str, detail: str = None):
        super().__init__(
            message=f"{resource} not found",
            status_code=status.HTTP_404_NOT_FOUND,
            detail=detail
        )


class ValidationException(SmartHireException):
    """Validation error"""

    def __init__(self, message: str, detail: str = None):
        super().__init__(
            message=message,
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=detail
        )


class RateLimitException(SmartHireException):
    """Rate limit exceeded"""

    def __init__(self, message: str = "Rate limit exceeded", detail: str = None):
        super().__init__(
            message=message,
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=detail
        )


class QuotaExceededException(SmartHireException):
    """Subscription quota exceeded"""

    def __init__(self, quota_type: str, detail: str = None):
        super().__init__(
            message=f"Quota exceeded: {quota_type}",
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=detail
        )


class FileUploadException(SmartHireException):
    """File upload error"""

    def __init__(self, message: str, detail: str = None):
        super().__init__(
            message=message,
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=detail
        )


class ParsingException(SmartHireException):
    """CV parsing error"""

    def __init__(self, message: str = "Failed to parse CV", detail: str = None):
        super().__init__(
            message=message,
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=detail
        )


class StripeException(SmartHireException):
    """Stripe payment error"""

    def __init__(self, message: str, detail: str = None):
        super().__init__(
            message=message,
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=detail
        )
