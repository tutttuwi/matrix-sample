import type { Room } from "matrix-js-sdk";

export type SenderDisplayInfo = {
  userId: string;
  name: string;
  avatarUrl: string | null;
};

export function getSenderDisplayInfo(
  room: Room,
  userId: string,
  options?: { fallbackDisplayName?: string | null },
): SenderDisplayInfo {
  const client = room.client;
  const baseUrl = client.getHomeserverUrl();
  const member = room.getMember(userId);
  const user = client.getUser(userId);

  let name =
    member?.name ??
    user?.displayName ??
    (userId === client.getUserId() ? options?.fallbackDisplayName : null) ??
    userId.split(":")[0].replace("@", "");

  let avatarUrl: string | null = null;
  if (member) {
    avatarUrl = member.getAvatarUrl(baseUrl, 36, 36, "crop", false, false);
  }
  if (!avatarUrl && user?.avatarUrl) {
    avatarUrl = client.mxcUrlToHttp(user.avatarUrl, 36, 36, "crop");
  }

  return { userId, name, avatarUrl };
}
