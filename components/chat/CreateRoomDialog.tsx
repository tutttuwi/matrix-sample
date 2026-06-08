"use client";

import { FormEvent, useState } from "react";
import { Preset, type MatrixClient } from "matrix-js-sdk";
import { withRoomEncryption } from "@/lib/matrix/crypto";

type CreateRoomDialogProps = {
  client: MatrixClient;
  isOpen: boolean;
  onClose: () => void;
  onCreated: (roomId: string) => void;
};

export function CreateRoomDialog({
  client,
  isOpen,
  onClose,
  onCreated,
}: CreateRoomDialogProps) {
  const [name, setName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim() || isCreating) {
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      const { room_id: roomId } = await client.createRoom(
        withRoomEncryption({
          name: name.trim(),
          preset: Preset.PublicChat,
        }),
      );
      setName("");
      onCreated(roomId);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ルームの作成に失敗しました。",
      );
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--ui-overlay)" }}
    >
      <div className="w-full max-w-md rounded-xl bg-ui-surface p-6 shadow-lg">
        <h2 className="text-lg font-semibold text-ui-text">ルームを作成</h2>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="ルーム名"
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
              disabled={!name.trim() || isCreating}
              className="rounded-md bg-ui-primary px-4 py-2 text-sm text-ui-primary-text disabled:opacity-60"
            >
              {isCreating ? "作成中..." : "作成"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
