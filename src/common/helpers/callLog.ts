import type { UiMessage } from "../interface/chat-interface";

export function getCallLogView(message: UiMessage) {
  const metadata = message.metadata;
  const type = metadata?.callType === "VIDEO" ? "VIDEO" : "AUDIO";
  const missed = metadata?.status === "MISSED";
  const rejected = metadata?.status === "REJECTED";
  const duration = Math.max(0, Number(metadata?.duration) || 0);
  return {
    type,
    missed,
    title: missed ? "Cuộc gọi nhỡ" : rejected ? "Cuộc gọi bị từ chối" : type === "VIDEO" ? "Cuộc gọi video" : "Cuộc gọi thoại",
    detail: missed ? "Không trả lời" : rejected ? "Đã từ chối" : `${Math.floor(duration / 60)} phút ${duration % 60} giây`,
    isDirect: metadata?.isGroup === false,
  } as const;
}
