import {
  EventType,
  MsgType,
  type MatrixClient,
  type MatrixEvent,
  type Room,
} from "matrix-js-sdk";
import { getSenderDisplayInfo } from "@/lib/matrix/member";

export type QuotedMessage = {
  eventId: string;
  senderName: string;
  body: string;
};

export function isTextMessage(event: MatrixEvent): boolean {
  if (event.getType() !== EventType.RoomMessage) {
    return false;
  }
  const content = event.getContent();
  return content.msgtype === MsgType.Text && typeof content.body === "string";
}

export function getMessageBody(event: MatrixEvent): string | null {
  if (!isTextMessage(event)) {
    return null;
  }
  return event.getContent().body as string;
}

export function isThreadReply(event: MatrixEvent): boolean {
  const rootId = event.threadRootId;
  const eventId = event.getId();
  return Boolean(rootId && eventId && rootId !== eventId);
}

export function collectMainTimelineMessages(room: Room): MatrixEvent[] {
  return room
    .getLiveTimeline()
    .getEvents()
    .filter((event) => isTextMessage(event) && !isThreadReply(event));
}

export function collectThreadMessages(
  room: Room,
  rootEventId: string,
): MatrixEvent[] {
  const thread = room.getThread(rootEventId);
  if (thread) {
    const events = thread.events.filter((event) => isTextMessage(event));
    if (events.length > 0) {
      return events;
    }
  }

  return room
    .getLiveTimeline()
    .getEvents()
    .filter(
      (event) =>
        isTextMessage(event) &&
        (event.getId() === rootEventId || event.threadRootId === rootEventId),
    );
}

export function getQuotedReply(
  room: Room,
  event: MatrixEvent,
): QuotedMessage | null {
  const replyEventId = event.replyEventId;
  if (!replyEventId) {
    return null;
  }

  const repliedEvent =
    room.findEventById(replyEventId) ??
    room.getLiveTimeline().getEvents().find((e) => e.getId() === replyEventId);

  if (!repliedEvent || !isTextMessage(repliedEvent)) {
    return null;
  }

  const sender = repliedEvent.getSender() ?? "unknown";
  const senderInfo = getSenderDisplayInfo(room, sender);

  return {
    eventId: replyEventId,
    senderName: senderInfo.name,
    body: getMessageBody(repliedEvent) ?? "",
  };
}

export type MessageLocation =
  | { type: "main" }
  | { type: "thread"; rootEventId: string };

export function findEventById(
  room: Room,
  eventId: string,
): MatrixEvent | null {
  return (
    room.findEventById(eventId) ??
    room.getLiveTimeline().getEvents().find((event) => event.getId() === eventId) ??
    null
  );
}

export function findMessageLocation(
  room: Room,
  eventId: string,
): MessageLocation | null {
  const event = findEventById(room, eventId);
  if (!event || !isTextMessage(event)) {
    return null;
  }

  const rootId = event.threadRootId;
  const id = event.getId();
  if (rootId && id && rootId !== id) {
    return { type: "thread", rootEventId: rootId };
  }

  return { type: "main" };
}

export function getThreadReplyCount(
  room: Room,
  event: MatrixEvent,
): number | null {
  const eventId = event.getId();
  if (!eventId) {
    return null;
  }

  const thread = room.getThread(eventId);
  if (thread && thread.length > 0) {
    return thread.length;
  }

  const count = room
    .getLiveTimeline()
    .getEvents()
    .filter(
      (e) => isTextMessage(e) && e.threadRootId === eventId && e.getId() !== eventId,
    ).length;

  return count > 0 ? count : null;
}

function buildFallbackReplyBody(
  senderId: string,
  originalBody: string,
  replyBody: string,
): string {
  const lines = originalBody.split("\n");
  const quoted = lines
    .map((line, index) =>
      index === 0 ? `> <${senderId}> ${line}` : `> ${line}`,
    )
    .join("\n");
  return `${quoted}\n\n${replyBody}`;
}

export async function sendReplyMessage(
  room: Room,
  replyToEvent: MatrixEvent,
  body: string,
): Promise<void> {
  const replyEventId = replyToEvent.getId();
  if (!replyEventId) {
    throw new Error("返信先メッセージのIDが取得できません。");
  }

  const sender = replyToEvent.getSender() ?? "unknown";
  const originalBody = getMessageBody(replyToEvent) ?? "";

  await room.client.sendMessage(room.roomId, {
    msgtype: MsgType.Text,
    body: buildFallbackReplyBody(sender, originalBody, body.trim()),
    "m.relates_to": {
      "m.in_reply_to": {
        event_id: replyEventId,
      },
    },
  });
}

export async function sendThreadMessage(
  room: Room,
  rootEventId: string,
  body: string,
  replyToEvent?: MatrixEvent,
): Promise<void> {
  if (replyToEvent?.getId()) {
    const sender = replyToEvent.getSender() ?? "unknown";
    const originalBody = getMessageBody(replyToEvent) ?? "";
    await room.client.sendMessage(room.roomId, rootEventId, {
      msgtype: MsgType.Text,
      body: buildFallbackReplyBody(sender, originalBody, body.trim()),
      "m.relates_to": {
        "m.in_reply_to": {
          event_id: replyToEvent.getId()!,
        },
      },
    });
    return;
  }

  await room.client.sendTextMessage(room.roomId, rootEventId, body.trim());
}

