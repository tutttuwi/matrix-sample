"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { RoomSidebar } from "@/components/chat/RoomSidebar";
import { useMatrix } from "@/contexts/MatrixProvider";

function ChatPageContent() {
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
    // roomListVersion: membership 変更後にルーム参照を再評価する
  }, [client, selectedRoomId, roomListVersion]);

  const handleRoomListChange = useCallback(() => {
    setRoomListVersion((version) => version + 1);
  }, []);

  const handleSelectRoom = (roomId: string) => {
    router.replace(`/chat?room=${encodeURIComponent(roomId)}`);
  };

  if (!client) {
    return null;
  }

  return (
    <div className="flex flex-1 overflow-hidden">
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
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-ui-text-secondary">
          読み込み中...
        </div>
      }
    >
      <ChatPageContent />
    </Suspense>
  );
}
