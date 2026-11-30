import type { UiMessage } from "../interface/chat-interface";
import type { ConversationPoll } from "../interface/conversation-interface";

export const POLL_CARD_EVENT = "POLL_CARD";

export function buildPollTimeline(messages: UiMessage[], polls: ConversationPoll[]): UiMessage[] {
  const pollsById = new Map(polls.map(poll => [poll.id, poll]));
  const represented = new Set<string>();
  const timeline: UiMessage[] = [];

  const addPoll = (poll: ConversationPoll, createdAt: number, messageId = `poll-${poll.id}`) => {
    if (represented.has(poll.id)) return;
    represented.add(poll.id);
    timeline.push({
      messageId, conversationId: poll.conversationId, senderId: poll.createdBy,
      body: "", attachments: [], createdAt, isDeleted: false,
      type: "system", message_type: "system", system_event_type: POLL_CARD_EVENT,
      metadata: { poll_id: poll.id },
    });
  };

  for (const message of messages) {
    const attachedPolls: ConversationPoll[] = [];
    const attachments = message.attachments.filter(attachment => {
      const isPoll = attachment.type?.toLowerCase() === "poll"
        || (attachment.contentType || "").toLowerCase() === "application/poll";
      const poll = !message.isDeleted && isPoll && attachment.key ? pollsById.get(attachment.key) : undefined;
      if (!poll) return true;
      attachedPolls.push(poll);
      return false;
    });
    if (!attachedPolls.length) {
      timeline.push(message);
      continue;
    }
    const body = message.body.startsWith("[Bình chọn]") ? "" : message.body;
    const hasOtherContent = Boolean(body.trim() || attachments.length);
    if (hasOtherContent) timeline.push({ ...message, body, attachments });
    attachedPolls.forEach((poll, index) => addPoll(
      poll, message.createdAt, !hasOtherContent && index === 0 ? message.messageId : `poll-${poll.id}`,
    ));
  }

  // Polls created through the group board do not have a message attachment.
  for (const poll of polls) addPoll(poll, new Date(poll.createdAt).getTime());
  return timeline.sort((left, right) => left.createdAt - right.createdAt);
}
