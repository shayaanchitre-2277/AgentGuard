from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.config import get_settings
from app.db.models import Profile, Workspace, WorkspaceMember
from app.db.session import get_session
from app.db.workspaces import list_workspaces

router = APIRouter(prefix="/api/v1")


def verified_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(HTTPBearer(auto_error=False)),
) -> UUID:
    if not credentials:
        raise HTTPException(401, "Bearer token required")
    settings = get_settings()
    if not settings.SUPABASE_URL or not settings.SUPABASE_PUBLISHABLE_KEY:
        raise HTTPException(503, "Authentication unavailable")
    try:
        response = httpx.get(
            settings.SUPABASE_URL.rstrip("/") + "/auth/v1/user",
            headers={
                "Authorization": f"Bearer {credentials.credentials}",
                "apikey": settings.SUPABASE_PUBLISHABLE_KEY,
            },
            timeout=5,
        )
        if response.status_code in (401, 403):
            raise HTTPException(401, "Invalid token")
        response.raise_for_status()
        return UUID(response.json()["id"])
    except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError) as exc:
        raise HTTPException(503, "Authentication unavailable") from exc


class WorkspaceInput(BaseModel):
    name: str = Field(min_length=1, max_length=100, pattern=r"\S")


class WorkspaceView(WorkspaceInput):
    id: UUID
    owner_id: UUID


@router.get("/workspaces", response_model=list[WorkspaceView])
def workspaces(user: UUID = Depends(verified_user)):
    with get_session() as session:
        return list_workspaces(session, user)


@router.post("/workspaces", response_model=WorkspaceView, status_code=201)
def create_workspace(body: WorkspaceInput, user: UUID = Depends(verified_user)):
    with get_session() as session, session.begin():
        list_workspaces(session, user)
        if session.get(Profile, user) is None:
            session.add(Profile(id=user, display_name="Member"))
            session.flush()
        workspace = Workspace(name=body.name.strip(), owner_id=user)
        session.add(workspace)
        session.flush()
        return workspace


def run_scope(
    request: Request,
    workspace_id: UUID | None = Header(None, alias="X-Workspace-ID"),
    authorization: str | None = Header(None),
) -> UUID | None:
    if workspace_id is None:
        if authorization:
            raise HTTPException(400, "Select a workspace")
        return None
    from fastapi.security.utils import get_authorization_scheme_param

    scheme, token = get_authorization_scheme_param(authorization)
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Bearer token required")
    user = verified_user(HTTPAuthorizationCredentials(scheme=scheme, credentials=token))
    with get_session() as session:
        for workspace in list_workspaces(session, user):
            if workspace.id == workspace_id:
                if request.method == "POST" and workspace.owner_id != user:
                    role = session.scalar(
                        select(WorkspaceMember.role).where(
                            WorkspaceMember.workspace_id == workspace_id,
                            WorkspaceMember.user_id == user,
                        )
                    )
                    if role not in ("admin", "developer"):
                        raise HTTPException(403, "Read-only access")
                return workspace_id
    raise HTTPException(404, "Workspace unavailable")
