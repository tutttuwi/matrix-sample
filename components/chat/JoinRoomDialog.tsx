"use client";

import { FormEvent, useState } from "react";
import type { MatrixClient } from "matrix-js-sdk";

type JoinRoomDialogProps = {
  client: MatrixClient;
  isOpen: boolean;
  onClose: () => void;
  onJoined: (roomId: string) => void;
};

export function JoinRoomDialog({
  client,
  isOpen,
  onClose,
  onJoined,
}: JoinRoomDialogProps) {
  const [roomIdOrAlias, setRoomIdOrAlias] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!roomIdOrAlias.trim() || isJoining) {
      return;
    }

    setIsJoining(true);
    setError(null);

    try {
      const room = await client.joinRoom(roomIdOrAlias.trim());
      setRoomIdOrAlias("");
      onJoined(room.roomId);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ルームへの参加に失敗しました。",
      );
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--ui-overlay)" }}
    >
      <div className="w-full max-w-md rounded-xl bg-ui-surface p-6 shadow-lg">
        <h2 className="text-lg font-semibold text-ui-text">ルームに参加</h2>
        <p className="mt-1 text-xs text-ui-text-secondary">
          Room ID（!xxx:localhost）または alias（#xxx:localhost）を入力
        </p>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <input
            type="text"
            value={roomIdOrAlias}
            onChange={(event) => setRoomIdOrAlias(event.target.value)}
            placeholder="!abc:localhost"
            className="w-full rounded-lg border border-ui-input-border bg-ui-input-bg px-3 py-2 text-sm text-ui-text outline-none focus:border-ui-text-secondary"
          />
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-ui-border px-4 py-2 text-sm text-ui-text"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={!roomIdOrAlias.trim() || isJoining}
              className="rounded-md bg-ui-primary px-4 py-2 text-sm text-ui-primary-text disabled:opacity-60"
            >
              {isJoining ? "参加中..." : "参加"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
