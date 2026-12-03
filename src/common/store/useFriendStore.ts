import { create } from "zustand";
import { IFriendRequest, IFriendUser } from "../interface/friend-interface";
import { friendService } from "../service/friend-service";
import { chatService } from "../service/chat-service";
import { useChatStore } from "./useChatStore";

interface FriendState {
    friends: IFriendUser[];
    pendingRequests: IFriendRequest[];
    sentRequests: IFriendRequest[];
    blockedUsers: IFriendUser[];
    blockedUsersLoaded: boolean;
    loadingBlocked: boolean;
    changingBlockUserId: string | null;

    loadingFriends: boolean;
    loadingPending: boolean;
    loadingSent: boolean;
    sendingRequest: boolean;

    error: string | null;

    fetchFriends: () => Promise<void>;
    fetchPendingRequests: () => Promise<void>;
    fetchSentRequests: () => Promise<void>;
    fetchBlockedUsers: () => Promise<void>;
    resetFriends: () => void;

    sendFriendRequest: (userId: string, message?: string) => Promise<boolean>;
    acceptFriendRequest: (requestId: string) => Promise<boolean>;
    rejectFriendRequest: (requestId: string) => Promise<boolean>;
    cancelFriendRequest: (requestId: string) => Promise<boolean>;
    removeFriend: (friendId: string) => Promise<boolean>;
    blockUser: (userId: string) => Promise<boolean>;
    unblockUser: (userId: string) => Promise<boolean>;

    getRelationStatus: (
        userId: string
    ) => "self" | "friend" | "incoming" | "outgoing" | "none";
    getIncomingRequestByUserId: (userId: string) => IFriendRequest | undefined;
    getOutgoingRequestByUserId: (userId: string) => IFriendRequest | undefined;
}

const normalizeFriendUser = (raw: any): IFriendUser | undefined => {
    if (!raw) return undefined;

    return {
        id: raw.id ?? "",
        fullName: raw.fullName ?? raw.full_name ?? raw.displayName ?? "Người dùng",
        avatarUrl: raw.avatarUrl ?? raw.avatar_url ?? null,
        phone: raw.phone ?? null,
    };
};

const normalizeFriendRequest = (raw: any): IFriendRequest => {
    const sender = normalizeFriendUser(raw.sender);

    const receiver =
        normalizeFriendUser(raw.receiver) || normalizeFriendUser(raw.user);

    return {
        id: raw.id ?? "",
        senderId: raw.senderId ?? raw.sender_id ?? sender?.id ?? "",
        receiverId: raw.receiverId ?? raw.receiver_id ?? receiver?.id ?? "",
        message: raw.message ?? null,
        status: raw.status ?? "pending",
        createdAt: raw.createdAt ?? raw.created_at ?? "",
        sender,
        receiver,
        user: normalizeFriendUser(raw.user),
    };
};

let friendStateGeneration = 0;

