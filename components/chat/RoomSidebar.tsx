"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ClientEvent,
  KnownMembership,
  type MatrixClient,
  type Room,
  SyncState,
} from "matrix-js-sdk";
import { CreateRoomDialog } from "./CreateRoomDialog";
import { CreateSpaceDialog } from "./CreateSpaceDialog";
import { CreateSpaceRoomDialog } from "./CreateSpaceRoomDialog";
import { JoinRoomDialog } from "./JoinRoomDialog";
import { UserSearchDialog } from "./UserSearchDialog";
import {
  getDirectRoomIds,
  getInvitedRooms,
  getJoinedRooms,
  getRoomLabel,
  getSpaceChildRoomIds,
} from "@/lib/matrix/rooms";

type RoomSidebarProps = {
  client: MatrixClient;
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string) => void;
  onRoomsChanged?: () => void;
};

type RoomGroups = {
  directRooms: Room[];
  spaces: Room[];
  regularRooms: Room[];
  spaceChildIds: Set<string>;
};

function groupRooms(client: MatrixClient, rooms: Room[]): RoomGroups {
  const myUserId = client.getUserId() ?? "";
  const directRoomIds = getDirectRoomIds(client);
  const spaces = rooms
    .filter((room) => room.isSpaceRoom())
    .sort((a, b) =>
      getRoomLabel(a, myUserId).localeCompare(getRoomLabel(b, myUserId), "ja"),
    );

  const spaceChildIds = new Set<string>();
  for (const space of spaces) {
    for (const childId of getSpaceChildRoomIds(space)) {
      spaceChildIds.add(childId);
    }
  }

  const directRooms = rooms
    .filter((room) => directRoomIds.has(room.roomId))
    .sort((a, b) =>
      getRoomLabel(a, myUserId).localeCompare(getRoomLabel(b, myUserId), "ja"),
    );

  const regularRooms = rooms
    .filter(
      (room) =>
        !room.isSpaceRoom() &&
        !directRoomIds.has(room.roomId) &&
        !spaceChildIds.has(room.roomId),
    )
    .sort((a, b) =>
      getRoomLabel(a, myUserId).localeCompare(getRoomLabel(b, myUserId), "ja"),
    );

  return { directRooms, spaces, regularRooms, spaceChildIds };
}

function RoomButton({
  label,
  roomId,
  selectedRoomId,
  onSelectRoom,
  indent = false,
}: {
  label: string;
  roomId: string;
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string) => void;
  indent?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelectRoom(roomId)}
      className={`w-full rounded-md px-3 py-2 text-left text-sm transition ${
        indent ? "pl-6" : ""
      } ${
        selectedRoomId === roomId
          ? "bg-ui-selected font-medium text-ui-text shadow-sm"
          : "text-ui-text hover:bg-ui-hover"
      }`}
    >
      {label}
    </button>
  );
}

