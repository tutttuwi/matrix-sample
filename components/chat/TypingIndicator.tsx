"use client";

type TypingIndicatorProps = {
  typingUsers: string[];
};

function formatTypingLabel(names: string[]): string {
  if (names.length === 0) {
    return "";
  }
  if (names.length === 1) {
    return `${names[0]} が入力中…`;
  }
  if (names.length === 2) {
    return `${names[0]} と ${names[1]} が入力中…`;
  }
  return `${names[0]}、${names[1]} ほか ${names.length - 2} 人が入力中…`;
}

export function TypingIndicator({ typingUsers }: TypingIndicatorProps) {
  if (typingUsers.length === 0) {
    return null;
  }

  return (
    <div
      className="border-t border-ui-border px-4 py-2 text-xs"
      style={{ color: "var(--chat-message-meta)" }}
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-2">
        <span className="inline-flex gap-0.5" aria-hidden="true">
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:0ms]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:150ms]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:300ms]" />
        </span>
        {formatTypingLabel(typingUsers)}
      </span>
    </div>
  );
}