export const useFriendStore = create<FriendState>((set, get) => ({
    friends: [],
    pendingRequests: [],
    sentRequests: [],
    blockedUsers: [],
    blockedUsersLoaded: false,
    loadingBlocked: false,
    changingBlockUserId: null,

    loadingFriends: false,
    loadingPending: false,
    loadingSent: false,
    sendingRequest: false,

    error: null,

    resetFriends: () => {
        friendStateGeneration++;
        set({ friends: [], pendingRequests: [], sentRequests: [], blockedUsers: [],
            blockedUsersLoaded: false, loadingBlocked: false, changingBlockUserId: null, error: null,
            loadingFriends: false, loadingPending: false, loadingSent: false, sendingRequest: false });
    },

    fetchFriends: async () => {
        const generation = friendStateGeneration;
        try {
            set({ loadingFriends: true, error: null });
            const res = await friendService.getFriends();

            const items = Array.isArray(res?.payload?.data) ? res.payload.data : [];
            const normalizedFriends = items
                .map(normalizeFriendUser)
                .filter(Boolean) as IFriendUser[];

            if (generation === friendStateGeneration) set({ friends: normalizedFriends });
        } catch (error: any) {
            if (generation === friendStateGeneration) set({ error: error?.message || "Không tải được danh sách bạn bè" });
        } finally {
            if (generation === friendStateGeneration) set({ loadingFriends: false });
        }
    },

    fetchPendingRequests: async () => {
        const generation = friendStateGeneration;
        try {
            set({ loadingPending: true, error: null });
            const res = await friendService.getPendingRequests();

            const items = Array.isArray(res?.payload?.data) ? res.payload.data : [];
            const normalizedRequests = items.map(normalizeFriendRequest);

            if (generation === friendStateGeneration) set({ pendingRequests: normalizedRequests });
        } catch (error: any) {
            if (generation === friendStateGeneration) set({ error: error?.message || "Không tải được lời mời đã nhận" });
        } finally {
            if (generation === friendStateGeneration) set({ loadingPending: false });
        }
    },

    fetchSentRequests: async () => {
        const generation = friendStateGeneration;
        try {
            set({ loadingSent: true, error: null });
            const res = await friendService.getSentRequests();

            const items = Array.isArray(res?.payload?.data) ? res.payload.data : [];
            const normalizedRequests = items.map(normalizeFriendRequest);

            if (generation === friendStateGeneration) set({ sentRequests: normalizedRequests });
        } catch (error: any) {
            if (generation === friendStateGeneration) set({ error: error?.message || "Không tải được lời mời đã gửi" });
        } finally {
            if (generation === friendStateGeneration) set({ loadingSent: false });
        }
    },

    fetchBlockedUsers: async () => {
        const generation = friendStateGeneration;
        set({ loadingBlocked: true });
        try {
            const res = await friendService.getBlockedUsers();
            if (!res.ok) throw new Error(res.payload?.message || "Không tải được danh sách người đã chặn");
            const items = Array.isArray(res.payload?.data) ? res.payload.data : [];
            const blockedUsers = items.map(normalizeFriendUser).filter(Boolean) as IFriendUser[];
            if (generation === friendStateGeneration) set({ blockedUsers, blockedUsersLoaded: true });
        } catch (error: any) {
            if (generation === friendStateGeneration) set({ error: error?.message || "Không tải được danh sách người đã chặn" });
        } finally {
            if (generation === friendStateGeneration) set({ loadingBlocked: false });
        }
    },

    blockUser: async (userId) => {
        if (get().changingBlockUserId) return false;
        const generation = friendStateGeneration;
        set({ changingBlockUserId: userId, error: null });
        try {
            const res = await friendService.blockUser(userId);
            if (!res.ok) throw new Error(res.payload?.message || "Không thể chặn người dùng");
            if (generation !== friendStateGeneration) return false;
            const user = get().friends.find(item => item.id === userId);
            set(state => ({
                blockedUsers: state.blockedUsers.some(item => item.id === userId) ? state.blockedUsers
                    : [...state.blockedUsers, user || { id: userId, fullName: "" }],
                friends: state.friends.filter(item => item.id !== userId),
                pendingRequests: state.pendingRequests.filter(item => item.senderId !== userId && item.sender?.id !== userId && item.user?.id !== userId),
                sentRequests: state.sentRequests.filter(item => item.receiverId !== userId && item.receiver?.id !== userId && item.user?.id !== userId),
            }));
            await Promise.all([get().fetchBlockedUsers(), get().fetchFriends(), get().fetchPendingRequests(), get().fetchSentRequests()]);
            return generation === friendStateGeneration;
        } catch (error: any) {
            if (generation === friendStateGeneration) set({ error: error?.message || "Không thể chặn người dùng" });
            return false;
        } finally {
            if (generation === friendStateGeneration) set({ changingBlockUserId: null });
        }
    },

    unblockUser: async (userId) => {
        if (get().changingBlockUserId) return false;
        const generation = friendStateGeneration;
        set({ changingBlockUserId: userId, error: null });
        try {
            const res = await friendService.unblockUser(userId);
            if (!res.ok) throw new Error(res.payload?.message || "Không thể bỏ chặn người dùng");
            if (generation !== friendStateGeneration) return false;
            set(state => ({ blockedUsers: state.blockedUsers.filter(item => item.id !== userId) }));
            await get().fetchBlockedUsers();
            return generation === friendStateGeneration;
        } catch (error: any) {
            if (generation === friendStateGeneration) set({ error: error?.message || "Không thể bỏ chặn người dùng" });
            return false;
        } finally {
            if (generation === friendStateGeneration) set({ changingBlockUserId: null });
        }
    },

    sendFriendRequest: async (userId, message) => {
        try {
            set({ sendingRequest: true, error: null });

            const res = await friendService.sendRequest({
                userId,
                message: message?.trim() || "Hi, I would like to add you as a friend!",
            });
            if (!res.ok) throw new Error(res.payload?.message || "Gửi lời mời kết bạn thất bại");

            await get().fetchSentRequests();
            return true;
        } catch (error: any) {
            set({
                error:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Gửi lời mời kết bạn thất bại",
            });
            return false;
        } finally {
            set({ sendingRequest: false });
        }
    },

    acceptFriendRequest: async (requestId) => {
        try {
            set({ error: null });

            const res = await friendService.respondRequest(requestId, { action: "accepted" });
            if (!res.ok) throw new Error(res.payload?.message || "Chấp nhận lời mời thất bại");

            await Promise.all([
                get().fetchPendingRequests(),
                get().fetchFriends(),
                useChatStore.getState().fetchListConversation(),
            ]);

            return true;
        } catch (error: any) {
            set({
                error:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Chấp nhận lời mời thất bại",
            });
            return false;
        }
    },

    rejectFriendRequest: async (requestId) => {
        try {
            set({ error: null });
            await friendService.respondRequest(requestId, { action: "rejected" });
            await get().fetchPendingRequests();
            return true;
        } catch (error: any) {
            set({
                error:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Từ chối lời mời thất bại",
            });
            return false;
        }
    },

    cancelFriendRequest: async (requestId) => {
        try {
            set({ error: null });
            await friendService.cancelRequest(requestId);
            await get().fetchSentRequests();
            return true;
        } catch (error: any) {
            set({
                error:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Hủy lời mời thất bại",
            });
            return false;
        }
    },

    removeFriend: async (friendId) => {
        try {
            set({ error: null });
            const res = await friendService.removeFriend(friendId);
            if (!res.ok) throw new Error(res.payload?.message || "Hủy kết bạn thất bại");
            await get().fetchFriends();
            return true;
        } catch (error: any) {
            set({
                error:
                    error?.response?.data?.message ||
                    error?.message ||
                    "Hủy kết bạn thất bại",
            });
            return false;
        }
    },

    getRelationStatus: (userId) => {
        const { friends, pendingRequests, sentRequests } = get();

        if (friends.some((item) => item.id === userId)) return "friend";

        if (
            pendingRequests.some(
                (item) =>
                    item.sender?.id === userId ||
                    item.senderId === userId ||
                    item.user?.id === userId
            )
        ) {
            return "incoming";
        }

        if (
            sentRequests.some(
                (item) =>
                    item.receiver?.id === userId ||
                    item.receiverId === userId ||
                    item.user?.id === userId
            )
        ) {
            return "outgoing";
        }

        return "none";
    },

    getIncomingRequestByUserId: (userId) => {
        return get().pendingRequests.find(
            (item) =>
                item.sender?.id === userId ||
                item.senderId === userId ||
                item.user?.id === userId
        );
    },

    getOutgoingRequestByUserId: (userId) => {
        return get().sentRequests.find(
            (item) =>
                item.receiver?.id === userId ||
                item.receiverId === userId ||
                item.user?.id === userId
        );
    },
}));
