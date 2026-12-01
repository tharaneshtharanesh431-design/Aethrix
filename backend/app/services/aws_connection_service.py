from __future__ import annotations

import json
import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import encrypt_secret, generate_opaque_token, utc_now
from app.integrations.aws.sts_client import (
    AwsStsIntegrationError,
    AwsStsService,
    build_iam_trust_policy,
    build_least_privilege_permissions_policy,
    validate_aws_account_and_role,
)
from app.models.aws import (
    AwsConnection,
    AwsConnectionStatus,
    AwsOnboardingChallenge,
)
from app.models.organization import Workspace
from app.schemas.aws import (
    AwsChallengeCreateRequest,
    AwsConnectionCreateRequest,
    AwsConnectionListResponse,
    AwsConnectionPublic,
    AwsConnectionReconnectRequest,
    AwsExternalIdRotateResponse,
    AwsOnboardingChallengeResponse,
)
from app.services.auth_service import AuthServiceError
from app.services.org_service import record_audit_log


def create_onboarding_challenge(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    payload: AwsChallengeCreateRequest,
    settings: Settings,
    ip_address: str | None = None,
) -> AwsOnboardingChallengeResponse:
    now = utc_now()
    external_id = f"argyron-ext-{generate_opaque_token(18)}"
    expires_at = now + timedelta(minutes=settings.aws_sts_external_id_ttl_minutes)
    challenge = AwsOnboardingChallenge(
        organization_id=organization_id,
        created_by_user_id=actor_user_id,
        external_id=external_id,
        suggested_role_name=payload.suggested_role_name.strip(),
        target_account_id=payload.target_account_id,
        expires_at=expires_at,
    )
    db.add(challenge)
    db.flush()

    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="aws.challenge_created",
        resource_type="aws_onboarding_challenge",
        resource_id=str(challenge.id),
        ip_address=ip_address,
        details={"target_account_id": payload.target_account_id},
    )
    db.commit()
    db.refresh(challenge)

    return AwsOnboardingChallengeResponse(
        challenge_id=challenge.id,
        organization_id=organization_id,
        external_id=external_id,
        suggested_role_name=challenge.suggested_role_name,
        target_account_id=challenge.target_account_id,
        expires_at=expires_at,
        trust_policy=build_iam_trust_policy(
            external_id=external_id,
            argyron_account_id=settings.argyron_aws_account_id,
        ),
        permissions_policy=build_least_privilege_permissions_policy(),
    )


