"use client";

import { useEffect } from "react";

export function messageElementId(eventId: string): string {
  return `message-${eventId}`;
}

export function scrollToMessage(eventId: string): void {
  const element = document.getElementById(messageElementId(eventId));
  element?.scrollIntoView({ behavior: "smooth", block: "center" });
}

export function useMessageScroll(
  eventId: string | null | undefined,
  enabled: boolean,
): void {
  useEffect(() => {
    if (!enabled || !eventId) {
      return;
    }

    let attempts = 0;
    let timer = 0;

    const tryScroll = () => {
      const element = document.getElementById(messageElementId(eventId));
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      if (attempts < 12) {
        attempts += 1;
        timer = window.setTimeout(tryScroll, 100);
      }
    };

    timer = window.setTimeout(tryScroll, 50);
    return () => window.clearTimeout(timer);
  }, [enabled, eventId]);
}
