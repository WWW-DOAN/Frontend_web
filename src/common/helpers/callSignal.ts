export interface CallIdentity {
  conversationId: string | null;
  callId: string | null;
}

export interface CallSignal {
  conversation_id?: string;
  call_id?: string;
  sender_id?: string;
}

export function matchesCall(signal: CallSignal, call: CallIdentity): boolean {
  if (signal.conversation_id && signal.conversation_id !== call.conversationId) return false;
  if (signal.call_id) return signal.call_id === call.callId;
  // Older servers only identify the conversation. Never accept an unscoped signal.
  return Boolean(signal.conversation_id && signal.conversation_id === call.conversationId);
}
