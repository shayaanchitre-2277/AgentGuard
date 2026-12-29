from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db.models import Workspace, WorkspaceMember


def list_workspaces(session: Session, user_id: UUID) -> list[Workspace]:
    """Use the verified caller's identity for this transaction only."""
    if session.get_bind().dialect.name == "postgresql":
        session.execute(
            text("SELECT set_config('agentguard.user_id', :uid, true)"), {"uid": str(user_id)}
        )
    memberships = select(WorkspaceMember.workspace_id).where(WorkspaceMember.user_id == user_id)
    statement = (
        select(Workspace)
        .where((Workspace.owner_id == user_id) | Workspace.id.in_(memberships))
        .order_by(Workspace.name, Workspace.id)
    )
    return list(session.scalars(statement))
