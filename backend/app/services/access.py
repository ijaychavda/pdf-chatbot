from __future__ import annotations

from sqlalchemy import or_, select

from app.models import Document, Workspace, WorkspaceMember


def accessible_documents_clause(user_id: str):
    """SQL predicate matching documents the user owns or can access via an active workspace."""
    member_workspaces = select(WorkspaceMember.workspace_id).where(WorkspaceMember.user_id == user_id)
    active_workspaces = select(Workspace.id).where(Workspace.id.in_(member_workspaces), Workspace.is_suspended.is_(False))
    return or_(Document.user_id == user_id, Document.workspace_id.in_(active_workspaces))
