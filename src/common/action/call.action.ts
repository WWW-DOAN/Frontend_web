import { initCallUser as initCallUser1vs1 } from './call-1-1.action';
import { initCallUser as initCallUserGroup } from './call-group.action';
import { handleCallSignal as handleDirectCallSignal } from './call-1-1.action';
import { endGroupCall as finishGroupCall } from './call-group.action';
import { useCallStore } from '../store/useCallStore';
import { matchesCall } from '../helpers/callSignal';
import { getcurrentUserId } from '../utilities/utils';

export function handleCallSignal(data: { type: string; conversation_id?: string; call_id?: string; [key: string]: unknown }) {
  const state = useCallStore.getState();
  if (data.sender_id === getcurrentUserId()) return;
  if (state.active && !matchesCall(data, state)) return;
  if (state.active && state.type === 'GROUP') {
    if (data.type === 'hangup') void finishGroupCall();
    return;
  }
  handleDirectCallSignal(data);
}

export function initCallUser() {
  initCallUser1vs1();
  initCallUserGroup();
}

export {
  startCall,
  answerCall,
  rejectCall,
  endCall,
  enableVideo,
  replaceVideoTrack1vs1,
  notifyMediaState1vs1,
  toggleScreenShare,
} from './call-1-1.action';

export {
  startGroupCall,
  handleIncomingGroupCall,
  endGroupCall,
  handleSfuSignal,
  toggleGroupAudio,
  toggleGroupVideo,
  replaceGroupVideoTrack,
} from './call-group.action';
