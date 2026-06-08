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

function getTextMessageContent(
  event: MatrixEvent,
): { msgtype: string; body: string } | null {
  if (event.isRedacted()) {
    return null;
  }

  let content: Record<string, unknown> | null = null;

  if (event.getType() === EventType.RoomMessage) {
    content = event.getContent();
  } else if (event.isEncrypted()) {
    const clearContent = event.getClearContent();
    if (clearContent) {
      content = clearContent;
    } else if (event.isDecryptionFailure()) {
      return {
        msgtype: MsgType.Text,
        body: "（メッセージを復号できませんでした）",
      };
    } else {
      return null;
    }
  }

  if (
    content?.msgtype === MsgType.Text &&
    typeof content.body === "string"
  ) {
    return { msgtype: MsgType.Text, body: content.body };
  }

  return null;
}

export function isTextMessage(event: MatrixEvent): boolean {
  return getTextMessageContent(event) !== null;
}

export function isDecryptingMessage(event: MatrixEvent): boolean {
  return event.isEncrypted() && !event.getClearContent() && !event.isDecryptionFailure();
}

export function getMessageBody(event: MatrixEvent): string | null {
  return getTextMessageContent(event)?.body ?? null;
}

export function isRedactedMessage(event: MatrixEvent): boolean {
  if (!event.isRedacted()) {
    return false;
  }

  return (
    event.getType() === EventType.RoomMessage || event.isEncrypted()
  );
}

export function isDisplayableMessage(event: MatrixEvent): boolean {
  return isTextMessage(event) || isRedactedMessage(event);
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
    .filter((event) => isDisplayableMessage(event) && !isThreadReply(event));
}

export function collectThreadMessages(
  room: Room,
  rootEventId: string,
): MatrixEvent[] {
  const thread = room.getThread(rootEventId);
  if (thread) {
    const events = thread.events.filter((event) => isDisplayableMessage(event));
    if (events.length > 0) {
      return events;
    }
  }

  return room
    .getLiveTimeline()
    .getEvents()
    .filter(
      (event) =>
        isDisplayableMessage(event) &&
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

