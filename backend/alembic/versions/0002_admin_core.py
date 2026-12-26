"""Admin core: user roles/status/plan fields + audit log table.

Revision ID: 0002_admin_core
Revises: 0001_baseline
Create Date: 2026-12-23
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0002_admin_core"
down_revision = "0001_baseline"
branch_labels = None
depends_on = None

_USER_COLUMNS = (
    ("role", sa.String(24), False, "'user'"),
    ("status", sa.String(24), False, "'active'"),
    ("suspended_reason", sa.Text(), True, None),
    ("suspended_at", sa.DateTime(), True, None),
    ("plan_tier", sa.String(24), False, "'free'"),
    ("daily_chat_limit", sa.Integer(), True, None),
    ("daily_quiz_limit", sa.Integer(), True, None),
    ("max_file_mb_override", sa.Integer(), True, None),
    ("last_login_at", sa.DateTime(), True, None),
    ("last_active_at", sa.DateTime(), True, None),
    ("force_password_reset", sa.Boolean(), False, "false"),
    ("deleted_at", sa.DateTime(), True, None),
)


def upgrade() -> None:
    for name, col_type, nullable, server_default in _USER_COLUMNS:
        op.add_column(
            "users",
            sa.Column(
                name,
                col_type,
                nullable=nullable,
                server_default=sa.text(server_default) if server_default is not None else None,
            ),
        )
    op.create_index("ix_users_role", "users", ["role"])
    op.create_index("ix_users_status", "users", ["status"])
    op.create_index("ix_users_plan_tier", "users", ["plan_tier"])

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("actor_user_id", sa.String(36), nullable=True),
        sa.Column("actor_email", sa.String(320), nullable=True),
        sa.Column("action", sa.String(100), nullable=False),
        sa.Column("target_type", sa.String(64), nullable=False),
        sa.Column("target_id", sa.String(64), nullable=True),
        sa.Column("before_json", sa.JSON(), nullable=True),
        sa.Column("after_json", sa.JSON(), nullable=True),
        sa.Column("ip_address", sa.String(64), nullable=True),
        sa.Column("user_agent", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("idx_audit_logs_created_at", "audit_logs", ["created_at"])
    op.create_index("idx_audit_logs_actor", "audit_logs", ["actor_user_id"])
    op.create_index("idx_audit_logs_target", "audit_logs", ["target_type", "target_id"])


def downgrade() -> None:
    op.drop_index("idx_audit_logs_target", table_name="audit_logs")
    op.drop_index("idx_audit_logs_actor", table_name="audit_logs")
    op.drop_index("idx_audit_logs_created_at", table_name="audit_logs")
    op.drop_table("audit_logs")
    for index_name in ("ix_users_role", "ix_users_status", "ix_users_plan_tier"):
        op.drop_index(index_name, table_name="users")
    for name, _type, _nullable, _default in reversed(_USER_COLUMNS):
        op.drop_column("users", name)
