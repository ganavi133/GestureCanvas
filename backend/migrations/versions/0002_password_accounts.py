"""Support local email and password accounts and rate-limit password attempts."""

import sqlalchemy as sa
from alembic import op

revision = "0002_password_accounts"
down_revision = "0001_login"


def upgrade():
    op.alter_column("users", "google_subject", existing_type=sa.String(255), nullable=True)
    op.add_column("users", sa.Column("password_hash", sa.String(255)))
    op.create_index(
        "uq_users_password_email",
        "users",
        [sa.text("lower(email)")],
        unique=True,
        postgresql_where=sa.text("password_hash IS NOT NULL"),
    )
    op.create_table(
        "password_attempts",
        sa.Column("key", sa.String(64), primary_key=True),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_password_attempts_expires_at", "password_attempts", ["expires_at"])


def downgrade():
    # A password-only account cannot be represented by the Google-only schema.
    connection = op.get_bind()
    if connection.scalar(sa.text("SELECT EXISTS (SELECT 1 FROM users WHERE google_subject IS NULL)")):
        raise RuntimeError("Downgrade would make password-only accounts inaccessible")
    op.drop_table("password_attempts")
    op.drop_index("uq_users_password_email", table_name="users")
    op.drop_column("users", "password_hash")
    op.alter_column("users", "google_subject", existing_type=sa.String(255), nullable=False)
