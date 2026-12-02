import { Client, IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { handleCallSignal } from "../action/call.action";

const socketUrl =
  process.env.NEXT_PUBLIC_SOCKET_URL || "https://breezy-oblong-chip.ngrok-free.dev";

// SockJS XHR handshakes need this header when using the ngrok free tunnel.
const ensureNgrokHeadersOnXhr = () => {
  if (typeof window === "undefined") return;
  const proto = XMLHttpRequest.prototype as any;
  if (proto.__ngrokPatched) return;
  proto.__ngrokPatched = true;

  const originalOpen = proto.open;
  proto.open = function (this: any, ...args: any[]) {
    this.__ngrokUrl = String(args[1] ?? "");
    return originalOpen.apply(this, args);
  };

  const originalSend = proto.send;
  proto.send = function (this: any, ...args: any[]) {
    if (typeof this.__ngrokUrl === "string" && this.__ngrokUrl.includes("ngrok-free")) {
      try {
        this.setRequestHeader("ngrok-skip-browser-warning", "true");
      } catch {}
    }
    return originalSend.apply(this, args);
  };
};

let stompClient: Client | null = null;
let currentUserId: string | null = null;
const conversationSubscriptions = new Map<string, Map<string, any>>();
const OUTBOX_LIMIT = 50;
const pendingOutbox: Array<{ destination: string; body: any }> = [];
const pendingConversationSubscriptions = new Set<string>();

const dispatchCallSignalMessage = (rawBody: string, conversationId: string) => {
  try {
    const callData = { ...JSON.parse(rawBody), conversation_id: conversationId };
    if (callData.sender_id === currentUserId) return;
    if (callData.type === "incoming_call" || callData.type === "incoming_group_call") {
      if (callData.type === "incoming_group_call") {
        window.dispatchEvent(new CustomEvent("group-call:updated", { detail: callData }));
      }
      window.dispatchEvent(new CustomEvent("call:incoming", { detail: callData }));
    } else if (callData.type === "hangup") {
      window.dispatchEvent(new CustomEvent("call:hangup", { detail: callData }));
      handleCallSignal(callData);
    } else if (
      callData.type === "sfu-peer-joined" ||
      callData.type === "sfu-peer-left" ||
      callData.type === "sfu-active-speaker" ||
      callData.type === "sfu-transport-state"
    ) {
      window.dispatchEvent(new CustomEvent("sfu:signal", { detail: callData }));
    } else {
      handleCallSignal(callData);
    }
  } catch (err) {
    console.error("Failed to parse call event:", err);
  }
};

const dispatchChatEvent = (eventName: string, body: string) => {
  try {
    const data = JSON.parse(body);
    const event = new CustomEvent(eventName, { detail: data });
    window.dispatchEvent(event);
  } catch (err) {
    console.error(`Failed to parse ${eventName} event:`, err);
  }
};

export const connectSocket = (accessToken?: string, userId?: string) => {
  const nextUserId = userId || null;
  if (stompClient && currentUserId !== nextUserId) {
    disconnectSocket();
  }
  currentUserId = nextUserId;

  if (stompClient && (stompClient.connected || stompClient.active)) {
    return stompClient;
  }

  if (stompClient) {
    try {
      stompClient.deactivate();
    } catch {}
    stompClient = null;
  }

  stompClient = new Client({
    webSocketFactory: () => {
      ensureNgrokHeadersOnXhr();
      return new SockJS(`${socketUrl}/ws`);
    },
    connectHeaders: {
      Authorization: accessToken ? `Bearer ${accessToken}` : "",
    },
    debug: (str) => console.log("[STOMP]", str),
    reconnectDelay: 5000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    onConnect: () => {
      console.log("[STOMP] CONNECTED successfully!");
      console.log("[STOMP] currentUserId:", currentUserId);
      while (pendingOutbox.length > 0) {
        const queued = pendingOutbox.shift()!;
        try {
          stompClient?.publish({ destination: queued.destination, body: JSON.stringify(queued.body) });
        } catch (err) {
          console.error("[STOMP] Failed to flush queued message:", err);
        }
      }
      window.dispatchEvent(new CustomEvent("socket:connect"));

      if (currentUserId) {
        stompClient?.subscribe("/user/queue/friends", (message: IMessage) => {
          dispatchChatEvent("friend:updated", message.body);
        });

        stompClient?.subscribe(
          "/user/queue/messages",
          (message: IMessage) => {
            dispatchChatEvent("chat:new", message.body);
          },
        );

        stompClient?.subscribe(
          `/topic/user-messages/${currentUserId}`,
          (message: IMessage) => {
            dispatchChatEvent("chat:new", message.body);
          },
        );

        stompClient?.subscribe(
          "/user/queue/conversations",
          (message: IMessage) => {
            dispatchChatEvent("conversation:created", message.body);
          },
        );

        stompClient?.subscribe(
          "/topic/new-conversations",
          (message: IMessage) => {
            try {
              const data = JSON.parse(message.body);
              console.log("[new-conversations raw]", JSON.stringify(data));
              const event = new CustomEvent("conversation:created", { detail: data });
              window.dispatchEvent(event);
            } catch (err) {
              console.error("Failed to parse conversation notification:", err);
            }
          },
        );

        stompClient?.subscribe(
          `/topic/user-conversations/${currentUserId}`,
          (message: IMessage) => {
            try {
              const data = JSON.parse(message.body);
              if (data.type === "MEMBER_REMOVED") {
                const event = new CustomEvent("conversation:removed", { detail: data });
                window.dispatchEvent(event);
              }
            } catch (err) {
              console.error("Failed to parse user conversation event:", err);
            }
          },
        );

        stompClient?.subscribe(
          "/topic/user-updates",
          (message: IMessage) => {
            try {
              const data = JSON.parse(message.body);
              window.dispatchEvent(new CustomEvent("user:updated", { detail: data }));
            } catch (err) {
              console.error("Failed to parse user update:", err);
            }
          },
        );

        stompClient?.subscribe(
          "/topic/presence-updates",
          (message: IMessage) => {
            console.log('[STOMP presence-updates] raw message.body:', message.body);
            try {
              const data = JSON.parse(message.body);
              console.log('[STOMP presence-updates] parsed:', JSON.stringify(data));
              const event = new CustomEvent("presence:update", {
                detail: data,
              });
              window.dispatchEvent(event);
            } catch (err) {
              console.error("Failed to parse presence update:", err);
            }
          },
        );

        stompClient?.subscribe(
          "/user/queue/calls",
          (message: IMessage) => {
            try {
              const data = JSON.parse(message.body);
              console.log('[STOMP incoming call]', data);
              if (
                data.type === "call_ended" ||
                data.type === "call_rejected" ||
                data.type === "call_cancelled"
              ) {
                window.dispatchEvent(new CustomEvent("call:hangup", { detail: data }));
                window.dispatchEvent(new CustomEvent("group-call:updated", { detail: data }));
                handleCallSignal({
                  type: "hangup",
                  sender_id: data.started_by,
                  conversation_id: data.conversation_id,
                  call_id: data.call_id,
                });
                return;
              }
              const convId = data.conversation_id;
              if (convId) {
                subscribeIfMissing(convId, "call", `/topic/conv.${convId}/call`, (msg: IMessage) => {
                  dispatchCallSignalMessage(msg.body, convId);
                });
                if (data.type === "incoming_call") {
                  sendSocketMessage("/app/call.ready", { conversation_id: convId, call_id: data.call_id });
                }
              }
              if (data.type === "incoming_group_call") {
                window.dispatchEvent(new CustomEvent("group-call:updated", { detail: data }));
              }
              const event = new CustomEvent("call:incoming", { detail: data });
              window.dispatchEvent(event);
            } catch (err) {
              console.error("Failed to parse incoming call:", err);
            }
          },
        );
      }

      const previousConversationIds = Array.from(new Set([
        ...Array.from(conversationSubscriptions.keys()),
        ...Array.from(pendingConversationSubscriptions),
      ]));
      conversationSubscriptions.clear();
      previousConversationIds.forEach((conversationId) => {
        subscribeToConversation(conversationId);
        sendSocketMessage("/app/chat/join", { conversation_id: conversationId });
      });
    },
    onStompError: (frame) => {
      console.error("STOMP error:", frame.headers["message"]);
      const event = new CustomEvent("socket:error", {
        detail: { message: frame.headers["message"] },
      });
      window.dispatchEvent(event);
    },
    onWebSocketClose: (event) => {
      console.log("STOMP disconnected:", event.reason);
      const evt = new CustomEvent("socket:disconnect", {
        detail: event.reason,
      });
      window.dispatchEvent(evt);
    },
  });

  stompClient.activate();
  return stompClient;
};

export const getSocket = () => stompClient;

export const updateSocketToken = (accessToken: string) => {
  if (!stompClient) return;
  const authorization = `Bearer ${accessToken}`;
  if (stompClient.connectHeaders.Authorization === authorization) return;
  stompClient.connectHeaders.Authorization = authorization;
  // Reconnect with the new JWT; onConnect restores conversation subscriptions.
  if (stompClient.active) stompClient.forceDisconnect();
};

export const disconnectSocket = () => {
  conversationSubscriptions.forEach((subs) => {
    subs.forEach((sub) => sub.unsubscribe());
  });
  conversationSubscriptions.clear();
  pendingConversationSubscriptions.clear();

  if (stompClient) {
    stompClient.deactivate();
    stompClient = null;
  }
  currentUserId = null;
};

export const sendSocketMessage = (destination: string, body: any): boolean => {
  if (!stompClient || !stompClient.connected) {
    if (pendingOutbox.length >= OUTBOX_LIMIT) pendingOutbox.shift();
    pendingOutbox.push({ destination, body });
    console.warn("[STOMP] Not connected - queued message for", destination);
    return false;
  }

  try {
    stompClient.publish({
      destination,
      body: JSON.stringify(body),
    });
    return true;
  } catch (error) {
    console.error("Failed to send STOMP message:", error);
    return false;
  }
};

function subscribeIfMissing(conversationId: string, key: string, destination: string, handler: (msg: IMessage) => void) {
  let subs = conversationSubscriptions.get(conversationId);
  if (!subs) {
    subs = new Map();
    conversationSubscriptions.set(conversationId, subs);
  }
  if (subs.has(key)) return;
  const sub = stompClient!.subscribe(destination, handler);
  subs.set(key, sub);
}

export const subscribeToConversation = (conversationId: string) => {
  if (!conversationId) return;
  pendingConversationSubscriptions.add(conversationId);
  if (!stompClient || !stompClient.connected) return;

  subscribeIfMissing(conversationId, "typing", `/topic/conv.${conversationId}/typing`, (message) => {
    try {
      const data = JSON.parse(message.body);
      const eventName = data.typing ? "chat:typing" : "chat:stop_typing";
      const event = new CustomEvent(eventName, { detail: data });
      window.dispatchEvent(event);
    } catch (err) {
      console.error("Failed to parse typing event:", err);
    }
  });

  subscribeIfMissing(conversationId, "read", `/topic/conv.${conversationId}/read`, (message) => {
    try {
      const data = JSON.parse(message.body);
      const event = new CustomEvent("message:read", { detail: data });
      window.dispatchEvent(event);
    } catch (err) {
      console.error("Failed to parse read receipt:", err);
    }
  });

  subscribeIfMissing(conversationId, "delete", `/topic/conv.${conversationId}/delete`, (message) => {
    try {
      const data = JSON.parse(message.body);
      const event = new CustomEvent("chat:deleted", { detail: data });
      window.dispatchEvent(event);
    } catch (err) {
      console.error("Failed to parse delete event:", err);
    }
  });

  subscribeIfMissing(conversationId, "pin", `/topic/conv.${conversationId}/pin`, (message) => {
    try {
      const data = JSON.parse(message.body);
      const eventName = data.pinned ? "chat:pinned" : "chat:unpinned";
      const event = new CustomEvent(eventName, { detail: data });
      window.dispatchEvent(event);
    } catch (err) {
      console.error("Failed to parse pin event:", err);
    }
  });

  subscribeIfMissing(conversationId, "system", `/topic/conv.${conversationId}/system`, (message) => {
    try {
      const data = JSON.parse(message.body);
      const event = new CustomEvent("chat:system-message", { detail: data });
      window.dispatchEvent(event);
    } catch (err) {
      console.error("Failed to parse system event:", err);
    }
  });

  subscribeIfMissing(conversationId, "messages", `/topic/conv.${conversationId}/messages`, (message) => {
    try {
      const data = JSON.parse(message.body);
      const event = new CustomEvent("chat:new", { detail: data });
      window.dispatchEvent(event);
    } catch (err) {
      console.error("Failed to parse new message event:", err);
    }
  });

  subscribeIfMissing(conversationId, "reaction", `/topic/conv.${conversationId}/reaction`, (message) => {
    try {
      const data = JSON.parse(message.body);
      const event = new CustomEvent("chat:reaction", { detail: data });
      window.dispatchEvent(event);
    } catch (err) {
      console.error("Failed to parse reaction event:", err);
    }
  });

  subscribeIfMissing(conversationId, "call", `/topic/conv.${conversationId}/call`, (message) => {
    dispatchCallSignalMessage(message.body, conversationId);
  });
};

export const unsubscribeFromConversation = (conversationId: string) => {
  pendingConversationSubscriptions.delete(conversationId);
  const subs = conversationSubscriptions.get(conversationId);
  if (subs) {
    subs.forEach((sub) => {
      try {
        sub.unsubscribe();
      } catch {}
    });
    conversationSubscriptions.delete(conversationId);
  }
};

export const joinConversation = (conversationId: string) => {
  if (stompClient?.connected) {
    sendSocketMessage("/app/chat/join", {
      conversation_id: conversationId,
    });
  }
};

export const sendTyping = (conversationId: string) => {
  if (stompClient?.connected) {
    sendSocketMessage("/app/chat/typing", {
      conversation_id: conversationId,
    });
  }
};

export const stopTyping = (conversationId: string) => {
  if (stompClient?.connected) {
    sendSocketMessage("/app/chat/stop_typing", {
      conversation_id: conversationId,
    });
  }
};
