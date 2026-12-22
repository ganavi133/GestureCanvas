"""Add classroom rooms and individual student submissions."""

from alembic import op
import sqlalchemy as sa

revision = "0004_classroom"
down_revision = "0003_drawings"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "classroom_rooms",
        sa.Column("code", sa.String(24), primary_key=True),
        sa.Column("owner_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("prompt", sa.String(300), nullable=False),
    )
    op.create_index("ix_classroom_rooms_owner_id", "classroom_rooms", ["owner_id"])
    op.create_table(
        "classroom_submissions",
        sa.Column("room_code", sa.String(24), sa.ForeignKey("classroom_rooms.code", ondelete="CASCADE"), primary_key=True),
        sa.Column("student_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("png", sa.LargeBinary, nullable=False),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )


def downgrade():
    op.drop_table("classroom_submissions")
    op.drop_table("classroom_rooms")
