import http from "../api/http";
import { API } from "../api/path";
import type { IHttpresponse } from "../api/http";

function checked<T>(response: IHttpresponse<T>): T {
  if (!response.ok) throw new Error((response.payload as { message?: string })?.message || "Không thể kết nối cuộc gọi");
  return response.payload;
}

export interface IceServer {
  urls: string;
  username?: string;
  credential?: string;
}

export interface StartCallResponse {
  id: string;
  conversationId: string;
  startedBy: string;
  type: "AUDIO" | "VIDEO";
  status: "ONGOING" | "ENDED" | "MISSED" | "REJECTED" | "CANCELLED" | "FAILED";
  startedAt: string;
  participants: { userId: string; joinedAt: string }[];
}

export interface GroupCallSessionData {
  id: string;
  conversationId: string;
  sfuRoomId: string;
  startedBy: string;
  hostId: string;
  type?: "AUDIO" | "VIDEO";
  status: string;
  startedAt: string;
}

export interface GroupCallSessionResponse {
  session: GroupCallSessionData;
  participant: any;
  participants: { userId: string; joinedAt: string; leftAt?: string }[];
}

export interface TransportResponse {
  transportId: string;
  iceParameters: any;
  iceCandidates: any[];
  dtlsParameters: any;
}

export interface ProduceResponse {
  producerId: string;
}

export interface ConsumeResponse {
  consumerId: string;
  producerId: string;
  kind: "audio" | "video";
  rtpParameters: any;
  type: string;
}

export interface SfuProducerInfo {
  id: string;
  kind: "audio" | "video";
  peerId?: string;
  appData?: any;
}

export interface RoomResponse {
  roomId: string;
  conversationId: string;
  routerRtpCapabilities: any;
  producers?: SfuProducerInfo[];
}

export const callService = {
  async getIceServers(): Promise<{ iceServers: IceServer[] }> {
    const res = await http.get<{ iceServers: IceServer[] }>(API.API_ICE_SERVERS);
    return checked(res);
  },

  async startCall(conversationId: string, type: "AUDIO" | "VIDEO"): Promise<StartCallResponse> {
    const res = await http.post<StartCallResponse>(API.API_CALLS_START(conversationId), { type });
    return checked(res);
  },

  async getCallHistory(conversationId: string, page = 1, limit = 20) {
    const res = await http.get(`${API.API_CALLS_HISTORY(conversationId)}?page=${page}&limit=${limit}`);
    return checked(res);
  },

  async getCallState(conversationId: string) {
    const res = await http.get(API.API_CALLS_STATE(conversationId));
    return checked(res);
  },

  async joinCall(conversationId: string, callId: string) {
    const res = await http.post(API.API_CALLS_JOIN(conversationId, callId), {});
    return checked(res);
  },

  async getCall(conversationId: string, callId: string): Promise<StartCallResponse> {
    return checked(await http.get<StartCallResponse>(API.API_CALLS_DETAIL(conversationId, callId)));
  },

  async heartbeatCall(conversationId: string, callId: string): Promise<{ callId: string; status: string }> {
    return checked(await http.post<{ callId: string; status: string }>(API.API_CALLS_HEARTBEAT(conversationId, callId), {}));
  },

  async endCall(conversationId: string, callId: string, reason?: string) {
    const res = await http.post(API.API_CALLS_END(conversationId, callId), { reason });
    return checked(res);
  },

  async rejectCall(conversationId: string, callId: string) {
    const res = await http.post(API.API_CALLS_REJECT(conversationId, callId), {});
    return checked(res);
  },

  async getActiveGroupCall(conversationId: string): Promise<GroupCallSessionResponse | null> {
    const res = await http.get<GroupCallSessionResponse>(API.API_GROUP_CALLS_ACTIVE(conversationId));
    return checked(res);
  },

  async createGroupCall(conversationId: string, type: "AUDIO" | "VIDEO" = "AUDIO"): Promise<GroupCallSessionResponse> {
    const res = await http.post<GroupCallSessionResponse>(API.API_GROUP_CALLS_CREATE(conversationId), { type });
    return checked(res);
  },

  async joinGroupCall(conversationId: string, sessionId: string) {
    const res = await http.post(API.API_GROUP_CALLS_JOIN(conversationId, sessionId), {});
    return checked(res);
  },

  async leaveGroupCall(conversationId: string, sessionId: string) {
    const res = await http.post(API.API_GROUP_CALLS_LEAVE(conversationId, sessionId), {});
    return checked(res);
  },

  async endGroupCall(conversationId: string, sessionId: string) {
    const res = await http.post(API.API_GROUP_CALLS_END(conversationId, sessionId), {});
    return checked(res);
  },

  async createSfuRoom(roomId: string, conversationId: string): Promise<RoomResponse> {
    const res = await http.post<RoomResponse>(API.API_SFU_ROOMS, { roomId, conversationId });
    return checked(res);
  },

  async getSfuRoom(roomId: string): Promise<RoomResponse> {
    const res = await http.get<RoomResponse>(API.API_SFU_ROOM(roomId));
    return checked(res);
  },

  async getSfuProducers(roomId: string): Promise<{ producers: SfuProducerInfo[] }> {
    const res = await http.get<{ producers: SfuProducerInfo[] }>(API.API_SFU_PRODUCERS(roomId));
    return checked(res);
  },

  async createSfuTransport(roomId: string, peerId: string, direction: "send" | "recv"): Promise<TransportResponse> {
    const res = await http.post<TransportResponse>(API.API_SFU_CREATE_TRANSPORT(roomId), { peerId, direction });
    return checked(res);
  },

  async connectSfuTransport(roomId: string, transportId: string, dtlsParameters: any) {
    const res = await http.post(API.API_SFU_CONNECT_TRANSPORT(roomId), { transportId, dtlsParameters });
    return checked(res);
  },

  async produce(roomId: string, transportId: string, kind: "audio" | "video", rtpParameters: any, appData?: any): Promise<ProduceResponse> {
    const res = await http.post<ProduceResponse>(API.API_SFU_PRODUCE(roomId), { transportId, kind, rtpParameters, appData });
    return checked(res);
  },

  async consume(roomId: string, transportId: string, producerId: string, rtpCapabilities: any): Promise<ConsumeResponse> {
    const res = await http.post<ConsumeResponse>(API.API_SFU_CONSUME(roomId), { transportId, producerId, rtpCapabilities });
    return checked(res);
  },

  async resumeConsumer(roomId: string, consumerId: string) {
    const res = await http.post(API.API_SFU_RESUME_CONSUMER(roomId), { consumerId });
    return checked(res);
  },

  async closeProducer(roomId: string, producerId: string) {
    const res = await http.post(API.API_SFU_CLOSE_PRODUCER(roomId), { producerId });
    return checked(res);
  },
};
