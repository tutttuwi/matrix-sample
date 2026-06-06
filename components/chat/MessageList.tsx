"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  EventType,
  type MatrixEvent,
  RoomEvent,
  type Room,
} from "matrix-js-sdk";

type MessageListProps = {
  room: Room | null;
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

export function MessageList({ room }: MessageListProps) {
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

      // 新着メッセージは末尾追加 (toStartOfTimeline === false)。
      // 過去ログ取得は先頭追加なので、その都度タイムライン全体を再読み込みする。
      if (toStartOfTimeline) {
        refreshMessages();
        return;
      }

      refreshMessages();
    };

    room.on(RoomEvent.Timeline, onTimeline);
    room.on(RoomEvent.LocalEchoUpdated, refreshMessages);
    room.on(RoomEvent.Redaction, refreshMessages);

    return () => {
      room.removeListener(RoomEvent.Timeline, onTimeline);
      room.removeListener(RoomEvent.LocalEchoUpdated, refreshMessages);
      room.removeListener(RoomEvent.Redaction, refreshMessages);
    };
  }, [room, refreshMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [events]);

  if (!room) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
        ルームを選択してください
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
        まだメッセージがありません
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
      {events.map((event) => {
        const body = getMessageBody(event);
        if (!body) {
          return null;
        }

        const sender = event.getSender() ?? "unknown";
        const senderName = sender.split(":")[0].replace("@", "");

        return (
          <div key={eventKey(event)} className="flex flex-col">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-medium text-zinc-900">{senderName}</span>
              <span className="text-xs text-zinc-400">
                {formatTime(event.getTs())}
              </span>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700">{body}</p>
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
