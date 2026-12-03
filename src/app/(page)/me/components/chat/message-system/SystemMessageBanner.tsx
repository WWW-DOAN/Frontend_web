"use client";

import { Box, Button, Typography } from "@mui/material";
import PollOutlinedIcon from "@mui/icons-material/PollOutlined";
import { styled } from "@mui/material/styles";
import { UiMessage } from "@/src/common/interface/chat-interface";
import { buildSystemMessageText } from "@/src/common/helpers/systemMessage.helpers";
import CallLogCard from "./CallLogCard";

interface Props {
  message: UiMessage;
  onOpenPoll?: (pollId: string) => void;
}

const Wrap = styled(Box)({
  display: "flex",
  justifyContent: "center",
  width: "100%",
  margin: "2px 0",
});

const Banner = styled(Box)({
  maxWidth: "70%",
  background: "var(--app-surface)",
  color: "var(--app-text-secondary)",
  fontSize: 12,
  lineHeight: 1.4,
  padding: "6px 16px",
  borderRadius: 999,
  textAlign: "center",
  wordBreak: "break-word",
});

const Text = styled(Typography)({
  fontSize: 12,
  color: "var(--app-text-secondary)",
  lineHeight: 1.4,
});

export default function SystemMessageBanner({ message, onOpenPoll }: Props) {
  if (message.system_event_type === "CALL_LOG" && message.metadata?.isGroup === false) {
    return <CallLogCard message={message} />;
  }
  const isPollActivity = ["POLL_VOTED", "POLL_VOTE_CHANGED", "POLL_VOTE_WITHDRAWN"].includes(message.system_event_type || "");
  const pollId = message.metadata?.poll_id;
  return (
    <Wrap data-message-id={message.messageId}>
      <Banner sx={isPollActivity ? { display: "flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 1, maxWidth: "90%" } : undefined}>
        {isPollActivity && <PollOutlinedIcon sx={{ fontSize: 18, color: "#22C55E", flexShrink: 0 }} />}
        <Text>{buildSystemMessageText(message)}</Text>
        {isPollActivity && typeof pollId === "string" && onOpenPoll && (
          <Button size="small" onClick={() => onOpenPoll(pollId)} sx={{ minWidth: 0, p: 0, fontSize: 12, textTransform: "none", color: "var(--app-accent)" }}>Xem</Button>
        )}
      </Banner>
    </Wrap>
  );
}