export function RoomSidebar({
  client,
  selectedRoomId,
  onSelectRoom,
  onRoomsChanged,
}: RoomSidebarProps) {
  const [rooms, setRooms] = useState<Room[]>(() => getJoinedRooms(client));
  const [invitedRooms, setInvitedRooms] = useState<Room[]>(() =>
    getInvitedRooms(client),
  );
  const [expandedSpaces, setExpandedSpaces] = useState<Set<string>>(
    () => new Set(),
  );
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [isDmSearchOpen, setIsDmSearchOpen] = useState(false);
  const [isCreateSpaceOpen, setIsCreateSpaceOpen] = useState(false);
  const [createSpaceRoomTarget, setCreateSpaceRoomTarget] = useState<{
    spaceId: string;
    spaceName: string;
  } | null>(null);

  const myUserId = client.getUserId() ?? "";

  const refreshRooms = useCallback(() => {
    setRooms(getJoinedRooms(client));
    setInvitedRooms(getInvitedRooms(client));
    onRoomsChanged?.();
  }, [client, onRoomsChanged]);

  useEffect(() => {
    const onSync = (state: SyncState) => {
      if (state === SyncState.Prepared || state === SyncState.Syncing) {
        refreshRooms();
      }
    };

    client.on(ClientEvent.Sync, onSync);
    client.on(ClientEvent.Room, refreshRooms);

    return () => {
      client.removeListener(ClientEvent.Sync, onSync);
      client.removeListener(ClientEvent.Room, refreshRooms);
    };
  }, [client, refreshRooms]);

  const { directRooms, spaces, regularRooms } = useMemo(
    () => groupRooms(client, rooms),
    [client, rooms],
  );

  const toggleSpace = (spaceId: string) => {
    setExpandedSpaces((prev) => {
      const next = new Set(prev);
      if (next.has(spaceId)) {
        next.delete(spaceId);
      } else {
        next.add(spaceId);
      }
      return next;
    });
  };

  const handleRoomCreated = (roomId: string) => {
    refreshRooms();
    onSelectRoom(roomId);
  };

  const hasAnyRooms =
    invitedRooms.length > 0 ||
    directRooms.length > 0 ||
    spaces.length > 0 ||
    regularRooms.length > 0;

  return (
    <>
      <aside
        className="flex w-72 flex-col border-r border-ui-border"
        style={{ backgroundColor: "var(--chat-sidebar)" }}
      >
        <div className="space-y-2 border-b border-ui-border p-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIsDmSearchOpen(true)}
              className="flex-1 rounded-md bg-ui-primary px-3 py-2 text-xs font-medium text-ui-primary-text"
            >
              DM
            </button>
            <button
              type="button"
              onClick={() => setIsCreateSpaceOpen(true)}
              className="flex-1 rounded-md border border-ui-border bg-ui-surface px-3 py-2 text-xs font-medium text-ui-text"
            >
              スペース
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="flex-1 rounded-md border border-ui-border bg-ui-surface px-3 py-2 text-xs font-medium text-ui-text"
            >
              ルーム
            </button>
            <button
              type="button"
              onClick={() => setIsJoinOpen(true)}
              className="flex-1 rounded-md border border-ui-border bg-ui-surface px-3 py-2 text-xs font-medium text-ui-text"
            >
              参加
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {!hasAnyRooms ? (
            <p className="px-2 py-4 text-xs text-ui-text-secondary">
              参加中のルームがありません
            </p>
          ) : (
            <div className="space-y-4">
              {invitedRooms.length > 0 ? (
                <section>
                  <h3 className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-ui-text-secondary">
                    招待
                  </h3>
                  <ul className="space-y-1">
                    {invitedRooms.map((room) => (
                      <li key={room.roomId}>
                        <RoomButton
                          label={getRoomLabel(room, myUserId)}
                          roomId={room.roomId}
                          selectedRoomId={selectedRoomId}
                          onSelectRoom={onSelectRoom}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {directRooms.length > 0 ? (
                <section>
                  <h3 className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-ui-text-secondary">
                    ダイレクト
                  </h3>
                  <ul className="space-y-1">
                    {directRooms.map((room) => (
                      <li key={room.roomId}>
                        <RoomButton
                          label={getRoomLabel(room, myUserId)}
                          roomId={room.roomId}
                          selectedRoomId={selectedRoomId}
                          onSelectRoom={onSelectRoom}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {spaces.length > 0 ? (
                <section>
                  <h3 className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-ui-text-secondary">
                    スペース
                  </h3>
                  <ul className="space-y-1">
                    {spaces.map((space) => {
                      const spaceName = getRoomLabel(space, myUserId);
                      const isExpanded = expandedSpaces.has(space.roomId);
                      const childIds = getSpaceChildRoomIds(space);
                      const childRooms = childIds
                        .map((id) => client.getRoom(id))
                        .filter((room): room is Room => room !== null)
                        .filter(
                          (room) =>
                            room.getMyMembership() === KnownMembership.Join,
                        )
                        .sort((a, b) =>
                          getRoomLabel(a, myUserId).localeCompare(
                            getRoomLabel(b, myUserId),
                            "ja",
                          ),
                        );

                      return (
                        <li key={space.roomId}>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggleSpace(space.roomId)}
                              className="rounded px-1 text-xs text-ui-text-secondary hover:bg-ui-hover"
                              aria-label={isExpanded ? "折りたたむ" : "展開する"}
                            >
                              {isExpanded ? "▼" : "▶"}
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectRoom(space.roomId)}
                              className={`min-w-0 flex-1 rounded-md px-2 py-2 text-left text-sm transition ${
                                selectedRoomId === space.roomId
                                  ? "bg-ui-selected font-medium text-ui-text shadow-sm"
                                  : "text-ui-text hover:bg-ui-hover"
                              }`}
                            >
                              {spaceName}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCreateSpaceRoomTarget({
                                  spaceId: space.roomId,
                                  spaceName,
                                })
                              }
                              className="rounded px-2 py-1 text-xs text-ui-text-secondary hover:bg-ui-hover"
                              title="ルームを追加"
                            >
                              +
                            </button>
                          </div>
                          {isExpanded ? (
                            <ul className="mt-1 space-y-1">
                              {childRooms.length === 0 ? (
                                <li className="px-6 py-1 text-xs text-ui-text-secondary">
                                  ルームなし
                                </li>
                              ) : (
                                childRooms.map((room) => (
                                  <li key={room.roomId}>
                                    <RoomButton
                                      label={getRoomLabel(room, myUserId)}
                                      roomId={room.roomId}
                                      selectedRoomId={selectedRoomId}
                                      onSelectRoom={onSelectRoom}
                                      indent
                                    />
                                  </li>
                                ))
                              )}
                            </ul>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}

              {regularRooms.length > 0 ? (
                <section>
                  <h3 className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-ui-text-secondary">
                    ルーム
                  </h3>
                  <ul className="space-y-1">
                    {regularRooms.map((room) => (
                      <li key={room.roomId}>
                        <RoomButton
                          label={getRoomLabel(room, myUserId)}
                          roomId={room.roomId}
                          selectedRoomId={selectedRoomId}
                          onSelectRoom={onSelectRoom}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          )}
        </div>
      </aside>

      <UserSearchDialog
        client={client}
        isOpen={isDmSearchOpen}
        onClose={() => setIsDmSearchOpen(false)}
        onDmOpened={handleRoomCreated}
      />
      <CreateSpaceDialog
        client={client}
        isOpen={isCreateSpaceOpen}
        onClose={() => setIsCreateSpaceOpen(false)}
        onCreated={(spaceId) => {
          setExpandedSpaces((prev) => new Set(prev).add(spaceId));
          handleRoomCreated(spaceId);
        }}
      />
      <CreateRoomDialog
        client={client}
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={handleRoomCreated}
      />
      <JoinRoomDialog
        client={client}
        isOpen={isJoinOpen}
        onClose={() => setIsJoinOpen(false)}
        onJoined={handleRoomCreated}
      />
      {createSpaceRoomTarget ? (
        <CreateSpaceRoomDialog
          client={client}
          spaceId={createSpaceRoomTarget.spaceId}
          spaceName={createSpaceRoomTarget.spaceName}
          isOpen
          onClose={() => setCreateSpaceRoomTarget(null)}
          onCreated={handleRoomCreated}
        />
      ) : null}
    </>
  );
}
