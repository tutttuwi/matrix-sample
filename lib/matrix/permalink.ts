import { matrixConfig } from "@/lib/matrix/config";

export function buildMessagePermalink(
  roomId: string,
  eventId: string,
): string {
  const params = new URLSearchParams({
    room: roomId,
    event: eventId,
  });
  return `${matrixConfig.appUrl}/chat?${params.toString()}`;
}

export function buildMatrixToPermalink(
  roomId: string,
  eventId: string,
): string {
  return `https://matrix.to/#/${encodeURIComponent(roomId)}/${encodeURIComponent(eventId)}`;
}
