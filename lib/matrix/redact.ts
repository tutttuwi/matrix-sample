import { EventType, type MatrixEvent, type Room } from "matrix-js-sdk";

export function canRedactMessage(
  room: Room,
  event: MatrixEvent,
  userId: string | null,
): boolean {
  if (!userId || event.isRedacted()) {
    return false;
  }

  const sender = event.getSender();
  if (sender === userId) {
    return true;
  }

  return room.currentState.maySendEvent(EventType.RoomRedaction, userId);
}

export async function redactMessage(
  room: Room,
  event: MatrixEvent,
): Promise<void> {
  const eventId = event.getId();
  if (!eventId) {
    throw new Error("メッセージの ID が取得できません。");
  }

  const threadRootId = event.threadRootId;
  const id = event.getId();
  const threadId =
    threadRootId && id && threadRootId !== id ? threadRootId : null;

  if (threadId) {
    await room.client.redactEvent(room.roomId, threadId, eventId);
    return;
  }

  await room.client.redactEvent(room.roomId, eventId);
}
