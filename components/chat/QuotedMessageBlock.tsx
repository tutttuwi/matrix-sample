"use client";

import type { QuotedMessage } from "@/lib/matrix/messages";

type QuotedMessageBlockProps = {
  quote: QuotedMessage;
  isSelf: boolean;
  onNavigate?: (eventId: string) => void;
};

export function QuotedMessageBlock({
  quote,
  isSelf,
  onNavigate,
}: QuotedMessageBlockProps) {
  const content = (
    <>
      <span className="font-semibold">{quote.senderName}</span>
      <p className="truncate">{quote.body}</p>
    </>
  );

  const style = {
    borderColor: isSelf
      ? "var(--chat-message-self-text)"
      : "var(--chat-message-meta)",
    color: isSelf
      ? "var(--chat-message-self-text)"
      : "var(--chat-message-other-text)",
  };

  if (onNavigate) {
    return (
      <button
        type="button"
        onClick={() => onNavigate(quote.eventId)}
        className="mb-2 w-full border-l-2 pl-2 text-left text-xs opacity-80 transition hover:opacity-100"
        style={style}
        title="元のメッセージへ移動"
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className="mb-2 border-l-2 pl-2 text-xs opacity-80"
      style={style}
    >
      {content}
    </div>
  );
}
