"""Workspace ownership and private membership records."""

import sqlalchemy as sa
from alembic import op

revision = "ae21b098de34"
down_revision = "9a0b41773efa"


def upgrade():
    op.create_table(
        "profiles",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("display_name", sa.String(100), nullable=False),
    )
    op.create_table(
        "workspaces",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("owner_id", sa.Uuid(), sa.ForeignKey("profiles.id"), nullable=False, index=True),
    )
    op.create_table(
        "workspace_members",
        sa.Column(
            "workspace_id",
            sa.Uuid(),
            sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("profiles.id"), primary_key=True, index=True),
        sa.Column("role", sa.String(16), nullable=False),
        sa.CheckConstraint("role IN ('admin','developer','viewer')"),
    )
    actor = "nullif(current_setting('agentguard.user_id', true), '')::uuid"
    for table in ("profiles", "workspaces", "workspace_members"):
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
    op.execute(f"CREATE POLICY own_profile ON profiles USING (id = {actor})")
    op.execute(f"CREATE POLICY create_profile ON profiles FOR INSERT WITH CHECK (id = {actor})")
    op.execute(
        f"CREATE POLICY own_membership ON workspace_members FOR SELECT USING (user_id = {actor})"
    )
    op.execute(f"CREATE POLICY owned ON workspaces USING (owner_id = {actor})")
    op.execute(
        f"CREATE POLICY create_workspace ON workspaces FOR INSERT WITH CHECK (owner_id = {actor})"
    )
    op.execute(
        "CREATE POLICY shared ON workspaces FOR SELECT USING "
        "(id IN (SELECT workspace_id FROM workspace_members))"
    )


def downgrade():
    op.drop_table("workspace_members")
    op.drop_table("workspaces")
    op.drop_table("profiles")
