"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  EventType,
  type MatrixEvent,
  RoomEvent,
  RoomStateEvent,
  type Room,
} from "matrix-js-sdk";
import { useMatrix } from "@/contexts/MatrixProvider";
import { getSenderDisplayInfo } from "@/lib/matrix/member";
import { MessageAvatar } from "./MessageAvatar";

type MessageListProps = {
  room: Room | null;
  currentUserId: string | null;
};

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getMessageBody(event: MatrixEvent): string | null {
  if (event.getType() !== EventType.RoomMessage) {
    return null;
  }
  const content = event.getContent();
  if (content.msgtype !== "m.text" || typeof content.body !== "string") {
    return null;
  }
  return content.body;
}

function collectMessages(room: Room): MatrixEvent[] {
  return room
    .getLiveTimeline()
    .getEvents()
    .filter((event) => getMessageBody(event) !== null);
}

function eventKey(event: MatrixEvent): string {
  return event.getId() ?? event.getTxnId() ?? `${event.getSender()}-${event.getTs()}`;
}

export function MessageList({ room, currentUserId }: MessageListProps) {
  const { displayName } = useMatrix();
  const [events, setEvents] = useState<MatrixEvent[]>(() =>
    room ? collectMessages(room) : [],
  );
  const bottomRef = useRef<HTMLDivElement>(null);

  const refreshMessages = useCallback(() => {
    if (!room) {
      setEvents([]);
      return;
    }
    setEvents(collectMessages(room));
  }, [room]);

  useEffect(() => {
    if (!room) {
      return;
    }

    const onTimeline = (
      _event: MatrixEvent,
      timelineRoom: Room | undefined,
      toStartOfTimeline: boolean | undefined,
    ) => {
      if (timelineRoom?.roomId !== room.roomId) {
        return;
      }

      if (toStartOfTimeline) {
        refreshMessages();
        return;
      }

      refreshMessages();
    };

    const onMemberUpdate = () => {
      refreshMessages();
    };

    room.on(RoomEvent.Timeline, onTimeline);
    room.on(RoomEvent.LocalEchoUpdated, refreshMessages);
    room.on(RoomEvent.Redaction, refreshMessages);
    room.on(RoomStateEvent.Members, onMemberUpdate);

    return () => {
      room.removeListener(RoomEvent.Timeline, onTimeline);
      room.removeListener(RoomEvent.LocalEchoUpdated, refreshMessages);
      room.removeListener(RoomEvent.Redaction, refreshMessages);
      room.removeListener(RoomStateEvent.Members, onMemberUpdate);
    };
  }, [room, refreshMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [events]);

  if (!room) {
    return (
      <div
        className="flex flex-1 items-center justify-center text-sm"
        style={{ color: "var(--chat-message-meta)" }}
      >
        ルームを選択してください
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div
        className="flex flex-1 items-center justify-center text-sm"
        style={{ color: "var(--chat-message-meta)" }}
      >
        まだメッセージがありません
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
      {events.map((event) => {
        const body = getMessageBody(event);
        if (!body) {
          return null;
        }

        const sender = event.getSender() ?? "unknown";
        const isSelf = currentUserId !== null && sender === currentUserId;
        const senderInfo = getSenderDisplayInfo(room, sender, {
          fallbackDisplayName: displayName,
        });

        return (
          <div
            key={eventKey(event)}
            className={`flex gap-2 ${isSelf ? "flex-row-reverse" : "flex-row"}`}
          >
            <MessageAvatar
              name={senderInfo.name}
              avatarUrl={senderInfo.avatarUrl}
            />
            <div
              className={`flex min-w-0 max-w-[75%] flex-col ${
                isSelf ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`mb-1 flex items-center gap-2 ${
                  isSelf ? "flex-row-reverse" : "flex-row"
                }`}
              >
                <span className="text-xs font-semibold text-ui-text">
                  {senderInfo.name}
                </span>
                <span
                  className="text-[10px]"
                  style={{ color: "var(--chat-message-meta)" }}
                >
                  {formatTime(event.getTs())}
                </span>
              </div>
              <div
                className={`rounded-2xl px-4 py-2 ${
                  isSelf ? "rounded-br-md" : "rounded-bl-md"
                }`}
                style={{
                  backgroundColor: isSelf
                    ? "var(--chat-message-self-bg)"
                    : "var(--chat-message-other-bg)",
                }}
              >
                <p
                  className="whitespace-pre-wrap text-sm leading-relaxed"
                  style={{
                    color: isSelf
                      ? "var(--chat-message-self-text)"
                      : "var(--chat-message-other-text)",
                  }}
                >
                  {body}
                </p>
              </div>
            </div>
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
