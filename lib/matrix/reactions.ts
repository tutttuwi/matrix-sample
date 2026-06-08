import {
  EventType,
  RelationType,
  type MatrixEvent,
  type Room,
} from "matrix-js-sdk";
import { getSenderDisplayInfo } from "@/lib/matrix/member";

export type ReactionSummary = {
  key: string;
  count: number;
  reactedByMe: boolean;
  reactionEvents: MatrixEvent[];
};

function getActiveReactionEvents(events: Iterable<MatrixEvent>): MatrixEvent[] {
  return Array.from(events).filter((event) => !event.isRedacted());
}

export function getReactionSenderNames(
  room: Room,
  reactionEvents: MatrixEvent[],
  options?: { fallbackDisplayName?: string | null },
): string[] {
  const seen = new Set<string>();
  const names: string[] = [];

  for (const event of getActiveReactionEvents(reactionEvents)) {
    const sender = event.getSender();
    if (!sender || seen.has(sender)) {
      continue;
    }
    seen.add(sender);
    names.push(
      getSenderDisplayInfo(room, sender, {
        fallbackDisplayName: options?.fallbackDisplayName,
      }).name,
    );
  }

  return names;
}

export function getReactionsForMessage(
  room: Room,
  eventId: string,
  currentUserId: string | null,
): ReactionSummary[] {
  const relations = room.relations.getChildEventsForEvent(
    eventId,
    RelationType.Annotation,
    EventType.Reaction,
  );
  if (!relations) {
    return [];
  }

  const grouped = relations.getSortedAnnotationsByKey();
  if (!grouped) {
    return [];
  }

  return grouped
    .map(([key, events]) => {
      const reactionEvents = getActiveReactionEvents(events);
      return {
        key,
        count: reactionEvents.length,
        reactedByMe:
          currentUserId !== null &&
          reactionEvents.some((event) => event.getSender() === currentUserId),
        reactionEvents,
      };
    })
    .filter((reaction) => reaction.count > 0);
}

export async function toggleReaction(
  room: Room,
  targetEventId: string,
  key: string,
  currentUserId: string | null,
): Promise<void> {
  if (!currentUserId) {
    throw new Error("リアクションにはログインが必要です。");
  }

  const existing = getReactionsForMessage(room, targetEventId, currentUserId).find(
    (reaction) => reaction.key === key && reaction.reactedByMe,
  );

  if (existing) {
    const myReaction = existing.reactionEvents.find(
      (event) => event.getSender() === currentUserId,
    );
    const reactionEventId = myReaction?.getId();
    if (reactionEventId) {
      await room.client.redactEvent(room.roomId, reactionEventId);
    }
    return;
  }

  await room.client.sendEvent(room.roomId, EventType.Reaction, {
    "m.relates_to": {
      rel_type: RelationType.Annotation,
      event_id: targetEventId,
      key,
    },
  });
}
