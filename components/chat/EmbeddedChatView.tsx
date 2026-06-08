"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { MatrixUserBadge } from "@/components/auth/MatrixUserBadge";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { MatrixAuthGate } from "@/components/chat/MatrixAuthGate";
import { RoomSidebar } from "@/components/chat/RoomSidebar";
import { useMatrix } from "@/contexts/MatrixProvider";

function EmbeddedChatContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { client, userId } = useMatrix();
  const selectedRoomId = searchParams.get("room");
  const initialEventId = searchParams.get("event");
  const [roomListVersion, setRoomListVersion] = useState(0);

  const selectedRoom = useMemo(() => {
    if (!client || !selectedRoomId) {
      return null;
    }
    return client.getRoom(selectedRoomId) ?? null;
  }, [client, selectedRoomId, roomListVersion]);

  const handleRoomListChange = useCallback(() => {
    setRoomListVersion((version) => version + 1);
  }, []);

  const handleSelectRoom = (roomId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("room", roomId);
    params.delete("event");
    router.replace(`/chat?${params.toString()}`);
  };

  if (!client) {
    return null;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <MatrixUserBadge />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <RoomSidebar
          client={client}
          selectedRoomId={selectedRoomId}
          onSelectRoom={handleSelectRoom}
          onRoomsChanged={handleRoomListChange}
        />
        <ChatPanel
          client={client}
          room={selectedRoom}
          currentUserId={userId}
          initialEventId={initialEventId}
          onRoomJoined={handleRoomListChange}
          onSelectRoom={handleSelectRoom}
          onRoomDeleted={() => {
            router.replace("/chat");
            handleRoomListChange();
          }}
        />
      </div>
    </div>
  );
}

export function EmbeddedChatView() {
  return (
    <MatrixAuthGate returnTo="/chat">
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            読み込み中...
          </div>
        }
      >
        <EmbeddedChatContent />
      </Suspense>
    </MatrixAuthGate>
  );
}
