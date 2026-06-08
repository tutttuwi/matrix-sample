"use client";

import { FormEvent, useState } from "react";
import type { MatrixClient } from "matrix-js-sdk";
import { createSpace, parseInviteList } from "@/lib/matrix/rooms";

type CreateSpaceDialogProps = {
  client: MatrixClient;
  isOpen: boolean;
  onClose: () => void;
  onCreated: (spaceId: string) => void;
};

export function CreateSpaceDialog({
  client,
  isOpen,
  onClose,
  onCreated,
}: CreateSpaceDialogProps) {
  const [name, setName] = useState("");
  const [inviteInput, setInviteInput] = useState("");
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
      const spaceId = await createSpace(client, name, {
        invite: parseInviteList(inviteInput),
      });
      setName("");
      setInviteInput("");
      onCreated(spaceId);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "スペースの作成に失敗しました。",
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
        <h2 className="text-lg font-semibold text-ui-text">スペースを作成</h2>
        <p className="mt-1 text-xs text-ui-text-secondary">
          スペースを作成し、メンバーを招待できます
        </p>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="スペース名"
            className="w-full rounded-lg border border-ui-input-border bg-ui-input-bg px-3 py-2 text-sm text-ui-text outline-none focus:border-ui-text-secondary"
          />
          <div>
            <input
              type="text"
              value={inviteInput}
              onChange={(event) => setInviteInput(event.target.value)}
              placeholder="招待するユーザーID（カンマ区切り・任意）"
              className="w-full rounded-lg border border-ui-input-border bg-ui-input-bg px-3 py-2 text-sm text-ui-text outline-none focus:border-ui-text-secondary"
            />
            <p className="mt-1 text-xs text-ui-text-secondary">
              例: @bob:localhost, @carol:localhost
            </p>
          </div>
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
