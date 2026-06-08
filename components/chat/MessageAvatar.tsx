"use client";

type MessageAvatarProps = {
  name: string;
  avatarUrl: string | null;
  onClick?: () => void;
  disabled?: boolean;
};

function getInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return "?";
  }
  return trimmed.charAt(0).toUpperCase();
}

export function MessageAvatar({
  name,
  avatarUrl,
  onClick,
  disabled = false,
}: MessageAvatarProps) {
  const className = `h-9 w-9 shrink-0 rounded-full object-cover ${
    onClick && !disabled
      ? "cursor-pointer transition hover:ring-2 hover:ring-ui-border"
      : ""
  }`;

  if (avatarUrl) {
    if (onClick && !disabled) {
      return (
        <button
          type="button"
          onClick={onClick}
          className="shrink-0 rounded-full"
          title={`${name} にDM`}
          aria-label={`${name} にDM`}
        >
          <img
            src={avatarUrl}
            alt={name}
            width={36}
            height={36}
            className={className}
          />
        </button>
      );
    }

    return (
      <img
        src={avatarUrl}
        alt={name}
        width={36}
        height={36}
        className={className}
      />
    );
  }

  const fallback = (
    <div
      className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold ${className}`}
      style={{
        backgroundColor: "var(--chat-message-other-bg)",
        color: "var(--chat-message-sender)",
      }}
      aria-hidden={!onClick || disabled}
    >
      {getInitial(name)}
    </div>
  );

  if (onClick && !disabled) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="shrink-0"
        title={`${name} にDM`}
        aria-label={`${name} にDM`}
      >
        {fallback}
      </button>
    );
  }

  return fallback;
}
