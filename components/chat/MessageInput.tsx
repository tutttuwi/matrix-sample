"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import type { MatrixEvent, Room } from "matrix-js-sdk";
import { ComposerPreview } from "./ComposerPreview";
import {
  getMessageBody,
  sendReplyMessage,
  sendThreadMessage,
} from "@/lib/matrix/messages";
import { ensureJoinedDirectRoom } from "@/lib/matrix/rooms";

export type ComposerMode =
  | { type: "normal" }
  | { type: "reply"; event: MatrixEvent }
  | { type: "thread"; rootEventId: string; replyToEvent?: MatrixEvent };

type MessageInputProps = {
  room: Room | null;
  mode?: ComposerMode;
  onModeClear?: () => void;
};

const TYPING_TIMEOUT_MS = 30_000;
const TYPING_DEBOUNCE_MS = 800;

export function MessageInput({
  room,
  mode = { type: "normal" },
  onModeClear,
}: MessageInputProps) {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const stopTyping = useCallback(() => {
    if (!room || !isTypingRef.current) {
      return;
    }
    isTypingRef.current = false;
    room.client.sendTyping(room.roomId, false, 0).catch(() => {});
  }, [room]);

  const notifyTyping = (value: string) => {
    if (!room) {
      return;
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }

    if (!value.trim()) {
      stopTyping();
      return;
    }

    if (!isTypingRef.current) {
      isTypingRef.current = true;
      room.client.sendTyping(room.roomId, true, TYPING_TIMEOUT_MS).catch(() => {});
    }

    typingTimeoutRef.current = setTimeout(() => {
      stopTyping();
    }, TYPING_DEBOUNCE_MS);
  };

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      stopTyping();
    };
  }, [room?.roomId, stopTyping]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!room || !message.trim() || isSending) {
      return;
    }

    setIsSending(true);
    setError(null);
    stopTyping();

    try {
      await ensureJoinedDirectRoom(room);

      if (mode.type === "reply") {
        await sendReplyMessage(room, mode.event, message);
        onModeClear?.();
      } else if (mode.type === "thread") {
        await sendThreadMessage(
          room,
          mode.rootEventId,
          message,
          mode.replyToEvent,
        );
        onModeClear?.();
      } else {
        await room.client.sendTextMessage(room.roomId, message.trim());
      }
      setMessage("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "メッセージの送信に失敗しました。",
      );
    } finally {
      setIsSending(false);
    }
  };

  const preview =
    mode.type === "reply"
      ? {
          label: "返信先",
          text: getMessageBody(mode.event) ?? "",
        }
      : mode.type === "thread" && mode.replyToEvent
        ? {
            label: "スレッド内返信",
            text: getMessageBody(mode.replyToEvent) ?? "",
          }
        : mode.type === "thread"
          ? {
              label: "スレッドに返信",
              text: "",
            }
          : null;

  const placeholder =
    mode.type === "reply"
      ? "返信を入力..."
      : mode.type === "thread"
        ? "スレッドに返信..."
        : room
          ? "メッセージを入力..."
          : "ルームを選択してください";

  return (
    <div className="border-t border-ui-border bg-ui-surface">
      {preview ? (
        <ComposerPreview
          label={preview.label}
          preview={preview.text || "（メッセージ）"}
          onCancel={() => onModeClear?.()}
        />
      ) : null}
      <form onSubmit={handleSubmit} className="p-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={message}
            onChange={(event) => {
              const nextValue = event.target.value;
              setMessage(nextValue);
              notifyTyping(nextValue);
            }}
            onBlur={stopTyping}
            placeholder={placeholder}
            disabled={!room || isSending}
            className="flex-1 rounded-lg border border-ui-input-border bg-ui-input-bg px-3 py-2 text-sm text-ui-text outline-none focus:border-ui-text-secondary disabled:bg-ui-disabled-bg"
          />
          <button
            type="submit"
            disabled={!room || !message.trim() || isSending}
            className="rounded-lg bg-ui-primary px-4 py-2 text-sm font-medium text-ui-primary-text transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            送信
          </button>
        </div>
        {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
      </form>
    </div>
  );
}
