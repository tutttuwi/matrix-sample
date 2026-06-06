"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ClientEvent, type MatrixClient, type Room, SyncState } from "matrix-js-sdk";
import { CreateRoomDialog } from "./CreateRoomDialog";
import { JoinRoomDialog } from "./JoinRoomDialog";

type RoomSidebarProps = {
  client: MatrixClient;
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string) => void;
};

function getRoomLabel(room: Room): string {
  const userId = room.client.getUserId() ?? "";
  return room.name || room.getDefaultRoomName(userId) || room.roomId;
}

function getJoinedRooms(client: MatrixClient): Room[] {
  return client
    .getRooms()
    .filter((room) => room.getMyMembership() === "join")
    .sort((a, b) => getRoomLabel(a).localeCompare(getRoomLabel(b), "ja"));
}

export function RoomSidebar({
  client,
  selectedRoomId,
  onSelectRoom,
}: RoomSidebarProps) {
  const [rooms, setRooms] = useState<Room[]>(() => getJoinedRooms(client));
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);

  const refreshRooms = useCallback(() => {
    setRooms(getJoinedRooms(client));
  }, [client]);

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

  const roomItems = useMemo(
    () =>
      rooms.map((room) => ({
        id: room.roomId,
        label: getRoomLabel(room),
      })),
    [rooms],
  );

  return (
    <>
      <aside className="flex w-72 flex-col border-r border-zinc-200 bg-zinc-50">
        <div className="flex gap-2 border-b border-zinc-200 p-3">
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="flex-1 rounded-md bg-zinc-900 px-3 py-2 text-xs font-medium text-white"
          >
            作成
          </button>
          <button
            type="button"
            onClick={() => setIsJoinOpen(true)}
            className="flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700"
          >
            参加
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {roomItems.length === 0 ? (
            <p className="px-2 py-4 text-xs text-zinc-500">
              参加中のルームがありません
            </p>
          ) : (
            <ul className="space-y-1">
              {roomItems.map((room) => (
                <li key={room.id}>
                  <button
                    type="button"
                    onClick={() => onSelectRoom(room.id)}
                    className={`w-full rounded-md px-3 py-2 text-left text-sm transition ${
                      selectedRoomId === room.id
                        ? "bg-white font-medium text-zinc-900 shadow-sm"
                        : "text-zinc-600 hover:bg-white/70"
                    }`}
                  >
                    {room.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      <CreateRoomDialog
        client={client}
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={(roomId) => {
          refreshRooms();
          onSelectRoom(roomId);
        }}
      />
      <JoinRoomDialog
        client={client}
        isOpen={isJoinOpen}
        onClose={() => setIsJoinOpen(false)}
        onJoined={(roomId) => {
          refreshRooms();
          onSelectRoom(roomId);
        }}
      />
    </>
  );
}
