import {
  ClientEvent,
  EventType,
  KnownMembership,
  Preset,
  RoomType,
  SyncState,
  type MatrixClient,
  type Room,
} from "matrix-js-sdk";
import { withRoomEncryption } from "@/lib/matrix/crypto";

export function getJoinedRooms(client: MatrixClient): Room[] {
  return client
    .getRooms()
    .filter((room) => room.getMyMembership() === KnownMembership.Join);
}

export function getInvitedRooms(client: MatrixClient): Room[] {
  const myUserId = client.getUserId() ?? "";
  return client
    .getRooms()
    .filter((room) => room.getMyMembership() === KnownMembership.Invite)
    .sort((a, b) =>
      getRoomLabel(a, myUserId).localeCompare(getRoomLabel(b, myUserId), "ja"),
    );
}

export function isInvitedRoom(room: Room): boolean {
  return room.getMyMembership() === KnownMembership.Invite;
}

export async function acceptRoomInvite(
  client: MatrixClient,
  roomId: string,
): Promise<void> {
  await client.joinRoom(roomId);
}

function isOneToOneDmRoom(
  room: Room,
  myUserId: string,
  targetUserId: string,
): boolean {
  if (room.isSpaceRoom()) {
    return false;
  }

  const activeMembers = room
    .getMembers()
    .filter(
      (member) =>
        member.membership === KnownMembership.Join ||
        member.membership === KnownMembership.Invite,
    );

  if (activeMembers.length !== 2) {
    return false;
  }

  const memberIds = new Set(activeMembers.map((member) => member.userId));
  return memberIds.has(myUserId) && memberIds.has(targetUserId);
}

function findDirectRoomFromAccountData(
  client: MatrixClient,
  userId: string,
): Room | null {
  const directEvent = client.getAccountData(EventType.Direct);
  const content = directEvent?.getContent() as
    | Record<string, string[]>
    | undefined;
  const roomIds = content?.[userId];
  if (!roomIds?.length) {
    return null;
  }

  for (const roomId of roomIds) {
    const room = client.getRoom(roomId);
    const membership = room?.getMyMembership();
    if (
      membership === KnownMembership.Join ||
      membership === KnownMembership.Invite
    ) {
      return room;
    }
  }
  return null;
}

function findDirectRoomByMembership(
  client: MatrixClient,
  userId: string,
): Room | null {
  const myUserId = client.getUserId();
  if (!myUserId) {
    return null;
  }

  for (const room of client.getRooms()) {
    const membership = room.getMyMembership();
    if (
      membership !== KnownMembership.Join &&
      membership !== KnownMembership.Invite
    ) {
      continue;
    }

    if (isOneToOneDmRoom(room, myUserId, userId)) {
      return room;
    }
  }

  return null;
}

async function tagDirectRoom(
  client: MatrixClient,
  userId: string,
  roomId: string,
): Promise<void> {
  const directEvent = client.getAccountData(EventType.Direct);
  const content = {
    ...((directEvent?.getContent() as Record<string, string[]> | undefined) ??
      {}),
  };
  const roomIds = content[userId] ?? [];

  if (roomIds.includes(roomId)) {
    return;
  }

  content[userId] = [roomId, ...roomIds];
  await client.setAccountData(EventType.Direct, content);
}

export function findDirectRoom(
  client: MatrixClient,
  userId: string,
): Room | null {
  return (
    findDirectRoomFromAccountData(client, userId) ??
    findDirectRoomByMembership(client, userId)
  );
}

export async function getOrCreateDirectRoom(
  client: MatrixClient,
  userId: string,
): Promise<string> {
  const existing = findDirectRoom(client, userId);
  if (existing) {
    void tagDirectRoom(client, userId, existing.roomId);
    return existing.roomId;
  }

  const { room_id: roomId } = await client.createRoom(
    withRoomEncryption({
      is_direct: true,
      invite: [userId],
      preset: Preset.TrustedPrivateChat,
    }),
  );
  await tagDirectRoom(client, userId, roomId);
  return roomId;
}

