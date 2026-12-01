from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

import boto3
from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError

from app.core.config import Settings

AWS_ACCOUNT_ID_PATTERN = re.compile(r"^\d{12}$")
AWS_ROLE_ARN_PATTERN = re.compile(
    r"^arn:(aws|aws-us-gov|aws-cn):iam::(\d{12}):role\/[A-Za-z0-9+=,.@_\-\/]{1,128}$"
)


class AwsStsIntegrationError(Exception):
    def __init__(
        self,
        *,
        status_code: int,
        code: str,
        message: str,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


@dataclass
class StsTemporaryCredentials:
    access_key_id: str
    secret_access_key: str
    session_token: str
    expiration_iso: str


@dataclass
class StsVerificationResult:
    aws_account_id: str
    caller_arn: str
    assumed_user_id: str
    role_arn: str
    session_name: str
    credentials: StsTemporaryCredentials


def validate_aws_account_and_role(aws_account_id: str, role_arn: str) -> tuple[str, str]:
    cleaned_account = aws_account_id.strip()
    cleaned_arn = role_arn.strip()
    if not AWS_ACCOUNT_ID_PATTERN.match(cleaned_account):
        raise AwsStsIntegrationError(
            status_code=422,
            code="INVALID_AWS_ACCOUNT_ID",
            message="AWS account ID must be a 12-digit numeric identifier.",
        )
    match = AWS_ROLE_ARN_PATTERN.match(cleaned_arn)
    if not match:
        raise AwsStsIntegrationError(
            status_code=422,
            code="INVALID_IAM_ROLE_ARN",
            message="Provide a valid IAM Role ARN (e.g. arn:aws:iam::123456789012:role/ArgyronReadOnlyIntelligenceRole).",
        )
    arn_account = match.group(2)
    if arn_account != cleaned_account:
        raise AwsStsIntegrationError(
            status_code=422,
            code="ACCOUNT_ROLE_MISMATCH",
            message="IAM Role ARN account number does not match the provided AWS account ID.",
        )
    return cleaned_account, cleaned_arn


def build_iam_trust_policy(*, external_id: str, argyron_account_id: str) -> dict[str, Any]:
    principal_arn = (
        f"arn:aws:iam::{argyron_account_id}:root"
        if argyron_account_id.strip()
        else "<ARGYRON_CONTROL_PLANE_ACCOUNT_ARN>"
    )
    return {
        "Version": "2012-10-17",
        "Statement": [
            {
                "Sid": "AllowArgyronReadOnlyAssumeRole",
                "Effect": "Allow",
                "Principal": {"AWS": principal_arn},
                "Action": "sts:AssumeRole",
                "Condition": {"StringEquals": {"sts:ExternalId": external_id}},
            }
        ],
    }


def build_least_privilege_permissions_policy() -> dict[str, Any]:
    return {
        "Version": "2012-10-17",
        "Statement": [
            {
                "Sid": "ArgyronReadOnlyCloudIntelligence",
                "Effect": "Allow",
                "Action": [
                    "sts:GetCallerIdentity",
                    "ec2:DescribeRegions",
                    "ec2:DescribeInstances",
                    "ec2:DescribeVolumes",
                    "ec2:DescribeVpcs",
                    "ec2:DescribeSubnets",
                    "ec2:DescribeSecurityGroups",
                    "elasticloadbalancing:DescribeLoadBalancers",
                    "elasticloadbalancing:DescribeTargetGroups",
                    "rds:DescribeDBInstances",
                    "s3:ListAllMyBuckets",
                    "s3:GetBucketLocation",
                    "s3:GetBucketPublicAccessBlock",
                    "s3:GetEncryptionConfiguration",
                    "lambda:ListFunctions",
                    "ecs:ListClusters",
                    "ecs:DescribeClusters",
                    "ecs:ListServices",
                    "ecs:DescribeServices",
                    "eks:ListClusters",
                    "eks:DescribeCluster",
                    "iam:ListRoles",
                    "iam:ListPolicies",
                    "iam:ListUsers",
                    "iam:GetAccountSummary",
                    "tag:GetResources",
                    "route53:ListHostedZones",
                    "cloudwatch:DescribeAlarms",
                    "cloudwatch:GetMetricData",
                    "cloudwatch:GetMetricStatistics",
                    "logs:DescribeLogGroups",
                    "securityhub:GetFindings",
                    "config:DescribeComplianceByConfigRule",
                    "cloudtrail:LookupEvents",
                    "ce:GetCostAndUsage",
                    "ce:GetCostForecast",
                    "ce:GetAnomalies",
                    "budgets:DescribeBudgets",
                ],
                "Resource": "*",
            }
        ],
    }


class AwsStsService:
    """Validates cross-account IAM Role delegation exclusively via short-lived STS tokens."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def _base_sts_client(self, region: str) -> Any:
        return boto3.client("sts", region_name=region or self._settings.aws_region)

    def _scoped_client(
        self,
        service_name: str,
        *,
        creds: StsTemporaryCredentials,
        region: str,
    ) -> Any:
        return boto3.client(
            service_name,
            region_name=region,
            aws_access_key_id=creds.access_key_id,
            aws_secret_access_key=creds.secret_access_key,
            aws_session_token=creds.session_token,
        )

    def assume_and_verify_role(
        self,
        *,
        aws_account_id: str,
        role_arn: str,
        external_id: str,
        session_name: str,
        region: str = "us-east-1",
    ) -> StsVerificationResult:
        cleaned_account, cleaned_arn = validate_aws_account_and_role(
            aws_account_id, role_arn
        )
        safe_session_name = re.sub(r"[^A-Za-z0-9_=,.@-]", "-", session_name)[:64]

        try:
            sts = self._base_sts_client(region)
            assumed = sts.assume_role(
                RoleArn=cleaned_arn,
                RoleSessionName=safe_session_name,
                ExternalId=external_id,
                DurationSeconds=900,
            )
            raw_creds = assumed.get("Credentials") or {}
            temp_creds = StsTemporaryCredentials(
                access_key_id=str(raw_creds["AccessKeyId"]),
                secret_access_key=str(raw_creds["SecretAccessKey"]),
                session_token=str(raw_creds["SessionToken"]),
                expiration_iso=str(raw_creds.get("Expiration", "")),
            )
            scoped_sts = self._scoped_client("sts", creds=temp_creds, region=region)
            identity = scoped_sts.get_caller_identity()
        except NoCredentialsError as exc:
            raise AwsStsIntegrationError(
                status_code=503,
                code="AWS_RUNTIME_CREDENTIALS_MISSING",
                message=(
                    "ARGYRON backend runtime lacks AWS credentials required to call STS AssumeRole. "
                    "Configure an IAM role or AWS runtime credentials on the ARGYRON backend host."
                ),
            ) from exc
        except ClientError as exc:
            err_info = exc.response.get("Error", {}) if hasattr(exc, "response") else {}
            err_code = str(err_info.get("Code", "STS_CLIENT_ERROR"))
            raise AwsStsIntegrationError(
                status_code=422 if err_code in {"AccessDenied", "ValidationError", "MalformedPolicyDocument"} else 502,
                code=f"AWS_STS_{err_code.upper()}",
                message=f"STS role verification failed ({err_code}). Verify role trust policy, External ID, and permissions.",
            ) from exc
        except (BotoCoreError, KeyError) as exc:
            raise AwsStsIntegrationError(
                status_code=502,
                code="AWS_STS_HANDSHAKE_FAILED",
                message=f"AWS STS AssumeRole handshake failed ({exc.__class__.__name__}).",
            ) from exc

        verified_account = str(identity.get("Account", ""))
        if verified_account != cleaned_account:
            raise AwsStsIntegrationError(
                status_code=422,
                code="AWS_IDENTITY_ACCOUNT_MISMATCH",
                message="STS GetCallerIdentity returned an unexpected AWS account ID.",
            )

        return StsVerificationResult(
            aws_account_id=verified_account,
            caller_arn=str(identity.get("Arn", "")),
            assumed_user_id=str(identity.get("UserId", "")),
            role_arn=cleaned_arn,
            session_name=safe_session_name,
            credentials=temp_creds,
        )
