"use client";

import { FormEvent, useEffect, useState } from "react";
import type { MatrixClient } from "matrix-js-sdk";
import { inviteUserToRoom } from "@/lib/matrix/rooms";

type InviteUserDialogProps = {
  client: MatrixClient;
  roomId: string;
  roomName: string;
  isOpen: boolean;
  onClose: () => void;
  onInvited: () => void;
};

type SearchResult = {
  userId: string;
  displayName?: string;
};

export function InviteUserDialog({
  client,
  roomId,
  roomName,
  isOpen,
  onClose,
  onInvited,
}: InviteUserDialogProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [invitingUserId, setInvitingUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setResults([]);
      setError(null);
      return;
    }

    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setError(null);
      try {
        const response = await client.searchUserDirectory({
          term,
          limit: 20,
        });
        const myUserId = client.getUserId();
        setResults(
          response.results
            .filter((user) => user.user_id !== myUserId)
            .map((user) => ({
              userId: user.user_id,
              displayName: user.display_name,
            })),
        );
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "ユーザー検索に失敗しました。",
        );
        setResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [client, isOpen, query]);

  if (!isOpen) {
    return null;
  }

  const handleInvite = async (userId: string) => {
    if (invitingUserId) {
      return;
    }

    setInvitingUserId(userId);
    setError(null);
    try {
      await inviteUserToRoom(client, roomId, userId);
      onInvited();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ユーザーの招待に失敗しました。",
      );
    } finally {
      setInvitingUserId(null);
    }
  };

  const handleManualInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const userId = query.trim();
    if (!userId.startsWith("@") || invitingUserId) {
      setError("有効なユーザーID（@user:server）を入力してください。");
      return;
    }
    await handleInvite(userId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--ui-overlay)" }}
    >
      <div className="w-full max-w-md rounded-xl bg-ui-surface p-6 shadow-lg">
        <h2 className="text-lg font-semibold text-ui-text">ユーザーを招待</h2>
        <p className="mt-1 text-xs text-ui-text-secondary">
          「{roomName}」に招待するユーザーを検索
        </p>
        <form onSubmit={handleManualInvite} className="mt-4">
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="alice または @alice:localhost"
            className="w-full rounded-lg border border-ui-input-border bg-ui-input-bg px-3 py-2 text-sm text-ui-text outline-none focus:border-ui-text-secondary"
            autoFocus
          />
        </form>
        <div className="mt-3 max-h-64 overflow-y-auto">
          {query.trim().length < 2 ? (
            <p className="px-1 py-2 text-xs text-ui-text-secondary">
              2文字以上入力するか、ユーザーIDを直接入力してください
            </p>
          ) : isSearching ? (
            <p className="px-1 py-2 text-xs text-ui-text-secondary">検索中...</p>
          ) : results.length === 0 ? (
            <p className="px-1 py-2 text-xs text-ui-text-secondary">
              検索結果がありません。EnterでユーザーIDを直接招待できます
            </p>
          ) : (
            <ul className="space-y-1">
              {results.map((user) => (
                <li key={user.userId}>
                  <button
                    type="button"
                    disabled={Boolean(invitingUserId)}
                    onClick={() => handleInvite(user.userId)}
                    className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition hover:bg-ui-hover disabled:opacity-60"
                  >
                    <span className="text-sm font-medium text-ui-text">
                      {user.displayName ?? user.userId.split(":")[0].replace("@", "")}
                    </span>
                    <span className="text-xs text-ui-text-secondary">{user.userId}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {error ? <p className="mt-3 text-xs text-red-600">{error}</p> : null}
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-ui-border px-4 py-2 text-sm text-ui-text"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
