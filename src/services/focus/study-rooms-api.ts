import { realmApiClient, type ApiResult } from '../shinobi-realm/realm-api-client';

export interface StudyRoomSummary {
  id: string;
  title: string;
  category: string;
  privacy: 'Public' | 'Private';
  membersCount: number;
  liveCount: number;
  iconName: string;
  iconColor: string;
  joined?: boolean;
  inviteCode?: string;
  createdAt?: string;
}

export interface StudyChamberMember {
  id: string;
  name: string;
  initials: string;
  color: string;
  focusMinutes: number;
  isFocusing: boolean;
  isSelf?: boolean;
  role?: string;
}

export interface StudyChamberCheer {
  fromUserId: string;
  fromName: string;
  targetUserId: string;
  createdAt: string;
}

export async function fetchStudyRooms(
  category?: string,
  q?: string
): Promise<ApiResult<{ myRooms: StudyRoomSummary[]; discoverRooms: StudyRoomSummary[] }>> {
  const params = new URLSearchParams();
  if (category && category !== 'All') params.set('category', category);
  if (q && q.trim()) params.set('q', q.trim());
  const qs = params.toString();
  return realmApiClient.request('GET', `/api/realm/study-rooms${qs ? `?${qs}` : ''}`);
}

export async function createStudyRoom(payload: {
  title: string;
  category: string;
  privacy: 'Public' | 'Private';
  iconName?: string;
  iconColor?: string;
}): Promise<ApiResult<{ room: StudyRoomSummary }>> {
  return realmApiClient.request('POST', '/api/realm/study-rooms', payload);
}

export async function joinStudyRoomById(
  roomId: string
): Promise<ApiResult<{ joined: boolean }>> {
  return realmApiClient.request('POST', `/api/realm/study-rooms/${encodeURIComponent(roomId)}`, {
    action: 'join',
  });
}

export async function joinStudyRoomByCode(
  code: string
): Promise<ApiResult<{ alreadyJoined: boolean; room: StudyRoomSummary }>> {
  return realmApiClient.request('POST', '/api/realm/study-rooms/join-by-code', {
    code: code.trim().toUpperCase(),
  });
}

export async function fetchStudyChamber(roomId: string): Promise<
  ApiResult<{
    room: StudyRoomSummary;
    members: StudyChamberMember[];
    recentCheers: StudyChamberCheer[];
  }>
> {
  return realmApiClient.request('GET', `/api/realm/study-rooms/${encodeURIComponent(roomId)}`);
}

export async function sendChamberHeartbeat(
  roomId: string,
  isFocusing: boolean,
  deltaMinutes = 0
): Promise<ApiResult<{ focusMinutesToday: number; isFocusing: boolean }>> {
  return realmApiClient.request('POST', `/api/realm/study-rooms/${encodeURIComponent(roomId)}`, {
    action: 'heartbeat',
    isFocusing,
    deltaMinutes,
  });
}

export async function sendChamberCheer(
  roomId: string,
  targetUserId: string
): Promise<ApiResult<{ cheered: boolean }>> {
  return realmApiClient.request('POST', `/api/realm/study-rooms/${encodeURIComponent(roomId)}`, {
    action: 'cheer',
    targetUserId,
  });
}

export async function leaveStudyRoom(roomId: string): Promise<ApiResult<{ left: boolean }>> {
  return realmApiClient.request('POST', `/api/realm/study-rooms/${encodeURIComponent(roomId)}`, {
    action: 'leave',
  });
}
