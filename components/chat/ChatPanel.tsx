"use client";

import { useCallback, useEffect, useState } from "react";
import {
  KnownMembership,
  RoomEvent,
  type MatrixClient,
  type Room,
} from "matrix-js-sdk";
import { InviteUserDialog } from "./InviteUserDialog";
import { MessageInput } from "./MessageInput";
import { MessageList } from "./MessageList";
import { acceptRoomInvite, getRoomLabel } from "@/lib/matrix/rooms";

type ChatPanelProps = {
  client: MatrixClient;
  room: Room | null;
  currentUserId: string | null;
  onRoomJoined?: () => void;
};

export function ChatPanel({
  client,
  room,
  currentUserId,
  onRoomJoined,
}: ChatPanelProps) {
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [membership, setMembership] = useState<string | null>(
    room?.getMyMembership() ?? null,
  );
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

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

  const roomName = room
    ? getRoomLabel(room, currentUserId ?? "")
    : "ルーム未選択";

  const isInvited = membership === KnownMembership.Invite;
  const isJoined = membership === KnownMembership.Join;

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

  return (
    <>
      <section
        className="flex flex-1 flex-col"
        style={{ backgroundColor: "var(--chat-surface)" }}
      >
        <div className="flex items-center justify-between border-b border-ui-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ui-text">{roomName}</h2>
            {room ? (
              <p className="text-xs text-ui-text-secondary">{room.roomId}</p>
            ) : (
              <p className="text-xs text-ui-text-secondary">
                左の一覧からルームを選択するか、新しく作成してください
              </p>
            )}
          </div>
          {room && isJoined && !room.isSpaceRoom() ? (
            <button
              type="button"
              onClick={() => setIsInviteOpen(true)}
              className="rounded-md border border-ui-border px-3 py-1.5 text-xs font-medium text-ui-text hover:bg-ui-hover"
            >
              招待
            </button>
          ) : null}
        </div>

        {room && isInvited ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
            <p className="text-center text-sm text-ui-text-secondary">
              「{roomName}」に招待されています。参加するとメッセージの閲覧と送信ができます。
            </p>
            <button
              type="button"
              onClick={handleAcceptInvite}
              disabled={isJoining}
              className="rounded-lg bg-ui-primary px-6 py-2.5 text-sm font-medium text-ui-primary-text transition hover:opacity-90 disabled:opacity-60"
            >
              {isJoining ? "参加中..." : "ルームに参加"}
            </button>
            {joinError ? (
              <p className="text-xs text-red-600">{joinError}</p>
            ) : null}
          </div>
        ) : (
          <>
            <MessageList
              key={room?.roomId ?? "no-room"}
              room={isJoined ? room : null}
              currentUserId={currentUserId}
            />
            <MessageInput room={isJoined ? room : null} />
          </>
        )}
      </section>

      {room && isJoined ? (
        <InviteUserDialog
          client={client}
          roomId={room.roomId}
          roomName={roomName}
          isOpen={isInviteOpen}
          onClose={() => setIsInviteOpen(false)}
          onInvited={() => setIsInviteOpen(false)}
        />
      ) : null}
    </>
  );
}
