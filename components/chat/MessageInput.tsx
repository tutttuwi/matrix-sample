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
      className="border-t border-zinc-200 bg-white p-4"
    >
      <div className="flex gap-2">
        <input
          type="text"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={room ? "メッセージを入力..." : "ルームを選択してください"}
          disabled={!room || isSending}
          className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-500 disabled:bg-zinc-50"
        />
        <button
          type="submit"
          disabled={!room || !message.trim() || isSending}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          送信
        </button>
      </div>
      {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
    </form>
  );
}