def create_and_verify_aws_connection(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    payload: AwsConnectionCreateRequest,
    settings: Settings,
    ip_address: str | None = None,
) -> AwsConnectionPublic:
    cleaned_account, cleaned_arn = validate_aws_account_and_role(
        payload.aws_account_id, payload.role_arn
    )
    now = utc_now()

    challenge = db.scalar(
        select(AwsOnboardingChallenge).where(
            AwsOnboardingChallenge.organization_id == organization_id,
            AwsOnboardingChallenge.external_id == payload.external_id.strip(),
        )
    )
    if challenge is None:
        raise AwsStsIntegrationError(
            status_code=422,
            code="INVALID_EXTERNAL_ID_CHALLENGE",
            message="External ID does not match an active onboarding challenge for this organization.",
        )
    if challenge.consumed_at is not None:
        raise AwsStsIntegrationError(
            status_code=409,
            code="EXTERNAL_ID_ALREADY_USED",
            message="This onboarding External ID has already been consumed. Generate a new challenge.",
        )
    if challenge.expires_at <= now:
        raise AwsStsIntegrationError(
            status_code=422,
            code="EXTERNAL_ID_EXPIRED",
            message="This onboarding External ID challenge has expired. Generate a fresh challenge.",
        )
    if challenge.target_account_id and challenge.target_account_id != cleaned_account:
        raise AwsStsIntegrationError(
            status_code=422,
            code="CHALLENGE_ACCOUNT_MISMATCH",
            message="AWS account ID does not match the onboarding challenge account.",
        )

    if payload.workspace_id is not None:
        ws = db.scalar(
            select(Workspace.id).where(
                Workspace.id == payload.workspace_id,
                Workspace.organization_id == organization_id,
            )
        )
        if ws is None:
            raise AuthServiceError(
                404,
                "WORKSPACE_NOT_FOUND",
                "Selected workspace does not belong to this organization.",
            )

    sts_service = AwsStsService(settings)
    sts_result = sts_service.assume_and_verify_role(
        aws_account_id=cleaned_account,
        role_arn=cleaned_arn,
        external_id=challenge.external_id,
        session_name=f"argyron-{str(organization_id)[:8]}",
        region=payload.default_region,
    )

    encrypted_blob = encrypt_secret(
        json.dumps(
            {
                "caller_arn": sts_result.caller_arn,
                "assumed_user_id": sts_result.assumed_user_id,
                "session_name": sts_result.session_name,
            }
        ),
        settings,
    )

    existing = db.scalar(
        select(AwsConnection).where(
            AwsConnection.organization_id == organization_id,
            AwsConnection.aws_account_id == cleaned_account,
        )
    )
    regions = list(dict.fromkeys([r.strip() for r in payload.regions_enabled if r.strip()])) or [payload.default_region]

    if existing is None:
        connection = AwsConnection(
            organization_id=organization_id,
            workspace_id=payload.workspace_id,
            aws_account_id=cleaned_account,
            display_name=payload.display_name.strip(),
            role_arn=cleaned_arn,
            external_id=challenge.external_id,
            default_region=payload.default_region.strip(),
            regions_enabled=regions,
            status=AwsConnectionStatus.CONNECTED.value,
            caller_arn=sts_result.caller_arn,
            assumed_user_id=sts_result.assumed_user_id,
            encrypted_metadata=encrypted_blob,
            last_verified_at=now,
            created_by_user_id=actor_user_id,
        )
        db.add(connection)
        db.flush()
    else:
        existing.workspace_id = payload.workspace_id
        existing.display_name = payload.display_name.strip()
        existing.role_arn = cleaned_arn
        existing.external_id = challenge.external_id
        existing.default_region = payload.default_region.strip()
        existing.regions_enabled = regions
        existing.status = AwsConnectionStatus.CONNECTED.value
        existing.caller_arn = sts_result.caller_arn
        existing.assumed_user_id = sts_result.assumed_user_id
        existing.encrypted_metadata = encrypted_blob
        existing.last_verified_at = now
        existing.last_error_code = None
        existing.last_error_message = None
        connection = existing

    challenge.consumed_at = now
    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="aws.connection_connected",
        resource_type="aws_connection",
        resource_id=str(connection.id),
        ip_address=ip_address,
        details={
            "aws_account_id": cleaned_account,
            "role_arn": cleaned_arn,
            "caller_arn": sts_result.caller_arn,
        },
    )
    db.commit()
    db.refresh(connection)
    return AwsConnectionPublic.model_validate(connection)


def list_aws_connections(
    db: Session,
    *,
    organization_id: uuid.UUID,
) -> AwsConnectionListResponse:
    rows = list(
        db.scalars(
            select(AwsConnection)
            .where(AwsConnection.organization_id == organization_id)
            .order_by(AwsConnection.created_at.desc())
        )
    )
    connected = sum(1 for r in rows if r.status == AwsConnectionStatus.CONNECTED.value)
    return AwsConnectionListResponse(
        organization_id=organization_id,
        connected_count=connected,
        connections=[AwsConnectionPublic.model_validate(r) for r in rows],
    )


def get_aws_connection_or_404(
    db: Session,
    *,
    organization_id: uuid.UUID,
    connection_id: uuid.UUID,
) -> AwsConnection:
    conn = db.scalar(
        select(AwsConnection).where(
            AwsConnection.id == connection_id,
            AwsConnection.organization_id == organization_id,
        )
    )
    if conn is None:
        raise AuthServiceError(404, "AWS_CONNECTION_NOT_FOUND", "AWS connection not found.")
    return conn


