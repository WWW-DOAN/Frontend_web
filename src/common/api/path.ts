export const API = {
    /* ================= AUTH ================= */
    API_AUTH_REGISTER: "/api/auth/register",
    API_AUTH_REGISTER_SEND_OTP: "/api/auth/register/send-otp",
    API_AUTH_REGISTER_VERIFY_OTP: "/api/auth/register/verify-otp",
    API_AUTH_LOGIN: "/api/auth/login",
    API_AUTH_LOGIN_SEND_OTP: "/api/auth/login/send-otp",
    API_AUTH_LOGIN_VERIFY_OTP: "/api/auth/login/verify-otp",
    API_AUTH_FORGOT_PASSWORD_SEND_OTP: "/api/auth/forgot-password/send-otp",
    API_AUTH_FORGOT_PASSWORD_RESET: "/api/auth/forgot-password/reset",
    API_AUTH_REFRESH: "/api/auth/refresh",
    API_AUTH_LOGOUT: "/api/auth/logout",
    API_AUTH_CHANGE_PASSWORD: "/api/auth/change-password",
    API_AUTH_RESET_PASSWORD: "/api/auth/forgot-password/reset",

    

    /* ================= USERS ================= */
    API_USERS_ME: "/api/users/me",
    API_USERS_UPDATE_ME: "/api/users/me",
    API_USERS_SEARCH: "/api/users/search",
    API_USERS_PUBLIC_PROFILE: (userId: string) =>
        `/api/users/${userId}`,

    /* ================= PRESENCE ================= */
    API_PRESENCE_ONLINE: "/api/presence/online",

    /* ================= FRIENDS ================= */
    API_FRIENDS_LIST: "/api/friends",
    API_FRIENDS_BLOCKED: "/api/friends/blocked",
    API_FRIENDS_PENDING: "/api/friends/requests/pending",
    API_FRIENDS_SENT: "/api/friends/requests/sent",
    API_FRIENDS_SEND_REQUEST: "/api/friends/requests",
    API_FRIENDS_RESPOND_REQUEST: (requestId: string) =>
        `/api/friends/requests/${requestId}`,
    API_FRIENDS_CANCEL_REQUEST: (requestId: string) =>
        `/api/friends/requests/${requestId}`,
    API_FRIENDS_REMOVE: (friendId: string) =>
        `/api/friends/${friendId}`,
    API_FRIENDS_BLOCK: (userId: string) =>
        `/api/friends/${userId}/block`,
    API_FRIENDS_UNBLOCK: (userId: string) =>
        `/api/friends/${userId}/block`,

    /* ================= CONVERSATIONS ================= */
    API_CONVERSATIONS_LIST: "/api/conversations",
    API_CONVERSATIONS_CREATE: "/api/conversations",
    API_CONVERSATIONS_DETAIL: (conversationId: string) =>
      `/api/conversations/${conversationId}`,
    API_SCHEDULED_MESSAGES: (conversationId: string) =>
      `/api/conversations/${conversationId}/scheduled-messages`,
    API_CONVERSATIONS_UPDATE: (conversationId: string) =>
        `/api/conversations/${conversationId}`,
    API_CONVERSATIONS_CREATE_GROUP: "/api/conversations/group",
    API_CONVERSATIONS_DIRECT: "/api/conversations/direct",
    
    // Member Management
    API_CONVERSATIONS_ADD_MEMBER: (conversationId: string) =>
        `/api/conversations/${conversationId}/members`,
    API_CONVERSATIONS_REMOVE_MEMBER: (conversationId: string, memberId: string) =>
        `/api/conversations/${conversationId}/members/${memberId}`,
    API_CONVERSATIONS_LEAVE: (conversationId: string) =>
        `/api/conversations/${conversationId}/leave`,
    API_CONVERSATIONS_MEMBERS: (conversationId: string) =>
        `/api/conversations/${conversationId}/members`,
    API_CONVERSATIONS_UPDATE_ROLE: (conversationId: string, memberId: string) =>
        `/api/conversations/${conversationId}/members/${memberId}/role`,
    API_CONVERSATIONS_TRANSFER_OWNERSHIP: (conversationId: string) =>
        `/api/conversations/${conversationId}/transfer-ownership`,
    API_CONVERSATIONS_SETTINGS: (conversationId: string) =>
        `/api/conversations/${conversationId}/settings`,
    API_CONVERSATIONS_READ: (conversationId: string) =>
        `/api/conversations/${conversationId}/read`,
    
    // Pin Management
    API_CONVERSATIONS_PIN: (conversationId: string) =>
        `/api/conversations/${conversationId}/pin`,
    API_CONVERSATIONS_UNPIN: (conversationId: string) =>
        `/api/conversations/${conversationId}/pin`,
    
    // Group Settings
    API_CONVERSATIONS_GROUP_SETTINGS: (conversationId: string) =>
        `/api/conversations/${conversationId}/group-settings`,
    API_CONVERSATIONS_DISBAND: (conversationId: string) =>
        `/api/conversations/${conversationId}/disband`,
    API_GROUP_JOIN_REQUESTS: (conversationId: string) =>
        `/api/conversations/${conversationId}/join-requests`,
    API_GROUP_JOIN_REQUEST_APPROVE: (conversationId: string, requestId: string) =>
        `/api/conversations/${conversationId}/join-requests/${requestId}/approve`,
    API_GROUP_JOIN_REQUEST_REJECT: (conversationId: string, requestId: string) =>
        `/api/conversations/${conversationId}/join-requests/${requestId}/reject`,
    
    // Invitation Management
    API_CONVERSATIONS_INVITES_SEND: (conversationId: string) =>
        `/api/conversations/${conversationId}/invites`,
    API_CONVERSATIONS_INVITES_PENDING: "/api/conversations/invites/pending",
    API_CONVERSATIONS_INVITES_ACCEPT: (conversationId: string, inviteId: string) =>
        `/api/conversations/${conversationId}/invites/${inviteId}/accept`,
    API_CONVERSATIONS_INVITES_REJECT: (conversationId: string, inviteId: string) =>
        `/api/conversations/${conversationId}/invites/${inviteId}/reject`,
    API_CONVERSATIONS_INVITES_CANCEL: (conversationId: string, inviteId: string) =>
        `/api/conversations/${conversationId}/invites/${inviteId}/cancel`,
    
    // Poll Management
    API_CONVERSATIONS_POLLS_LIST: (conversationId: string) =>
        `/api/conversations/${conversationId}/polls`,
    API_CONVERSATIONS_POLLS_CREATE: (conversationId: string) =>
        `/api/conversations/${conversationId}/polls`,
    API_CONVERSATIONS_POLLS_DETAIL: (conversationId: string, pollId: string) =>
        `/api/conversations/${conversationId}/polls/${pollId}`,
    API_CONVERSATIONS_POLLS_UPDATE: (conversationId: string, pollId: string) =>
        `/api/conversations/${conversationId}/polls/${pollId}`,
    API_CONVERSATIONS_POLLS_VOTE: (conversationId: string, pollId: string) =>
        `/api/conversations/${conversationId}/polls/${pollId}/vote`,
    API_CONVERSATIONS_POLLS_WITHDRAW: (conversationId: string, pollId: string) =>
        `/api/conversations/${conversationId}/polls/${pollId}/vote`,
    API_CONVERSATIONS_POLLS_CLOSE: (conversationId: string, pollId: string) =>
        `/api/conversations/${conversationId}/polls/${pollId}/close`,
    API_CONVERSATIONS_POLLS_ADD_OPTION: (conversationId: string, pollId: string) =>
        `/api/conversations/${conversationId}/polls/${pollId}/options`,
    API_CONVERSATIONS_POLLS_REMOVE_OPTION: (conversationId: string, pollId: string, optionId: string) =>
        `/api/conversations/${conversationId}/polls/${pollId}/options/${optionId}`,
    API_CONVERSATIONS_POLLS_DELETE: (conversationId: string, pollId: string) =>
        `/api/conversations/${conversationId}/polls/${pollId}`,

    // Group Invite Link
    API_GROUP_INVITE_LINK: (conversationId: string) =>
        `/api/conversations/${conversationId}/invite-link`,
    API_GROUP_INVITE_LINK_RESET: (conversationId: string) =>
        `/api/conversations/${conversationId}/invite-link/reset`,
    API_JOIN_GROUP_BY_CODE: (inviteCode: string) =>
        `/api/conversations/join-by-code/${inviteCode}`,

    /* ================= MESSAGES ================= */


    API_MESSAGES: (conversationId: string) =>
      `/api/conversations/${conversationId}/messages`,
    API_CONVERSATIONS_MESSAGES: (conversationId: string) =>
      `/api/conversations/${conversationId}/messages`,
    API_CONVERSATIONS_SEND_MESSAGE: (conversationId: string) =>
      `/api/conversations/${conversationId}/messages`,

    API_MESSAGE_DETAIL: (
      conversationId: string,
      createdAt: number | string,
      messageId: string
    ) => `/api/messages/${conversationId}/${createdAt}/${messageId}`,

    API_MESSAGE_REACTIONS: (messageId: string) =>
      `/api/messages/${messageId}/reactions`,
    API_CONVERSATION_REACTIONS: (conversationId: string) =>
      `/api/messages/conversation/${conversationId}/reactions`,
    API_MESSAGE_REACTION_ADD: (conversationId: string, createdAt: number | string, messageId: string) =>
      `/api/messages/${conversationId}/${createdAt}/${messageId}/reactions`,
    API_MESSAGE_REACTION_DELETE: (conversationId: string, createdAt: number | string, messageId: string) =>
      `/api/messages/${conversationId}/${createdAt}/${messageId}/reactions`,

    API_MESSAGES_LIST: (conversationId: string) =>
      `/api/messages/${conversationId}`,
    API_MESSAGES_SEARCH: (conversationId: string) =>
      `/api/messages/${conversationId}/search`,
    API_MESSAGES_FORWARD: "/api/messages/forward",
    API_MESSAGES_FORWARD_BATCH: "/api/messages/forward/batch",
    API_MESSAGES_HIDE: (conversationId: string) => `/api/messages/${conversationId}/hide`,
    API_MESSAGE_PIN: (conversationId: string, createdAt: number | string, messageId: string) =>
      `/api/messages/${conversationId}/${createdAt}/${messageId}/pin`,
    API_MESSAGE_PINS: (conversationId: string) =>
      `/api/messages/${conversationId}/pins`,
    API_MESSAGE_LOOKUP: (messageId: string) =>
      `/api/v1/messages/lookup/${messageId}`,

    /* ================= SAVED MESSAGES ================= */
    API_SAVED_MESSAGES: "/api/saved-messages",
    API_SAVED_MESSAGE_STATUS: (messageId: string) =>
      `/api/saved-messages/status/${messageId}`,
    API_SAVED_MESSAGE: (messageId: string) =>
      `/api/saved-messages/${messageId}`,

    /* ================= CLOUD ================= */
    API_CLOUD_FOLDERS: "/api/cloud/folders",
    API_CLOUD_FOLDER: (folderId: string) =>
        `/api/cloud/folders/${folderId}`,
    API_CLOUD_FILES: "/api/cloud/files",
    API_MEDIA_CLOUDINARY_SIGN: "/api/media/cloudinary-sign",
    API_CLOUD_FILE: (fileId: string) =>
        `/api/cloud/files/${fileId}`,

    /* ================= AI CHATBOT ================= */
    API_CHATBOT_CONVERSATIONS: "/api/chatbot/conversations",
    API_CHATBOT_CONVERSATION: (conversationId: string) =>
        `/api/chatbot/conversations/${conversationId}`,
    API_CHATBOT_MESSAGES: (conversationId: string) =>
        `/api/chatbot/conversations/${conversationId}/messages`,
    API_CHATBOT_GROUP_ASSISTANT: "/api/chatbot/group-assistant",
    API_CHATBOT_VISION_QA: "/api/chatbot/vision-qa",
    API_CHATBOT_SMART_REPLIES: "/api/chatbot/smart-replies",
    API_CHATBOT_TRANSLATE: "/api/chatbot/translate",
    API_CONVERSATIONS_LINK_PREVIEW: "/api/conversations/link-preview",

    /* ================= CALL ================= */
    API_CALLS_START: (conversationId: string) =>
        `/api/conversations/${conversationId}/calls`,
    API_CALLS_HISTORY: (conversationId: string) =>
        `/api/conversations/${conversationId}/calls`,
    API_CALLS_STATE: (conversationId: string) =>
        `/api/conversations/${conversationId}/call-state`,
    API_CALLS_JOIN: (conversationId: string, callId: string) =>
        `/api/conversations/${conversationId}/calls/${callId}/join`,
    API_CALLS_END: (conversationId: string, callId: string) =>
        `/api/conversations/${conversationId}/calls/${callId}/end`,
    API_CALLS_REJECT: (conversationId: string, callId: string) =>
        `/api/conversations/${conversationId}/calls/${callId}/reject`,
    API_CALLS_DETAIL: (conversationId: string, callId: string) =>
        `/api/conversations/${conversationId}/calls/${callId}`,
    API_CALLS_HEARTBEAT: (conversationId: string, callId: string) =>
        `/api/conversations/${conversationId}/calls/${callId}/heartbeat`,
    API_ICE_SERVERS: "/api/conversations/ice-servers",

    /* ================= GROUP CALL (SFU) ================= */
    API_GROUP_CALLS_CREATE: (conversationId: string) =>
        `/api/conversations/${conversationId}/group-calls`,
    API_GROUP_CALLS_JOIN: (conversationId: string, sessionId: string) =>
        `/api/conversations/${conversationId}/group-calls/${sessionId}/join`,
    API_GROUP_CALLS_LEAVE: (conversationId: string, sessionId: string) =>
        `/api/conversations/${conversationId}/group-calls/${sessionId}/leave`,
    API_GROUP_CALLS_END: (conversationId: string, sessionId: string) =>
        `/api/conversations/${conversationId}/group-calls/${sessionId}/end`,
    API_GROUP_CALLS_ACTIVE: (conversationId: string) =>
        `/api/conversations/${conversationId}/group-calls/active`,
    API_SFU_ROOMS: "/api/sfu/rooms",
    API_SFU_ROOM: (roomId: string) => `/api/sfu/rooms/${roomId}`,
    API_SFU_PRODUCERS: (roomId: string) => `/api/sfu/rooms/${roomId}/producers`,
    API_SFU_CREATE_TRANSPORT: (roomId: string) => `/api/sfu/rooms/${roomId}/create-transport`,
    API_SFU_CONNECT_TRANSPORT: (roomId: string) => `/api/sfu/rooms/${roomId}/connect-transport`,
    API_SFU_PRODUCE: (roomId: string) => `/api/sfu/rooms/${roomId}/produce`,
    API_SFU_CONSUME: (roomId: string) => `/api/sfu/rooms/${roomId}/consume`,
    API_SFU_RESUME_CONSUMER: (roomId: string) => `/api/sfu/rooms/${roomId}/resume-consumer`,
    API_SFU_SET_PREFERRED_LAYERS: (roomId: string) => `/api/sfu/rooms/${roomId}/set-preferred-layers`,
    API_SFU_REQUEST_KEYFRAME: (roomId: string) => `/api/sfu/rooms/${roomId}/request-keyframe`,
    API_SFU_CLOSE_PRODUCER: (roomId: string) => `/api/sfu/rooms/${roomId}/close-producer`,
    API_SFU_WS: (roomId: string, peerId: string) => `/sfu/ws?roomId=${roomId}&peerId=${peerId}`,
} as const;
