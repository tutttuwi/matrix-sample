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
} from "@/lib/matrix/messages";
import { MessageAvatar } from "./MessageAvatar";
import { QuotedMessageBlock } from "./QuotedMessageBlock";
import { messageElementId, useMessageScroll } from "./useMessageScroll";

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

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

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
        if (!body) {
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
          return null;
        }

        const sender = event.getSender() ?? "unknown";
        const isSelf = currentUserId !== null && sender === currentUserId;
        const senderInfo = getSenderDisplayInfo(room, sender, {
          fallbackDisplayName: displayName,
        });
        const quote = getQuotedReply(room, event);
        const threadCount = getThreadReplyCount(room, event);
        const eventId = event.getId();

        const isHighlighted = highlightEventId === eventId;

        return (
          <div
            key={eventKey(event)}
            id={eventId ? messageElementId(eventId) : undefined}
            className={`group flex gap-2 scroll-mt-4 transition-shadow ${
              isSelf ? "flex-row-reverse" : "flex-row"
            } ${isHighlighted ? "rounded-lg ring-2 ring-ui-primary" : ""}`}
          >
            <MessageAvatar
              name={senderInfo.name}
              avatarUrl={senderInfo.avatarUrl}
              onClick={
                !isSelf && sender !== "unknown" && onOpenDm
                  ? () => onOpenDm(sender)
                  : undefined
              }
              disabled={isSelf}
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
                {quote ? (
                  <QuotedMessageBlock
                    quote={quote}
                    isSelf={isSelf}
                    onNavigate={onNavigateToMessage}
                  />
                ) : null}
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
              {(threadCount ?? 0) > 0 && onOpenThread && eventId ? (
                <button
                  type="button"
                  onClick={() => onOpenThread(eventId)}
                  className={`mt-1 text-xs font-medium text-ui-primary hover:underline ${
                    isSelf ? "self-end" : "self-start"
                  }`}
                >
                  {threadCount} 件の返信
                </button>
              ) : null}
              <div
                className={`mt-1 flex gap-2 ${isSelf ? "flex-row-reverse" : "flex-row"}`}
              >
                {onReply ? (
                  <button
                    type="button"
                    onClick={() => onReply(event)}
                    className="text-[10px] text-ui-text-secondary opacity-0 transition hover:text-ui-text group-hover:opacity-100"
                  >
                    返信
                  </button>
                ) : null}
                {onOpenThread && eventId && (threadCount ?? 0) === 0 ? (
                  <button
                    type="button"
                    onClick={() => onOpenThread(eventId)}
                    className="text-[10px] text-ui-text-secondary opacity-0 transition hover:text-ui-text group-hover:opacity-100"
                  >
                    スレッド
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
