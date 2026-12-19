---
name: branch-session
description: Create a new Antigravity conversation branched cleanly from the full local transcript through a selected turn.
---

# Session Branching

When the user invokes `/branch-session` or asks to branch or fork the current conversation from an earlier turn:

1. Prefer Antigravity's native **Fork conversation** action in the conversation menu (or Oasis's in-composer Fork button when active), which invokes Antigravity's native `ForkConversation` operation against the current workspace.
2. When branching from a specific completed turn via CLI/sidecar, invoke Oasis's `session.fork` operation with the target `conversationId` and optional 1-based `turnNumber` (omit `turnNumber` to inherit the full history up to the latest turn).
3. Return the new conversation ID to the user. A native fork preserves stored steps, generation metadata, and tool calls/outputs without sending a new prompt to the model.
4. Do not substitute a manual markdown summary, replayed prompt, or `startConversation` for a true conversation fork.

A forked conversation shares the current workspace files and does not revert files or create a separate Git worktree.
