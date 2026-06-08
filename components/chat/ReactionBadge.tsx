"use client";

import { useMemo, useState } from "react";
import type { Room } from "matrix-js-sdk";
import type { ReactionSummary } from "@/lib/matrix/reactions";
import { getReactionSenderNames } from "@/lib/matrix/reactions";

type ReactionBadgeProps = {
  room: Room;
  reaction: ReactionSummary;
  fallbackDisplayName?: string | null;
  onToggle: (key: string) => void;
};

function formatReactorLabel(names: string[]): string {
  if (names.length === 0) {
    return "";
  }
  if (names.length <= 3) {
    return names.join("、");
  }
  return `${names.slice(0, 3).join("、")} ほか ${names.length - 3} 人`;
}

export function ReactionBadge({
  room,
  reaction,
  fallbackDisplayName,
  onToggle,
}: ReactionBadgeProps) {
  const [isHovered, setIsHovered] = useState(false);
  const reactorNames = useMemo(
    () =>
      getReactionSenderNames(room, reaction.reactionEvents, {
        fallbackDisplayName,
      }),
    [room, reaction.reactionEvents, fallbackDisplayName],
  );
  const tooltip = formatReactorLabel(reactorNames);

  if (reaction.count <= 0) {
    return null;
  }

  return (
    <div
      className="relative"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {isHovered && tooltip ? (
        <div
          className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 max-w-48 -translate-x-1/2 rounded-md px-2 py-1 text-center text-[10px] leading-snug shadow-md"
          style={{
            backgroundColor: "var(--ui-primary)",
            color: "var(--ui-primary-text)",
          }}
          role="tooltip"
        >
          {tooltip}
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => onToggle(reaction.key)}
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition hover:bg-ui-hover ${
          reaction.reactedByMe
            ? "border-ui-primary bg-ui-hover"
            : "border-ui-border bg-ui-surface"
        }`}
        aria-label={`${reaction.key} ${reaction.count}件${tooltip ? `（${tooltip}）` : ""}`}
      >
        <span>{reaction.key}</span>
        <span style={{ color: "var(--chat-message-meta)" }}>
          {reaction.count}
        </span>
      </button>
    </div>
  );
}
