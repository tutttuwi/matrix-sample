import {
  EventType,
  KnownMembership,
  Preset,
  RoomType,
  type MatrixClient,
  type Room,
} from "matrix-js-sdk";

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

export function findDirectRoom(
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
    if (room?.getMyMembership() === KnownMembership.Join) {
      return room;
    }
  }
  return null;
}

export async function getOrCreateDirectRoom(
  client: MatrixClient,
  userId: string,
): Promise<string> {
  const existing = findDirectRoom(client, userId);
  if (existing) {
    return existing.roomId;
  }

  const { room_id: roomId } = await client.createRoom({
    is_direct: true,
    invite: [userId],
    preset: Preset.TrustedPrivateChat,
  });
  return roomId;
}

export async function createSpace(
  client: MatrixClient,
  name: string,
): Promise<string> {
  const { room_id: roomId } = await client.createRoom({
    name: name.trim(),
    preset: Preset.PrivateChat,
    creation_content: {
      type: RoomType.Space,
    },
  });
  return roomId;
}

export async function createRoomInSpace(
  client: MatrixClient,
  spaceId: string,
  options: { name: string; invite?: string[] },
): Promise<string> {
  const { room_id: roomId } = await client.createRoom({
    name: options.name.trim(),
    preset: Preset.PublicChat,
    invite: options.invite?.filter(Boolean),
    initial_state: [
      {
        type: EventType.SpaceParent,
        state_key: spaceId,
        content: { via: [] },
      },
    ],
  });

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
  await client.invite(roomId, userId);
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
