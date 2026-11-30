import { callService } from "../service/call-service";

export interface ActiveGroupCall {
  sessionId: string;
  sfuRoomId: string;
  type: "AUDIO" | "VIDEO";
}

export function watchActiveGroupCall(
  conversationId: string,
  onChange: (call: ActiveGroupCall | null) => void,
) {
  let disposed = false;
  let revision = 0;
  let current: ActiveGroupCall | null = null;
  const endedIds = new Set<string>();

  const refresh = async () => {
    const requestRevision = ++revision;
    try {
      const response = await callService.getActiveGroupCall(conversationId);
      if (disposed || requestRevision !== revision) return;
      const session = response?.session;
      const hasParticipants = response?.participants?.some((p) => !p.leftAt);
      current = session?.id && session.sfuRoomId && session.status === "ACTIVE"
        && hasParticipants && !endedIds.has(session.id)
        ? { sessionId: session.id, sfuRoomId: session.sfuRoomId, type: session.type === "VIDEO" ? "VIDEO" : "AUDIO" }
        : null;
      onChange(current);
    } catch {
      // Keep the last known state during temporary network failures; polling retries it.
    }
  };

  const handleCallEvent = (event: Event) => {
    const detail = (event as CustomEvent).detail;
    if (detail?.conversation_id && detail.conversation_id !== conversationId) return;
    if (["call_ended", "call_cancelled", "call_rejected"].includes(detail?.type) && detail.call_id) {
      endedIds.add(detail.call_id);
      ++revision;
      if (current?.sessionId === detail.call_id) {
        current = null;
        onChange(null);
      }
    }
    void refresh();
  };
  const handleRefresh = () => { void refresh(); };

  void refresh();
  const timer = window.setInterval(handleRefresh, 5000);
  window.addEventListener("group-call:updated", handleCallEvent);
  window.addEventListener("sfu:signal", handleCallEvent);
  window.addEventListener("socket:connect", handleRefresh);
  window.addEventListener("focus", handleRefresh);

  return () => {
    disposed = true;
    window.clearInterval(timer);
    window.removeEventListener("group-call:updated", handleCallEvent);
    window.removeEventListener("sfu:signal", handleCallEvent);
    window.removeEventListener("socket:connect", handleRefresh);
    window.removeEventListener("focus", handleRefresh);
  };
}
