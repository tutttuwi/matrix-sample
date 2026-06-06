"use client";

import type { Room } from "matrix-js-sdk";
import { MessageInput } from "./MessageInput";
import { MessageList } from "./MessageList";

type ChatPanelProps = {
  room: Room | null;
};

export function ChatPanel({ room }: ChatPanelProps) {
  return (
    <section className="flex flex-1 flex-col bg-white">
      <div className="border-b border-zinc-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-zinc-900">
          {room?.name ?? room?.roomId ?? "ルーム未選択"}
        </h2>
        {room ? (
          <p className="text-xs text-zinc-500">{room.roomId}</p>
        ) : (
          <p className="text-xs text-zinc-500">
            左の一覧からルームを選択するか、新しく作成してください
          </p>
        )}
      </div>
      <MessageList key={room?.roomId ?? "no-room"} room={room} />
      <MessageInput room={room} />
    </section>
  );
}