export function parseInviteList(value: string): string[] {
  return value
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function inviteUsersToRoom(
  client: MatrixClient,
  roomId: string,
  userIds: string[],
): Promise<void> {
  const room = client.getRoom(roomId);
  const uniqueUserIds = [...new Set(userIds.filter(Boolean))];

  for (const userId of uniqueUserIds) {
    const member = room?.getMember(userId);
    const membership = member?.membership;
    if (
      membership === KnownMembership.Join ||
      membership === KnownMembership.Invite
    ) {
      continue;
    }
    await client.invite(roomId, userId);
  }
}

export async function createSpace(
  client: MatrixClient,
  name: string,
  options?: { invite?: string[] },
): Promise<string> {
  const invite = options?.invite?.filter(Boolean);
  const { room_id: roomId } = await client.createRoom({
    name: name.trim(),
    preset: Preset.PrivateChat,
    creation_content: {
      type: RoomType.Space,
    },
    ...(invite?.length ? { invite } : {}),
  });
  return roomId;
}

export async function createRoomInSpace(
  client: MatrixClient,
  spaceId: string,
  options: { name: string; invite?: string[] },
): Promise<string> {
  const invite = options.invite?.filter(Boolean) ?? [];
  if (invite.length > 0) {
    await inviteUsersToRoom(client, spaceId, invite);
  }

  const { room_id: roomId } = await client.createRoom(
    withRoomEncryption({
      name: options.name.trim(),
      preset: Preset.PublicChat,
      invite,
      initial_state: [
        {
          type: EventType.SpaceParent,
          state_key: spaceId,
          content: { via: [] },
        },
      ],
    }),
  );

  await client.sendStateEvent(
    spaceId,
    EventType.SpaceChild,
    { via: [], suggested: true },
    roomId,
  );
  return roomId;
}

export async function inviteUserToRoom(
  client: MatrixClient,
  roomId: string,
  userId: string,
): Promise<void> {
  await inviteUsersToRoom(client, roomId, [userId]);
}

export function getSpaceChildRoomIds(space: Room): string[] {
  return space.currentState
    .getStateEvents(EventType.SpaceChild)
    .map((event) => event.getStateKey())
    .filter((id): id is string => Boolean(id));
}

export function getDirectRoomIds(client: MatrixClient): Set<string> {
  const directEvent = client.getAccountData(EventType.Direct);
  const content = directEvent?.getContent() as
    | Record<string, string[]>
    | undefined;
  const ids = new Set<string>();
  if (!content) {
    return ids;
  }
  for (const roomIds of Object.values(content)) {
    for (const roomId of roomIds) {
      ids.add(roomId);
    }
  }
  return ids;
}

export function getDirectRoomLabel(room: Room, myUserId: string): string {
  const otherMember = room
    .getJoinedMembers()
    .find((member) => member.userId !== myUserId);
  if (otherMember) {
    return (
      otherMember.name ??
      otherMember.userId.split(":")[0].replace("@", "")
    );
  }
  return room.name || room.roomId;
}

export function getRoomLabel(room: Room, myUserId: string): string {
  if (getDirectRoomIds(room.client).has(room.roomId)) {
    return getDirectRoomLabel(room, myUserId);
  }
  return room.name || room.getDefaultRoomName(myUserId) || room.roomId;
}

export type DeleteRoomPermission = {
  allowed: boolean;
  reason: string;
};

export function isDirectRoom(client: MatrixClient, room: Room): boolean {
  return getDirectRoomIds(client).has(room.roomId);
}

export function isDirectRoomCandidate(client: MatrixClient, room: Room): boolean {
  if (isDirectRoom(client, room)) {
    return true;
  }

  const createEvent = room.currentState.getStateEvents(EventType.RoomCreate, "");
  return createEvent?.getContent()?.is_direct === true;
}

const joiningDirectRoomIds = new Set<string>();

async function autoJoinDirectRoomInvite(
  client: MatrixClient,
  room: Room,
): Promise<void> {
  if (room.getMyMembership() !== KnownMembership.Invite) {
    return;
  }

  if (!isDirectRoomCandidate(client, room)) {
    return;
  }

  const roomId = room.roomId;
  if (joiningDirectRoomIds.has(roomId)) {
    return;
  }

  joiningDirectRoomIds.add(roomId);
  try {
    await acceptRoomInvite(client, roomId);
  } finally {
    joiningDirectRoomIds.delete(roomId);
  }
}

function autoJoinAllDirectRoomInvites(client: MatrixClient): void {
  for (const room of client.getRooms()) {
    void autoJoinDirectRoomInvite(client, room);
  }
}

export function setupDmAutoJoin(client: MatrixClient): () => void {
  const onRoom = (room: Room) => {
    void autoJoinDirectRoomInvite(client, room);
  };

  const onSync = (state: SyncState) => {
    if (state === SyncState.Prepared || state === SyncState.Syncing) {
      autoJoinAllDirectRoomInvites(client);
    }
  };

  client.on(ClientEvent.Room, onRoom);
  client.on(ClientEvent.Sync, onSync);
  autoJoinAllDirectRoomInvites(client);

  return () => {
    client.removeListener(ClientEvent.Room, onRoom);
    client.removeListener(ClientEvent.Sync, onSync);
  };
}

export async function ensureJoinedDirectRoom(room: Room): Promise<void> {
  if (room.getMyMembership() === KnownMembership.Join) {
    return;
  }

  if (
    room.getMyMembership() === KnownMembership.Invite &&
    isDirectRoomCandidate(room.client, room)
  ) {
    await autoJoinDirectRoomInvite(room.client, room);
  }
}

export function getDeleteRoomPermission(
  client: MatrixClient,
  room: Room,
  userId: string,
): DeleteRoomPermission {
  if (room.getMyMembership() !== KnownMembership.Join) {
    return {
      allowed: false,
      reason: "参加していないルームやスペースは削除できません。",
    };
  }

  if (isDirectRoom(client, room)) {
    return {
      allowed: true,
      reason: "ダイレクトメッセージを一覧から削除します。",
    };
  }

  if (room.currentState.maySendStateEvent(EventType.RoomTombstone, userId)) {
    const kindLabel = room.isSpaceRoom() ? "スペース" : "ルーム";
    return {
      allowed: true,
      reason: `${kindLabel}を削除すると、全メンバーが利用できなくなります。`,
    };
  }

  const kindLabel = room.isSpaceRoom() ? "スペース" : "ルーム";
  return {
    allowed: false,
    reason: `${kindLabel}を削除するには管理者権限が必要です。`,
  };
}

async function untagDirectRoom(
  client: MatrixClient,
  roomId: string,
): Promise<void> {
  const directEvent = client.getAccountData(EventType.Direct);
  const content = {
    ...((directEvent?.getContent() as Record<string, string[]> | undefined) ??
      {}),
  };
  let changed = false;

  for (const [userId, roomIds] of Object.entries(content)) {
    const filtered = roomIds.filter((id) => id !== roomId);
    if (filtered.length !== roomIds.length) {
      changed = true;
      if (filtered.length === 0) {
        delete content[userId];
      } else {
        content[userId] = filtered;
      }
    }
  }

  if (changed) {
    await client.setAccountData(EventType.Direct, content);
  }
}

export async function deleteRoom(
  client: MatrixClient,
  room: Room,
): Promise<void> {
  const userId = client.getUserId();
  if (!userId) {
    throw new Error("ログインしていません。");
  }

  const permission = getDeleteRoomPermission(client, room, userId);
  if (!permission.allowed) {
    throw new Error(permission.reason);
  }

  const roomId = room.roomId;
  const direct = isDirectRoom(client, room);

  if (
    !direct &&
    room.currentState.maySendStateEvent(EventType.RoomTombstone, userId)
  ) {
    await client.sendStateEvent(
      roomId,
      EventType.RoomTombstone,
      {
        body: "このルームは削除されました。",
        replacement_room: "",
      },
      "",
    );
  }

  if (room.getMyMembership() === KnownMembership.Join) {
    await client.leave(roomId);
  }

  await client.forget(roomId);

  if (direct) {
    await untagDirectRoom(client, roomId);
  }
}
