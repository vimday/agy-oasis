import { randomBytes } from 'node:crypto';
import { createCodedError, redactSensitiveText } from '../shared/security.js';
import { isValidConversationId, type ExportTurn } from './markdown-export.js';

export interface SessionForkRequest {
  sourceConversationId: string;
  targetTurnNumber: number;
  turns: ReadonlyArray<ExportTurn>;
  title?: string;
  workspacePath?: string;
}

export interface SessionForkRpcPayload {
  action: 'session.fork';
  forkId: string;
  sourceConversationId: string;
  targetTurnNumber: number;
  title: string;
  workspacePath?: string;
  contextSeedMarkdown: string;
  preservedTurns: number;
  createdAtMs: number;
}

export interface EditResendRequest {
  conversationId: string;
  turnNumber: number;
  rollbackStepIndex: number;
  editedPrompt: string;
  preserveAttachments?: boolean;
}

export interface EditResendRpcPayload {
  action: 'session.editResend';
  conversationId: string;
  turnNumber: number;
  rollbackStepIndex: number;
  editedPrompt: string;
  preserveAttachments: boolean;
  requestedAtMs: number;
}

export interface SideQuestionPromotionRequest {
  parentConversationId: string;
  question: string;
  answer: string;
  selectedContext?: string;
  parentStepIndex?: number;
  workspacePath?: string;
}

export interface SideQuestionPromotionRpcPayload {
  action: 'session.promoteSideQuestion';
  promotionId: string;
  parentConversationId: string;
  parentStepIndex?: number;
  workspacePath?: string;
  seedPrompt: string;
  title: string;
  createdAtMs: number;
}

export function buildSessionForkPayload(input: SessionForkRequest, now = Date.now()): SessionForkRpcPayload {
  if (!isValidConversationId(input.sourceConversationId)) {
    throw createCodedError('INVALID_CONVERSATION_ID', 'Invalid source conversation ID');
  }
  if (!Number.isInteger(input.targetTurnNumber) || input.targetTurnNumber < 1) {
    throw createCodedError('INVALID_TURN_NUMBER', 'Target turn number must be a positive integer');
  }
  const preserved = input.turns.filter((t) => t.turnNumber <= input.targetTurnNumber);
  const lines: string[] = [
    `<!-- Forked from conversation ${input.sourceConversationId} at turn ${input.targetTurnNumber} -->`,
  ];
  for (const t of preserved) {
    lines.push(`### Turn ${t.turnNumber} — User\n${t.prompt}`);
    if (t.assistantMessages.length) {
      lines.push(`### Turn ${t.turnNumber} — Assistant\n${t.assistantMessages.join('\n\n')}`);
    }
  }
  const title = (input.title?.trim() || `Fork: ${preserved[0]?.prompt.slice(0, 60) || input.sourceConversationId}`).slice(0, 120);
  return {
    action: 'session.fork',
    forkId: `fork_${randomBytes(6).toString('hex')}`,
    sourceConversationId: input.sourceConversationId,
    targetTurnNumber: input.targetTurnNumber,
    title,
    ...(input.workspacePath ? { workspacePath: input.workspacePath } : {}),
    contextSeedMarkdown: lines.join('\n\n'),
    preservedTurns: preserved.length,
    createdAtMs: now,
  };
}

export function buildEditResendPayload(input: EditResendRequest, now = Date.now()): EditResendRpcPayload {
  if (!isValidConversationId(input.conversationId)) {
    throw createCodedError('INVALID_CONVERSATION_ID', 'Invalid conversation ID');
  }
  if (!Number.isInteger(input.turnNumber) || input.turnNumber < 1) {
    throw createCodedError('INVALID_TURN_NUMBER', 'Turn number must be a positive integer');
  }
  if (!Number.isInteger(input.rollbackStepIndex) || input.rollbackStepIndex < -1) {
    throw createCodedError('INVALID_STEP_INDEX', 'Rollback step index must be an integer >= -1');
  }
  const editedPrompt = input.editedPrompt.trim();
  if (!editedPrompt) throw createCodedError('EMPTY_PROMPT', 'Edited prompt cannot be empty');
  return {
    action: 'session.editResend',
    conversationId: input.conversationId,
    turnNumber: input.turnNumber,
    rollbackStepIndex: input.rollbackStepIndex,
    editedPrompt,
    preserveAttachments: input.preserveAttachments !== false,
    requestedAtMs: now,
  };
}

export function buildSideQuestionPromotionPayload(
  input: SideQuestionPromotionRequest,
  now = Date.now(),
): SideQuestionPromotionRpcPayload {
  if (!isValidConversationId(input.parentConversationId)) {
    throw createCodedError('INVALID_CONVERSATION_ID', 'Invalid parent conversation ID');
  }
  const question = input.question.trim();
  if (!question) throw createCodedError('EMPTY_QUESTION', 'Side question text is required');
  const answer = input.answer.trim();
  const contextBlock = input.selectedContext?.trim()
    ? `\n\nSelected Context:\n${redactSensitiveText(input.selectedContext).slice(0, 4000)}`
    : '';
  const seedPrompt = [
    `Continuing promoted side-question from conversation ${input.parentConversationId}:`,
    `Question: ${question}`,
    answer ? `Initial Side Answer:\n${answer}` : '',
    contextBlock,
  ].filter(Boolean).join('\n\n');

  return {
    action: 'session.promoteSideQuestion',
    promotionId: `sq_${randomBytes(6).toString('hex')}`,
    parentConversationId: input.parentConversationId,
    ...(typeof input.parentStepIndex === 'number' ? { parentStepIndex: input.parentStepIndex } : {}),
    ...(input.workspacePath ? { workspacePath: input.workspacePath } : {}),
    seedPrompt,
    title: `Side Question: ${question.split(/\r?\n/)[0]!.slice(0, 80)}`,
    createdAtMs: now,
  };
}
