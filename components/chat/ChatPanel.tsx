"use client";

import { useCallback, useEffect, useState } from "react";
import {
  KnownMembership,
  RoomEvent,
  type MatrixClient,
  type MatrixEvent,
  type Room,
} from "matrix-js-sdk";
import { DeleteRoomDialog } from "./DeleteRoomDialog";
import { InviteUserDialog } from "./InviteUserDialog";
import { MessageInput, type ComposerMode } from "./MessageInput";
import { MessageList } from "./MessageList";
import { ThreadPanel } from "./ThreadPanel";
import { TypingIndicator } from "./TypingIndicator";
import { useTypingUsers } from "./useTypingUsers";
import { findMessageLocation } from "@/lib/matrix/messages";
import {
  acceptRoomInvite,
  getDeleteRoomPermission,
  getOrCreateDirectRoom,
  getRoomLabel,
} from "@/lib/matrix/rooms";

type ChatPanelProps = {
  client: MatrixClient;
  room: Room | null;
  currentUserId: string | null;
  initialEventId?: string | null;
  onRoomJoined?: () => void;
  onSelectRoom: (roomId: string) => void;
  onRoomDeleted?: () => void;
};

export function ChatPanel({
  client,
  room,
  currentUserId,
  initialEventId,
  onRoomJoined,
  onSelectRoom,
  onRoomDeleted,
}: ChatPanelProps) {
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [membership, setMembership] = useState<string | null>(
    room?.getMyMembership() ?? null,
  );
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [composerMode, setComposerMode] = useState<ComposerMode>({
    type: "normal",
  });
  const [activeThreadRootId, setActiveThreadRootId] = useState<string | null>(
    null,
  );
  const [isOpeningDm, setIsOpeningDm] = useState(false);
  const [scrollTarget, setScrollTarget] = useState<{
    scope: "main" | "thread";
    eventId: string;
  } | null>(null);
  const [highlightEventId, setHighlightEventId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!room) {
      setMembership(null);
      return;
    }

    setMembership(room.getMyMembership());

    const onMembership = (updatedRoom: Room, nextMembership: string) => {
      if (updatedRoom.roomId !== room.roomId) {
        return;
      }
      setMembership(nextMembership);
      if (nextMembership === KnownMembership.Join) {
        onRoomJoined?.();
      }
    };

    room.on(RoomEvent.MyMembership, onMembership);
    return () => {
      room.removeListener(RoomEvent.MyMembership, onMembership);
    };
  }, [room, onRoomJoined]);

  useEffect(() => {
    setComposerMode({ type: "normal" });
    setActiveThreadRootId(null);
    setScrollTarget(null);
    setHighlightEventId(null);
  }, [room?.roomId]);

  useEffect(() => {
    if (!room || !initialEventId) {
      return;
    }

    const location = findMessageLocation(room, initialEventId);
    if (!location) {
      return;
    }

    if (location.type === "thread") {
      setActiveThreadRootId(location.rootEventId);
      setScrollTarget({ scope: "thread", eventId: initialEventId });
    } else {
      setActiveThreadRootId(null);
      setScrollTarget({ scope: "main", eventId: initialEventId });
    }
    setHighlightEventId(initialEventId);
  }, [room, initialEventId]);

  useEffect(() => {
    if (!highlightEventId) {
      return;
    }
    const timer = window.setTimeout(() => setHighlightEventId(null), 2500);
    return () => window.clearTimeout(timer);
  }, [highlightEventId]);

  useEffect(() => {
    if (!scrollTarget) {
      return;
    }
    const timer = window.setTimeout(() => setScrollTarget(null), 800);
    return () => window.clearTimeout(timer);
  }, [scrollTarget]);

  const roomName = room
    ? getRoomLabel(room, currentUserId ?? "")
    : "ルーム未選択";

  const isSpace = room?.isSpaceRoom() ?? false;
  const isInvited = membership === KnownMembership.Invite;
  const isJoined = membership === KnownMembership.Join;
  const typingUsers = useTypingUsers(isJoined ? room : null, currentUserId);
  const roomKindLabel = isSpace ? "スペース" : "ルーム";
  const deletePermission =
    room && currentUserId && isJoined
      ? getDeleteRoomPermission(client, room, currentUserId)
      : null;

  const handleAcceptInvite = useCallback(async () => {
    if (!room || isJoining) {
      return;
    }

    setIsJoining(true);
    setJoinError(null);
    try {
      await acceptRoomInvite(client, room.roomId);
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "ルームへの参加に失敗しました。",
      );
    } finally {
      setIsJoining(false);
    }
  }, [client, isJoining, room]);

  const handleReply = useCallback((event: MatrixEvent) => {
    setActiveThreadRootId(null);
    setComposerMode({ type: "reply", event });
  }, []);

  const handleOpenThread = useCallback((rootEventId: string) => {
    setComposerMode({ type: "normal" });
    setActiveThreadRootId(rootEventId);
  }, []);

  const handleNavigateToMessage = useCallback(
    (eventId: string) => {
      if (!room) {
        return;
      }

      const location = findMessageLocation(room, eventId);
      if (!location) {
        return;
      }

      if (location.type === "thread") {
        setActiveThreadRootId(location.rootEventId);
        setScrollTarget({ scope: "thread", eventId });
      } else {
        setActiveThreadRootId(null);
        setScrollTarget({ scope: "main", eventId });
      }
      setHighlightEventId(eventId);
    },
    [room],
  );

  const handleOpenDm = useCallback(
    async (userId: string) => {
      if (isOpeningDm || userId === currentUserId) {
        return;
      }

      setIsOpeningDm(true);
      try {
        const roomId = await getOrCreateDirectRoom(client, userId);
        onSelectRoom(roomId);
        onRoomJoined?.();
      } finally {
        setIsOpeningDm(false);
      }
    },
    [client, currentUserId, isOpeningDm, onRoomJoined, onSelectRoom],
  );

  return (
    <>
      <section
        className="flex min-w-0 flex-1 flex-col"
        style={{ backgroundColor: "var(--chat-surface)" }}
      >
        <div className="flex items-center justify-between border-b border-ui-border px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-ui-text">{roomName}</h2>
              {room?.hasEncryptionStateEvent() ? (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: "var(--chat-message-other-bg)",
                    color: "var(--chat-message-meta)",
                  }}
                  title="このルームのメッセージは E2E 暗号化されています"
                >
                  E2E
                </span>
              ) : null}
            </div>
            {room ? (
              <p className="text-xs text-ui-text-secondary">{room.roomId}</p>
            ) : (
              <p className="text-xs text-ui-text-secondary">
                左の一覧からルームを選択するか、新しく作成してください
              </p>
            )}
          </div>
          {room && isJoined ? (
            <div className="flex items-start gap-2">
              <button
                type="button"
                onClick={() => setIsInviteOpen(true)}
                className="rounded-md border border-ui-border px-3 py-1.5 text-xs font-medium text-ui-text hover:bg-ui-hover"
              >
                招待
              </button>
              <div className="flex flex-col items-end">
                <button
                  type="button"
                  onClick={() => setIsDeleteOpen(true)}
                  disabled={!deletePermission?.allowed}
                  title={deletePermission?.reason}
                  className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:border-ui-border disabled:text-ui-text-secondary disabled:hover:bg-transparent"
                >
                  削除
                </button>
                {deletePermission && !deletePermission.allowed ? (
                  <span className="mt-1 max-w-44 text-right text-[10px] leading-snug text-ui-text-secondary">
                    {deletePermission.reason}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {room && isInvited ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
            <p className="text-center text-sm text-ui-text-secondary">
              「{roomName}」{roomKindLabel}に招待されています。参加すると
              {isSpace
                ? "スペース内のルームを閲覧できるようになります。"
                : "メッセージの閲覧と送信ができます。"}
            </p>
            <button
              type="button"
              onClick={handleAcceptInvite}
              disabled={isJoining}
              className="rounded-lg bg-ui-primary px-6 py-2.5 text-sm font-medium text-ui-primary-text transition hover:opacity-90 disabled:opacity-60"
            >
              {isJoining ? "参加中..." : `${roomKindLabel}に参加`}
            </button>
            {joinError ? (
              <p className="text-xs text-red-600">{joinError}</p>
            ) : null}
          </div>
        ) : isJoined && isSpace ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
            <p className="text-center text-sm text-ui-text-secondary">
              スペース「{roomName}」を選択中です。左の一覧から配下のルームを選ぶか、
              「+」ボタンでルームを追加してください。
            </p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1">
            <div className="flex min-w-0 flex-1 flex-col">
              <MessageList
                key={room?.roomId ?? "no-room"}
                room={isJoined ? room : null}
                currentUserId={currentUserId}
                onReply={isJoined ? handleReply : undefined}
                onOpenThread={isJoined ? handleOpenThread : undefined}
                onOpenDm={isJoined ? handleOpenDm : undefined}
                onNavigateToMessage={
                  isJoined ? handleNavigateToMessage : undefined
                }
                scrollToEventId={
                  scrollTarget?.scope === "main" ? scrollTarget.eventId : null
                }
                highlightEventId={highlightEventId}
              />
              <TypingIndicator typingUsers={typingUsers} />
              <MessageInput
                room={isJoined ? room : null}
                mode={composerMode}
                onModeClear={() => setComposerMode({ type: "normal" })}
              />
            </div>
            {room && isJoined && activeThreadRootId ? (
              <ThreadPanel
                room={room}
                rootEventId={activeThreadRootId}
                currentUserId={currentUserId}
                onClose={() => setActiveThreadRootId(null)}
                onOpenDm={handleOpenDm}
                onNavigateToMessage={handleNavigateToMessage}
                scrollToEventId={
                  scrollTarget?.scope === "thread" ? scrollTarget.eventId : null
                }
                highlightEventId={highlightEventId}
              />
            ) : null}
          </div>
        )}
      </section>

      {room && isJoined ? (
        <>
          <InviteUserDialog
            client={client}
            roomId={room.roomId}
            roomName={roomName}
            isOpen={isInviteOpen}
            onClose={() => setIsInviteOpen(false)}
            onInvited={() => setIsInviteOpen(false)}
          />
          {currentUserId ? (
            <DeleteRoomDialog
              client={client}
              room={room}
              currentUserId={currentUserId}
              isOpen={isDeleteOpen}
              onClose={() => setIsDeleteOpen(false)}
              onDeleted={() => onRoomDeleted?.()}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}
