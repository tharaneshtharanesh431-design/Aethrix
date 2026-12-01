from __future__ import annotations

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.api.deps import (
    AuthContext,
    get_current_auth_context,
    require_csrf_if_cookie_auth,
)
from app.api.v1.auth import _clear_auth_cookies
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.users import (
    AccountStatusResponse,
    ChangePasswordRequest,
    ChangePasswordResponse,
    DeactivateAccountRequest,
    UserProfileResponse,
    UserProfileUpdateRequest,
)
from app.services.auth_service import (
    change_user_password,
    deactivate_user_account,
    get_user_profile,
    update_user_profile,
)

router = APIRouter(prefix="/api/v1/users", tags=["Users"])


@router.get("/me", response_model=UserProfileResponse)
def get_my_profile(
    ctx: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> UserProfileResponse:
    return get_user_profile(db, user=ctx.user)


@router.patch("/me", response_model=UserProfileResponse)
def update_my_profile(
    payload: UserProfileUpdateRequest,
    ctx: AuthContext = Depends(require_csrf_if_cookie_auth),
    db: Session = Depends(get_db),
) -> UserProfileResponse:
    return update_user_profile(db, user=ctx.user, new_username=payload.username)


@router.post("/me/change-password", response_model=ChangePasswordResponse)
def change_my_password(
    payload: ChangePasswordRequest,
    ctx: AuthContext = Depends(require_csrf_if_cookie_auth),
    db: Session = Depends(get_db),
) -> ChangePasswordResponse:
    return change_user_password(
        db,
        user=ctx.user,
        current_session_id=ctx.session.id,
        payload=payload,
    )


@router.post("/me/deactivate", response_model=AccountStatusResponse)
def deactivate_my_account(
    payload: DeactivateAccountRequest,
    response: Response,
    ctx: AuthContext = Depends(require_csrf_if_cookie_auth),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AccountStatusResponse:
    result = deactivate_user_account(
        db,
        user=ctx.user,
        current_session_id=ctx.session.id,
        current_password=payload.current_password,
    )
    _clear_auth_cookies(response, settings)
    return result
