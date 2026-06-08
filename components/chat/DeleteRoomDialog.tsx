"use client";

import type { MatrixClient, Room } from "matrix-js-sdk";
import { useState } from "react";
import {
  deleteRoom,
  getDeleteRoomPermission,
  getRoomLabel,
} from "@/lib/matrix/rooms";

type DeleteRoomDialogProps = {
  client: MatrixClient;
  room: Room;
  currentUserId: string;
  isOpen: boolean;
  onClose: () => void;
  onDeleted: () => void;
};

export function DeleteRoomDialog({
  client,
  room,
  currentUserId,
  isOpen,
  onClose,
  onDeleted,
}: DeleteRoomDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const roomName = getRoomLabel(room, currentUserId);
  const kindLabel = room.isSpaceRoom() ? "スペース" : "ルーム";
  const permission = getDeleteRoomPermission(client, room, currentUserId);

  const handleDelete = async () => {
    if (isDeleting || !permission.allowed) {
      return;
    }

    setIsDeleting(true);
    setError(null);
    try {
      await deleteRoom(client, room);
      onDeleted();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "削除に失敗しました。",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--ui-overlay)" }}
    >
      <div className="w-full max-w-md rounded-xl bg-ui-surface p-6 shadow-lg">
        <h2 className="text-lg font-semibold text-ui-text">
          {kindLabel}を削除
        </h2>
        <p className="mt-2 text-sm text-ui-text-secondary">
          「{roomName}」を削除しますか？
        </p>
        <p className="mt-2 text-xs text-ui-text-secondary">
          {permission.reason}
        </p>
        {room.isSpaceRoom() ? (
          <p className="mt-2 text-xs text-ui-text-secondary">
            スペースを削除しても、配下のルーム自体は自動では削除されません。
          </p>
        ) : null}
        {error ? <p className="mt-3 text-xs text-red-600">{error}</p> : null}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="rounded-md border border-ui-border px-4 py-2 text-sm text-ui-text disabled:opacity-60"
          >
            キャンセル
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting || !permission.allowed}
            className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDeleting ? "削除中..." : "削除する"}
          </button>
        </div>
      </div>
    </div>
  );
}
