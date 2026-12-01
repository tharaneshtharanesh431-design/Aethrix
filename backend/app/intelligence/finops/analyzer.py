from __future__ import annotations

from datetime import date, timedelta
from typing import Any

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

from app.models.inventory import AwsResource


def detect_statistical_cost_anomalies(
    rows: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Use Pandas/NumPy robust baseline z-score over daily service cost series."""
    if not rows:
        return []
    df = pd.DataFrame(rows)
    if df.empty or "period_date" not in df or "service" not in df or "unblended_cost" not in df:
        return []

    anomalies: list[dict[str, Any]] = []
    grouped = df.groupby(["service", "region"], as_index=False)
    for _, grp in grouped:
        if len(grp) < 4:
            continue
        series = grp.sort_values("period_date")
        costs = series["unblended_cost"].astype(float).to_numpy()
        baseline = costs[:-1]
        latest = float(costs[-1])
        mean = float(np.mean(baseline))
        std = float(np.std(baseline))
        if std < 1e-6:
            if mean > 1.0 and latest > mean * 1.5:
                z = (latest - mean) / max(mean * 0.1, 1.0)
            else:
                continue
        else:
            z = (latest - mean) / std

        impact = latest - mean
        if z >= 2.0 and impact >= 5.0:
            latest_row = series.iloc[-1]
            severity = "HIGH" if z >= 3.5 or impact >= 200.0 else "MEDIUM"
            confidence = float(min(0.98, 0.55 + (z - 2.0) * 0.12))
            anomalies.append(
                {
                    "aws_connection_id": latest_row["aws_connection_id"],
                    "aws_account_id": latest_row["aws_account_id"],
                    "anomaly_date": latest_row["period_date"],
                    "service": str(latest_row["service"]),
                    "region": str(latest_row["region"]),
                    "expected_cost": round(mean, 2),
                    "actual_cost": round(latest, 2),
                    "impact_usd": round(impact, 2),
                    "severity": severity,
                    "confidence": round(confidence, 2),
                    "evidence": {
                        "method": "statistical_baseline_zscore",
                        "baseline_days": len(baseline),
                        "baseline_mean_usd": round(mean, 2),
                        "baseline_std_usd": round(std, 2),
                        "z_score": round(float(z), 2),
                    },
                }
            )
    return anomalies


def forecast_monthly_spend(daily_totals: list[tuple[date, float]], horizon_days: int = 30) -> dict[str, Any]:
    """Produce a transparent linear trend forecast from historical daily billing points."""
    if len(daily_totals) < 3:
        return {
            "available": False,
            "points": [],
            "projected_total_usd": None,
            "method": "insufficient_history",
            "message": "At least 3 days of AWS Cost Explorer history are required to compute a spend forecast.",
        }

    ordered = sorted(daily_totals, key=lambda x: x[0])
    x = np.arange(len(ordered), dtype=float).reshape(-1, 1)
    y = np.array([max(0.0, float(v)) for _, v in ordered], dtype=float)
    model = LinearRegression()
    model.fit(x, y)

    residuals = y - model.predict(x)
    rmse = float(np.sqrt(np.mean(residuals**2))) if len(residuals) else 0.0

    last_date = ordered[-1][0]
    future_points: list[dict[str, Any]] = []
    projected_sum = 0.0
    for step in range(1, horizon_days + 1):
        idx = np.array([[len(ordered) - 1 + step]], dtype=float)
        pred = max(0.0, float(model.predict(idx)[0]))
        projected_sum += pred
        future_points.append(
            {
                "date": (last_date + timedelta(days=step)).isoformat(),
                "projected_usd": round(pred, 2),
                "upper_bound_usd": round(pred + 1.645 * rmse, 2),
                "lower_bound_usd": round(max(0.0, pred - 1.645 * rmse), 2),
            }
        )

    return {
        "available": True,
        "points": future_points,
        "projected_total_usd": round(projected_sum, 2),
        "method": "linear_regression_trend",
        "message": "Forecast derived from historical daily unblended cost observations.",
    }


def derive_resource_optimization_recommendations(
    resources: list[AwsResource],
) -> list[dict[str, Any]]:
    """Generate evidence-backed FinOps recommendations strictly from discovered AWS inventory."""
    recs: list[dict[str, Any]] = []
    for res in resources:
        if res.status == "REMOVED":
            continue
        cfg = res.configuration or {}
        if res.resource_type == "ec2:ebs_volume":
            attachments = cfg.get("attachments") or []
            state = str(cfg.get("state", "")).lower()
            size_gb = float(cfg.get("size_gb") or 0)
            if (state == "available" or len(attachments) == 0) and size_gb > 0:
                est = round(size_gb * 0.08, 2)
                recs.append(
                    {
                        "aws_connection_id": res.aws_connection_id,
                        "aws_resource_id": res.id,
                        "resource_ref": res.resource_id,
                        "category": "UNATTACHED_EBS_VOLUME",
                        "finding": f"EBS volume {res.resource_id} ({size_gb:.0f} GB {cfg.get('volume_type', 'gp2/gp3')}) has zero active EC2 attachments.",
                        "evidence": {
                            "resource_id": res.resource_id,
                            "region": res.region,
                            "state": cfg.get("state"),
                            "size_gb": size_gb,
                            "attachments": attachments,
                        },
                        "estimated_monthly_savings_usd": est,
                        "confidence": 0.85,
                        "recommendation": "Verify if volume snapshots exist, then archive snapshot and decommission unattached EBS volume via human change review.",
                        "risk": "LOW",
                    }
                )
        elif res.resource_type == "ec2:instance":
            inst_state = str(cfg.get("state", res.status)).lower()
            if inst_state == "stopped":
                recs.append(
                    {
                        "aws_connection_id": res.aws_connection_id,
                        "aws_resource_id": res.id,
                        "resource_ref": res.resource_id,
                        "category": "STOPPED_EC2_WITH_STORAGE",
                        "finding": f"EC2 instance {res.resource_name} ({res.resource_id}, {cfg.get('instance_type')}) is in stopped state while retaining provisioned EBS charges.",
                        "evidence": {
                            "resource_id": res.resource_id,
                            "region": res.region,
                            "state": inst_state,
                            "instance_type": cfg.get("instance_type"),
                        },
                        "estimated_monthly_savings_usd": 12.0,
                        "confidence": 0.65,
                        "recommendation": "Confirm with workload owner whether instance is retired; create AMI backup and terminate if unused.",
                        "risk": "MEDIUM",
                    }
                )
        elif res.resource_type == "rds:db_instance":
            if not bool(cfg.get("multi_az", False)) and str(res.tags.get("Env", "")).lower() in {"dev", "staging", "sandbox"}:
                recs.append(
                    {
                        "aws_connection_id": res.aws_connection_id,
                        "aws_resource_id": res.id,
                        "resource_ref": res.resource_id,
                        "category": "NON_PROD_RDS_SCHEDULE",
                        "finding": f"Non-production RDS instance {res.resource_id} ({cfg.get('instance_class')}) appears tagged for {res.tags.get('Env')}.",
                        "evidence": {
                            "resource_id": res.resource_id,
                            "region": res.region,
                            "instance_class": cfg.get("instance_class"),
                            "env_tag": res.tags.get("Env"),
                        },
                        "estimated_monthly_savings_usd": 35.0,
                        "confidence": 0.60,
                        "recommendation": "Evaluate off-hours RDS stop/start schedule outside business hours with database owner.",
                        "risk": "LOW",
                    }
                )
    return recs
