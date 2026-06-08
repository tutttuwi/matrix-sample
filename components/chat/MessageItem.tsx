"use client";

import { useCallback, useRef, useState } from "react";
import type { MatrixEvent, Room } from "matrix-js-sdk";
import type { SenderDisplayInfo } from "@/lib/matrix/member";
import type { QuotedMessage } from "@/lib/matrix/messages";
import { isRedactedMessage } from "@/lib/matrix/messages";
import { buildMessagePermalink } from "@/lib/matrix/permalink";
import { getReactionsForMessage, toggleReaction } from "@/lib/matrix/reactions";
import { canRedactMessage, redactMessage } from "@/lib/matrix/redact";
import { useMatrix } from "@/contexts/MatrixProvider";
import { MessageAvatar } from "./MessageAvatar";
import { QuotedMessageBlock } from "./QuotedMessageBlock";
import { ReactionBadge } from "./ReactionBadge";
import { ReactionPicker } from "./ReactionPicker";
import { messageElementId } from "./useMessageScroll";

type MessageItemProps = {
  room: Room;
  event: MatrixEvent;
  currentUserId: string | null;
  senderInfo: SenderDisplayInfo;
  body: string | null;
  quote: QuotedMessage | null;
  threadCount?: number | null;
  isHighlighted?: boolean;
  maxWidthClass?: string;
  onReply?: (event: MatrixEvent) => void;
  onOpenThread?: (rootEventId: string) => void;
  onOpenDm?: (userId: string) => void;
  onNavigateToMessage?: (eventId: string) => void;
  onMessagesChanged?: () => void;
};

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MessageItem({
  room,
  event,
  currentUserId,
  senderInfo,
  body,
  quote,
  threadCount,
  isHighlighted = false,
  maxWidthClass = "max-w-[75%]",
  onReply,
  onOpenThread,
  onOpenDm,
  onNavigateToMessage,
  onMessagesChanged,
}: MessageItemProps) {
  const { displayName } = useMatrix();
  const pickerAnchorRef = useRef<HTMLDivElement>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const sender = event.getSender() ?? "unknown";
  const isSelf = currentUserId !== null && sender === currentUserId;
  const eventId = event.getId();
  const isRedacted = isRedactedMessage(event);
  const reactions = eventId
    ? getReactionsForMessage(room, eventId, currentUserId).filter(
        (reaction) => reaction.count > 0,
      )
    : [];
  const canDelete = canRedactMessage(room, event, currentUserId);

  const handleToggleReaction = useCallback(
    async (key: string) => {
      if (!eventId) {
        return;
      }
      setActionError(null);
      try {
        await toggleReaction(room, eventId, key, currentUserId);
        onMessagesChanged?.();
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : "リアクションに失敗しました。",
        );
      }
    },
    [room, eventId, currentUserId, onMessagesChanged],
  );

  const handleCopyLink = useCallback(async () => {
    if (!eventId) {
      return;
    }
    const url = buildMessagePermalink(room.roomId, eventId);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError("リンクのコピーに失敗しました。");
    }
  }, [room.roomId, eventId]);

  const handleDelete = useCallback(async () => {
    if (!canDelete || isDeleting) {
      return;
    }
    const confirmed = window.confirm("このメッセージを削除しますか？");
    if (!confirmed) {
      return;
    }

    setIsDeleting(true);
    setActionError(null);
    try {
      await redactMessage(room, event);
      onMessagesChanged?.();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "メッセージの削除に失敗しました。",
      );
    } finally {
      setIsDeleting(false);
    }
  }, [canDelete, isDeleting, room, event, onMessagesChanged]);

  return (
    <div
      id={eventId ? messageElementId(eventId) : undefined}
      className={`group relative flex scroll-mt-4 gap-2 transition-shadow ${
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
        className={`flex min-w-0 ${maxWidthClass} flex-col ${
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

        <div ref={pickerAnchorRef}>
          <div
            className={`rounded-2xl px-4 py-2 ${
              isSelf ? "rounded-br-md" : "rounded-bl-md"
            } ${isRedacted ? "italic opacity-70" : ""}`}
            style={{
              backgroundColor: isSelf
                ? "var(--chat-message-self-bg)"
                : "var(--chat-message-other-bg)",
            }}
          >
            {quote && !isRedacted ? (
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
              {isRedacted ? "メッセージが削除されました" : body}
            </p>
          </div>

        </div>

        {!isRedacted && eventId ? (
          <ReactionPicker
            isOpen={isPickerOpen}
            anchorRef={pickerAnchorRef}
            align={isSelf ? "end" : "start"}
            onClose={() => setIsPickerOpen(false)}
            onSelect={handleToggleReaction}
          />
        ) : null}

        {reactions.length > 0 ? (
          <div
            className={`mt-1 flex flex-wrap gap-1 ${
              isSelf ? "justify-end" : "justify-start"
            }`}
          >
            {reactions.map((reaction) => (
              <ReactionBadge
                key={reaction.key}
                room={room}
                reaction={reaction}
                fallbackDisplayName={displayName}
                onToggle={handleToggleReaction}
              />
            ))}
          </div>
        ) : null}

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
          className={`mt-1 flex flex-wrap gap-2 ${
            isSelf ? "flex-row-reverse" : "flex-row"
          }`}
        >
          {!isRedacted && eventId ? (
            <button
              type="button"
              onClick={() => setIsPickerOpen((open) => !open)}
              className="text-[10px] text-ui-text-secondary opacity-0 transition hover:text-ui-text group-hover:opacity-100"
            >
              リアクション
            </button>
          ) : null}
          {onReply && !isRedacted ? (
            <button
              type="button"
              onClick={() => onReply(event)}
              className="text-[10px] text-ui-text-secondary opacity-0 transition hover:text-ui-text group-hover:opacity-100"
            >
              返信
            </button>
          ) : null}
          {onOpenThread && eventId && (threadCount ?? 0) === 0 && !isRedacted ? (
            <button
              type="button"
              onClick={() => onOpenThread(eventId)}
              className="text-[10px] text-ui-text-secondary opacity-0 transition hover:text-ui-text group-hover:opacity-100"
            >
              スレッド
            </button>
          ) : null}
          {eventId ? (
            <button
              type="button"
              onClick={handleCopyLink}
              className="text-[10px] text-ui-text-secondary opacity-0 transition hover:text-ui-text group-hover:opacity-100"
            >
              {copied ? "コピー済み" : "リンクをコピー"}
            </button>
          ) : null}
          {canDelete ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isDeleting}
              className="text-[10px] text-red-500 opacity-0 transition hover:text-red-600 group-hover:opacity-100 disabled:opacity-50"
            >
              {isDeleting ? "削除中…" : "削除"}
            </button>
          ) : null}
        </div>

        {actionError ? (
          <p className="mt-1 text-[10px] text-red-600">{actionError}</p>
        ) : null}
      </div>
    </div>
  );
}
