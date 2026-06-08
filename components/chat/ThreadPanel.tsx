"use client";

import { useCallback, useEffect, useState } from "react";
import {
  MatrixEventEvent,
  RoomEvent,
  ThreadEvent,
  type MatrixEvent,
  type Room,
} from "matrix-js-sdk";
import { MessageInput, type ComposerMode } from "./MessageInput";
import { MessageAvatar } from "./MessageAvatar";
import { QuotedMessageBlock } from "./QuotedMessageBlock";
import { messageElementId, useMessageScroll } from "./useMessageScroll";
import { useMatrix } from "@/contexts/MatrixProvider";
import { getSenderDisplayInfo } from "@/lib/matrix/member";
import {
  collectThreadMessages,
  getMessageBody,
  getQuotedReply,
  isDecryptingMessage,
} from "@/lib/matrix/messages";

type ThreadPanelProps = {
  room: Room;
  rootEventId: string;
  currentUserId: string | null;
  onClose: () => void;
  onOpenDm: (userId: string) => void;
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

export function ThreadPanel({
  room,
  rootEventId,
  currentUserId,
  onClose,
  onOpenDm,
  onNavigateToMessage,
  scrollToEventId,
  highlightEventId,
}: ThreadPanelProps) {
  const { displayName } = useMatrix();
  const [events, setEvents] = useState<MatrixEvent[]>(() =>
    collectThreadMessages(room, rootEventId),
  );
  const [composerMode, setComposerMode] = useState<ComposerMode>({
    type: "thread",
    rootEventId,
  });

  const refreshMessages = useCallback(() => {
    setEvents(collectThreadMessages(room, rootEventId));
  }, [room, rootEventId]);

  useEffect(() => {
    setComposerMode({ type: "thread", rootEventId });
    refreshMessages();
  }, [rootEventId, refreshMessages]);

  useEffect(() => {
    const onTimeline = (
      event: MatrixEvent,
      timelineRoom: Room | undefined,
    ) => {
      if (timelineRoom?.roomId !== room.roomId) {
        return;
      }

      if (event.isEncrypted() && !event.getClearContent()) {
        event.once(MatrixEventEvent.Decrypted, () => {
          refreshMessages();
        });
      }

      refreshMessages();
    };

    const onThreadUpdate = () => {
      refreshMessages();
    };

    room.on(RoomEvent.Timeline, onTimeline);
    room.on(RoomEvent.LocalEchoUpdated, refreshMessages);
    room.on(RoomEvent.Redaction, refreshMessages);
    room.on(ThreadEvent.NewReply, onThreadUpdate);
    room.on(ThreadEvent.Update, onThreadUpdate);

    return () => {
      room.removeListener(RoomEvent.Timeline, onTimeline);
      room.removeListener(RoomEvent.LocalEchoUpdated, refreshMessages);
      room.removeListener(RoomEvent.Redaction, refreshMessages);
      room.removeListener(ThreadEvent.NewReply, onThreadUpdate);
      room.removeListener(ThreadEvent.Update, onThreadUpdate);
    };
  }, [room, refreshMessages]);

  useMessageScroll(scrollToEventId, Boolean(scrollToEventId));

  return (
    <aside
      className="flex w-96 flex-col border-l border-ui-border"
      style={{ backgroundColor: "var(--chat-surface)" }}
    >
      <div className="flex items-center justify-between border-b border-ui-border px-4 py-3">
        <h3 className="text-sm font-semibold text-ui-text">スレッド</h3>
        <button
          type="button"
          onClick={onClose}
          className="text-sm text-ui-text-secondary hover:text-ui-text"
        >
          閉じる
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
        {events.length === 0 ? (
          <p className="text-sm text-ui-text-secondary">
            まだスレッドの返信がありません
          </p>
        ) : (
          events.map((event) => {
            const body = getMessageBody(event);
            if (!body) {
              if (isDecryptingMessage(event)) {
                return (
                  <p
                    key={eventKey(event)}
                    className="text-center text-xs"
                    style={{ color: "var(--chat-message-meta)" }}
                  >
                    メッセージを復号しています…
                  </p>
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
            const eventId = event.getId();
            const isHighlighted = highlightEventId === eventId;

            return (
              <div
                key={eventKey(event)}
                id={eventId ? messageElementId(eventId) : undefined}
                className={`flex scroll-mt-4 gap-2 transition-shadow ${
                  isSelf ? "flex-row-reverse" : "flex-row"
                } ${isHighlighted ? "rounded-lg ring-2 ring-ui-primary" : ""}`}
              >
                <MessageAvatar
                  name={senderInfo.name}
                  avatarUrl={senderInfo.avatarUrl}
                  onClick={
                    !isSelf && sender !== "unknown"
                      ? () => onOpenDm(sender)
                      : undefined
                  }
                  disabled={isSelf}
                />
                <div
                  className={`flex min-w-0 max-w-[85%] flex-col ${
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
                    className="rounded-2xl px-4 py-2"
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
                  {!isSelf ? (
                    <button
                      type="button"
                      onClick={() =>
                        setComposerMode({
                          type: "thread",
                          rootEventId,
                          replyToEvent: event,
                        })
                      }
                      className="mt-1 text-[10px] text-ui-text-secondary hover:text-ui-text"
                    >
                      返信
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      <MessageInput
        room={room}
        mode={composerMode}
        onModeClear={() =>
          setComposerMode({ type: "thread", rootEventId })
        }
      />
    </aside>
  );
}
