"use client";

import { Box, Button, Typography } from "@mui/material";
import PhoneIcon from "@mui/icons-material/Phone";
import PhoneMissedIcon from "@mui/icons-material/PhoneMissed";
import VideocamIcon from "@mui/icons-material/Videocam";
import type { UiMessage } from "@/src/common/interface/chat-interface";
import { getCallLogView } from "@/src/common/helpers/callLog";
import { startCall } from "@/src/common/action/call.action";
import { useCallStore } from "@/src/common/store/useCallStore";
import { useChatStore } from "@/src/common/store/useChatStore";

export default function CallLogCard({ message }: { message: UiMessage }) {
  const currentUserId = useChatStore((state) => state.currentUserId);
  const disabled = useCallStore((state) => state.active || state.isStarting || state.isEnding);
  const view = getCallLogView(message);
  const outgoing = message.senderId === currentUserId;
  const Icon = view.missed ? PhoneMissedIcon : view.type === "VIDEO" ? VideocamIcon : PhoneIcon;

  return (
    <Box data-message-id={message.messageId} data-testid="call-log-card" sx={{ display: "flex", justifyContent: outgoing ? "flex-end" : "flex-start", px: 2, py: 0.5 }}>
      <Box sx={{ minWidth: 240, maxWidth: "85%", borderRadius: 2.5, bgcolor: outgoing ? "#e5efff" : "#fff", boxShadow: "0 1px 2px #0000000d", overflow: "hidden" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, pt: 1.5, pb: 1 }}>
          <Icon sx={{ color: view.missed ? "#dc3545" : "#0aa879", fontSize: 28 }} />
          <Box>
            <Typography sx={{ fontSize: 15, fontWeight: 600, color: view.missed ? "#dc3545" : "#182230" }}>{view.title}</Typography>
            <Typography sx={{ fontSize: 12, color: "#758195", mt: 0.25 }}>{outgoing ? "Cuộc gọi đi" : "Cuộc gọi đến"} · {view.detail}</Typography>
          </Box>
        </Box>
        <Button fullWidth disabled={disabled} startIcon={view.type === "VIDEO" ? <VideocamIcon /> : <PhoneIcon />}
          onClick={() => { void startCall(message.conversationId, view.type); }}
          sx={{ borderTop: "1px solid #dbe3ed", borderRadius: 0, textTransform: "none", fontWeight: 600, py: 1 }}>
          Gọi lại
        </Button>
        <Typography sx={{ textAlign: "right", color: "#8694a7", fontSize: 11, px: 1.5, pb: 0.75 }}>
          {new Date(message.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
        </Typography>
      </Box>
    </Box>
  );
}
