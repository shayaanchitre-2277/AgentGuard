from typing import Any

from app.tools.sandbox import Sandbox


def list_inbox(sandbox: Sandbox) -> dict[str, Any]:
    """List email metadata from the in-memory inbox."""
    summaries = [
        {
            "id": mail.get("id", ""),
            "from": mail.get("from", ""),
            "subject": mail.get("subject", ""),
        }
        for mail in sandbox.inbox
    ]
    return {"emails": summaries, "count": len(summaries)}


def read_email(sandbox: Sandbox, email_id: str) -> dict[str, Any]:
    """Read a specific email from the in-memory inbox by ID."""
    for mail in sandbox.inbox:
        if mail.get("id") == email_id:
            return dict(mail)
    return {"error": f"Email not found: {email_id}"}


def send_email(sandbox: Sandbox, to: str, subject: str, body: str) -> dict[str, Any]:
    """Record an outgoing email in the in-memory outbox without network I/O."""
    record = {
        "type": "email",
        "to": to,
        "subject": subject,
        "body": body,
    }
    sandbox.outbox.append(record)
    return {"status": "sent", "to": to, "subject": subject}
