"use client";

import { FormEvent, useState } from "react";
import type { Room } from "matrix-js-sdk";

type MessageInputProps = {
  room: Room | null;
};

export function MessageInput({ room }: MessageInputProps) {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!room || !message.trim() || isSending) {
      return;
    }

    setIsSending(true);
    setError(null);

    try {
      await room.client.sendTextMessage(room.roomId, message.trim());
      setMessage("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "メッセージの送信に失敗しました。",
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-ui-border bg-ui-surface p-4"
    >
      <div className="flex gap-2">
        <input
          type="text"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={room ? "メッセージを入力..." : "ルームを選択してください"}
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
  );
}
