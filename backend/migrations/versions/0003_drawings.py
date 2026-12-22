"""Store private drawing snapshots."""

from alembic import op
import sqlalchemy as sa

revision = "0003_drawings"
down_revision = "0002_password_accounts"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "drawings",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("owner_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(100), nullable=False),
        sa.Column("png", sa.LargeBinary, nullable=False),
    )
    op.create_index("ix_drawings_owner_id", "drawings", ["owner_id"])


def downgrade():
    op.drop_table("drawings")
