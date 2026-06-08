"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MatrixEventEvent,
  type MatrixEvent,
  RoomEvent,
  RoomStateEvent,
  ThreadEvent,
  type Room,
} from "matrix-js-sdk";
import { useMatrix } from "@/contexts/MatrixProvider";
import { getSenderDisplayInfo } from "@/lib/matrix/member";
import {
  collectMainTimelineMessages,
  getMessageBody,
  getQuotedReply,
  getThreadReplyCount,
  isDecryptingMessage,
  isDisplayableMessage,
  isRedactedMessage,
} from "@/lib/matrix/messages";
import { MessageItem } from "./MessageItem";
import { useMessageScroll } from "./useMessageScroll";

type MessageListProps = {
  room: Room | null;
  currentUserId: string | null;
  onReply?: (event: MatrixEvent) => void;
  onOpenThread?: (rootEventId: string) => void;
  onOpenDm?: (userId: string) => void;
  onNavigateToMessage?: (eventId: string) => void;
  scrollToEventId?: string | null;
  highlightEventId?: string | null;
};

function eventKey(event: MatrixEvent): string {
  return event.getId() ?? event.getTxnId() ?? `${event.getSender()}-${event.getTs()}`;
}

export function MessageList({
  room,
  currentUserId,
  onReply,
  onOpenThread,
  onOpenDm,
  onNavigateToMessage,
  scrollToEventId,
  highlightEventId,
}: MessageListProps) {
  const { displayName } = useMatrix();
  const [events, setEvents] = useState<MatrixEvent[]>(() =>
    room ? collectMainTimelineMessages(room) : [],
  );
  const bottomRef = useRef<HTMLDivElement>(null);

  const refreshMessages = useCallback(() => {
    if (!room) {
      setEvents([]);
      return;
    }
    setEvents(collectMainTimelineMessages(room));
  }, [room]);

  useEffect(() => {
    if (!room) {
      return;
    }

    const onTimeline = (
      event: MatrixEvent,
      timelineRoom: Room | undefined,
      toStartOfTimeline: boolean | undefined,
    ) => {
      if (timelineRoom?.roomId !== room.roomId) {
        return;
      }

      if (event.isEncrypted() && !event.getClearContent()) {
        event.once(MatrixEventEvent.Decrypted, () => {
          refreshMessages();
        });
      }

      if (toStartOfTimeline) {
        refreshMessages();
        return;
      }

      refreshMessages();
    };

    const onThreadUpdate = () => {
      refreshMessages();
    };

    room.on(RoomEvent.Timeline, onTimeline);
    room.on(RoomEvent.LocalEchoUpdated, refreshMessages);
    room.on(RoomEvent.Redaction, refreshMessages);
    room.on(RoomStateEvent.Members, refreshMessages);
    room.on(ThreadEvent.NewReply, onThreadUpdate);
    room.on(ThreadEvent.Update, onThreadUpdate);

    return () => {
      room.removeListener(RoomEvent.Timeline, onTimeline);
      room.removeListener(RoomEvent.LocalEchoUpdated, refreshMessages);
      room.removeListener(RoomEvent.Redaction, refreshMessages);
      room.removeListener(RoomStateEvent.Members, refreshMessages);
      room.removeListener(ThreadEvent.NewReply, onThreadUpdate);
      room.removeListener(ThreadEvent.Update, onThreadUpdate);
    };
  }, [room, refreshMessages]);

  useMessageScroll(scrollToEventId, Boolean(scrollToEventId));

  useEffect(() => {
    if (scrollToEventId) {
      return;
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [events, scrollToEventId]);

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
        if (!body && !isRedactedMessage(event)) {
          if (isDecryptingMessage(event)) {
            return (
              <div
                key={eventKey(event)}
                className="text-center text-xs"
                style={{ color: "var(--chat-message-meta)" }}
              >
                メッセージを復号しています…
              </div>
            );
          }
          if (!isDisplayableMessage(event)) {
            return null;
          }
        }

        const sender = event.getSender() ?? "unknown";
        const senderInfo = getSenderDisplayInfo(room, sender, {
          fallbackDisplayName: displayName,
        });
        const quote = getQuotedReply(room, event);
        const threadCount = getThreadReplyCount(room, event);
        const eventId = event.getId();
        const isHighlighted = highlightEventId === eventId;

        return (
          <MessageItem
            key={eventKey(event)}
            room={room}
            event={event}
            currentUserId={currentUserId}
            senderInfo={senderInfo}
            body={body}
            quote={quote}
            threadCount={threadCount}
            isHighlighted={isHighlighted}
            onReply={onReply}
            onOpenThread={onOpenThread}
            onOpenDm={onOpenDm}
            onNavigateToMessage={onNavigateToMessage}
            onMessagesChanged={refreshMessages}
          />
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
