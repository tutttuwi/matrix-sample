"use client";

import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { RoomSidebar } from "@/components/chat/RoomSidebar";
import { useMatrix } from "@/contexts/MatrixProvider";

function ChatPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { client } = useMatrix();
  const selectedRoomId = searchParams.get("room");

  const selectedRoom = useMemo(() => {
    if (!client || !selectedRoomId) {
      return null;
    }
    return client.getRoom(selectedRoomId) ?? null;
  }, [client, selectedRoomId]);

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
      />
      <ChatPanel room={selectedRoom} />
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
          読み込み中...
        </div>
      }
    >
      <ChatPageContent />
    </Suspense>
  );
}
