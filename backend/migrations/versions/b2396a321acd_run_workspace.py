"""Keep legacy runs in the public demo scope."""

import sqlalchemy as sa
from alembic import op

revision = "b2396a321acd"
down_revision = "ae21b098de34"


def upgrade():
    op.add_column("runs", sa.Column("workspace_id", sa.Uuid(), sa.ForeignKey("workspaces.id")))
    op.create_index("ix_runs_workspace_id", "runs", ["workspace_id"])


def downgrade():
    if op.get_bind().scalar(
        sa.text("SELECT EXISTS (SELECT 1 FROM runs WHERE workspace_id IS NOT NULL)")
    ):
        raise RuntimeError("Archive private runs before removing workspace isolation")
    op.drop_index("ix_runs_workspace_id", table_name="runs")
    op.drop_column("runs", "workspace_id")