def verify_aws_connection_health(
    db: Session,
    *,
    organization_id: uuid.UUID,
    connection_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    settings: Settings,
    ip_address: str | None = None,
) -> AwsConnectionPublic:
    conn = get_aws_connection_or_404(
        db, organization_id=organization_id, connection_id=connection_id
    )
    if conn.status == AwsConnectionStatus.DISCONNECTED.value:
        raise AwsStsIntegrationError(
            status_code=400,
            code="AWS_CONNECTION_DISCONNECTED",
            message="Reconnect this AWS integration before running health verification.",
        )

    sts_service = AwsStsService(settings)
    now = utc_now()
    try:
        sts_result = sts_service.assume_and_verify_role(
            aws_account_id=conn.aws_account_id,
            role_arn=conn.role_arn,
            external_id=conn.external_id,
            session_name=f"argyron-hc-{str(organization_id)[:8]}",
            region=conn.default_region,
        )
    except AwsStsIntegrationError as exc:
        conn.status = AwsConnectionStatus.ERROR.value
        conn.last_error_code = exc.code
        conn.last_error_message = exc.message[:500]
        record_audit_log(
            db,
            organization_id=organization_id,
            actor_user_id=actor_user_id,
            action="aws.connection_health_failed",
            resource_type="aws_connection",
            resource_id=str(conn.id),
            ip_address=ip_address,
            details={"code": exc.code},
        )
        db.commit()
        raise

    conn.status = AwsConnectionStatus.CONNECTED.value
    conn.caller_arn = sts_result.caller_arn
    conn.assumed_user_id = sts_result.assumed_user_id
    conn.last_verified_at = now
    conn.last_error_code = None
    conn.last_error_message = None
    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="aws.connection_verified",
        resource_type="aws_connection",
        resource_id=str(conn.id),
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(conn)
    return AwsConnectionPublic.model_validate(conn)


def rotate_aws_external_id(
    db: Session,
    *,
    organization_id: uuid.UUID,
    connection_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    settings: Settings,
    ip_address: str | None = None,
) -> AwsExternalIdRotateResponse:
    conn = get_aws_connection_or_404(
        db, organization_id=organization_id, connection_id=connection_id
    )
    new_ext = f"argyron-ext-{generate_opaque_token(18)}"
    conn.external_id = new_ext
    conn.external_id_expires_at = utc_now() + timedelta(
        minutes=settings.aws_sts_external_id_ttl_minutes
    )
    conn.status = AwsConnectionStatus.PENDING_VERIFICATION.value
    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="aws.external_id_rotated",
        resource_type="aws_connection",
        resource_id=str(conn.id),
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(conn)
    return AwsExternalIdRotateResponse(
        connection=AwsConnectionPublic.model_validate(conn),
        new_external_id=new_ext,
        trust_policy=build_iam_trust_policy(
            external_id=new_ext,
            argyron_account_id=settings.argyron_aws_account_id,
        ),
        message="External ID rotated. Update your AWS IAM trust policy and run verification.",
    )


def reconnect_aws_connection(
    db: Session,
    *,
    organization_id: uuid.UUID,
    connection_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    payload: AwsConnectionReconnectRequest,
    settings: Settings,
    ip_address: str | None = None,
) -> AwsConnectionPublic:
    conn = get_aws_connection_or_404(
        db, organization_id=organization_id, connection_id=connection_id
    )
    if payload.role_arn is not None:
        _, cleaned_arn = validate_aws_account_and_role(
            conn.aws_account_id, payload.role_arn
        )
        conn.role_arn = cleaned_arn
    if payload.default_region is not None:
        conn.default_region = payload.default_region.strip()
    if payload.regions_enabled is not None and payload.regions_enabled:
        conn.regions_enabled = list(dict.fromkeys([r.strip() for r in payload.regions_enabled if r.strip()]))

    conn.status = AwsConnectionStatus.PENDING_VERIFICATION.value
    db.flush()
    return verify_aws_connection_health(
        db,
        organization_id=organization_id,
        connection_id=conn.id,
        actor_user_id=actor_user_id,
        settings=settings,
        ip_address=ip_address,
    )


def disconnect_aws_connection(
    db: Session,
    *,
    organization_id: uuid.UUID,
    connection_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    ip_address: str | None = None,
) -> AwsConnectionPublic:
    conn = get_aws_connection_or_404(
        db, organization_id=organization_id, connection_id=connection_id
    )
    conn.status = AwsConnectionStatus.DISCONNECTED.value
    conn.encrypted_metadata = None
    conn.last_error_code = None
    conn.last_error_message = None
    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="aws.connection_disconnected",
        resource_type="aws_connection",
        resource_id=str(conn.id),
        ip_address=ip_address,
        details={"aws_account_id": conn.aws_account_id},
    )
    db.commit()
    db.refresh(conn)
    return AwsConnectionPublic.model_validate(conn)
