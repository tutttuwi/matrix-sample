"use client";

type MessageAvatarProps = {
  name: string;
  avatarUrl: string | null;
};

function getInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return "?";
  }
  return trimmed.charAt(0).toUpperCase();
}

export function MessageAvatar({ name, avatarUrl }: MessageAvatarProps) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 rounded-full object-cover"
      />
    );
  }

  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
      style={{
        backgroundColor: "var(--chat-message-other-bg)",
        color: "var(--chat-message-sender)",
      }}
      aria-hidden
    >
      {getInitial(name)}
    </div>
  );
}
