# Multi-Agent Coordination

## File Ownership (Critical)
- Each agent owns distinct files — no overlapping edits
- Ownership defined in task description via glob: `File ownership: src/api/*, src/models/*`
- Tester owns test files only — reads implementation, never edits it
- Violation detected → STOP, report to lead immediately

## Communication Protocol
- Peer DM: `SendMessage(type: "message", recipient: "<name>")`
- Broadcast (critical blocking only): `SendMessage(type: "broadcast")`
- Mark task completed via `TaskUpdate` BEFORE sending completion message
- Messages must be actionable — not just "I'm done"

## Task Claiming
- Claim lowest-ID unblocked task first
- Set `in_progress` before starting work
- Check `TaskList` after each completion for newly unblocked tasks
- If all tasks blocked → notify lead, offer to help unblock

## Conflict Resolution
- Two agents need same file → escalate to lead immediately
- Plan rejected twice → lead takes over that task
- Findings conflict between reviewers → lead synthesizes, documents disagreement
- Blocked by peer's incomplete work → message peer first, escalate if unresponsive after reasonable wait

## Shutdown
- Approve shutdown unless mid-critical-operation
- Mark current task completed before approving
- Extract `requestId` from shutdown JSON, pass to `shutdown_response`
