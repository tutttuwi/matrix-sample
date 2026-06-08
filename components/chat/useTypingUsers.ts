"use client";

import { useEffect, useState } from "react";
import {
  RoomMemberEvent,
  type MatrixEvent,
  type Room,
  type RoomMember,
} from "matrix-js-sdk";
import { useMatrix } from "@/contexts/MatrixProvider";
import { getSenderDisplayInfo } from "@/lib/matrix/member";

export function useTypingUsers(
  room: Room | null,
  currentUserId: string | null,
): string[] {
  const { displayName } = useMatrix();
  const [typingUsers, setTypingUsers] = useState<string[]>([]);

  useEffect(() => {
    if (!room) {
      setTypingUsers([]);
      return;
    }

    const refresh = () => {
      const names = room
        .getJoinedMembers()
        .filter(
          (member) => member.typing && member.userId !== currentUserId,
        )
        .map(
          (member) =>
            getSenderDisplayInfo(room, member.userId, {
              fallbackDisplayName: displayName,
            }).name,
        );
      setTypingUsers(names);
    };

    refresh();

    const onTyping = (_event: MatrixEvent, member: RoomMember) => {
      if (member.roomId !== room.roomId) {
        return;
      }
      refresh();
    };

    const client = room.client;
    client.on(RoomMemberEvent.Typing, onTyping);
    return () => {
      client.removeListener(RoomMemberEvent.Typing, onTyping);
    };
  }, [room, currentUserId, displayName]);

  return typingUsers;
}
