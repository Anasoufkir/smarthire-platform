"""Auth Endpoints: register, login, refresh, logout, me"""

from fastapi import APIRouter, HTTPException, status, Request

from app.api.v1.dependencies import CurrentUser, DBSession
from app.core.security import (
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
)
from app.core.exceptions import AuthenticationException
from app.repositories.user_repository import UserRepository
from app.schemas.auth import (
    RegisterRequest,
    LoginRequest,
    RefreshRequest,
    LoginResponse,
    UserResponse,
    MessageResponse,
    UpdateProfileRequest,
    ChangePasswordRequest,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=LoginResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, db: DBSession):
    """
    Register a new company + admin user.
    Returns access & refresh tokens immediately.
    """
    repo = UserRepository(db)

    # Check email not already taken
    existing = await repo.get_by_email(payload.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    user = await repo.create_company_and_admin(
        email=payload.email,
        password=payload.password,
        first_name=payload.first_name,
        last_name=payload.last_name,
        company_name=payload.company_name,
    )

    additional_claims = {"role": user.role, "company_id": str(user.company_id)}
    access_token = create_access_token(user.id, additional_claims=additional_claims)
    refresh_token = create_refresh_token(user.id)

    return LoginResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user),
    )


@router.post("/login", response_model=LoginResponse)
async def login(payload: LoginRequest, db: DBSession):
    """
    Login with email & password.
    Returns access & refresh tokens.
    """
    repo = UserRepository(db)
    user = await repo.get_by_email(payload.email)

    if not user or not verify_password(payload.password, user.password_hash):
        # Increment failed attempts if user exists
        if user:
            await repo.increment_failed_login(user)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is disabled. Contact support.",
        )

    if user.is_locked:
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail="Account is temporarily locked due to too many failed login attempts.",
        )

    await repo.update_last_login(user)

    additional_claims = {"role": user.role, "company_id": str(user.company_id)}
    access_token = create_access_token(user.id, additional_claims=additional_claims)
    refresh_token = create_refresh_token(user.id)

    return LoginResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user),
    )


@router.post("/refresh", response_model=LoginResponse)
async def refresh_token(payload: RefreshRequest, db: DBSession):
    """
    Refresh access token using a valid refresh token.
    """
    try:
        token_data = decode_token(payload.refresh_token)
    except AuthenticationException as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    if token_data.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
        )

    from uuid import UUID
    user_id = UUID(token_data["sub"])
    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)

    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
        )

    additional_claims = {"role": user.role, "company_id": str(user.company_id)}
    new_access_token = create_access_token(user.id, additional_claims=additional_claims)
    new_refresh_token = create_refresh_token(user.id)

    return LoginResponse(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        user=UserResponse.model_validate(user),
    )


@router.post("/logout", response_model=MessageResponse)
async def logout(current_user: CurrentUser):
    """
    Logout current user.
    (Client should discard tokens — stateless JWT)
    """
    return MessageResponse(message="Successfully logged out")


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: CurrentUser):
    """Get the currently authenticated user's profile"""
    return UserResponse.model_validate(current_user)


@router.patch("/me", response_model=UserResponse)
async def update_me(payload: UpdateProfileRequest, current_user: CurrentUser, db: DBSession):
    """Update the current user's profile (first_name, last_name)"""
    repo = UserRepository(db)
    updated = await repo.update_profile(current_user, payload.first_name, payload.last_name)
    return UserResponse.model_validate(updated)


@router.post("/change-password", response_model=MessageResponse)
async def change_password(payload: ChangePasswordRequest, current_user: CurrentUser, db: DBSession):
    """Change the current user's password"""
    from app.core.security import verify_password, hash_password
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )
    repo = UserRepository(db)
    await repo.change_password(current_user, hash_password(payload.new_password))
    return MessageResponse(message="Password changed successfully")
