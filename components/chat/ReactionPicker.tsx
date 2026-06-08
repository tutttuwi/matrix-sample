"use client";

import { FormEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  addReactionStamp,
  getReactionStamps,
  removeReactionStamp,
  resetReactionStamps,
} from "@/lib/chat/reaction-stamps";
import {
  getPopoverStyle,
  useAnchoredPopover,
} from "./useAnchoredPopover";

const PREVIEW_STAMP_COUNT = 4;

type ReactionPickerProps = {
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  align?: "start" | "end";
  onClose: () => void;
  onSelect: (stamp: string) => void;
};

function StampButton({
  stamp,
  onClick,
}: {
  stamp: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-full text-xl transition hover:bg-ui-hover"
      title={stamp}
    >
      {stamp}
    </button>
  );
}

export function ReactionPicker({
  isOpen,
  anchorRef,
  align = "start",
  onClose,
  onSelect,
}: ReactionPickerProps) {
  const [stamps, setStamps] = useState<string[]>([]);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isManaging, setIsManaging] = useState(false);
  const [newStamp, setNewStamp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  const estimatedHeight = isManaging ? 320 : isExpanded ? 280 : 56;
  const position = useAnchoredPopover({
    anchorRef,
    isOpen,
    align,
    estimatedHeight,
  });

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setStamps(getReactionStamps());
      setIsExpanded(false);
      setIsManaging(false);
      setNewStamp("");
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !isMounted || !position) {
    return null;
  }

  const previewStamps = stamps.slice(0, PREVIEW_STAMP_COUNT);
  const hasMoreStamps = stamps.length > PREVIEW_STAMP_COUNT;
  const popoverStyle = getPopoverStyle(position, align);

  const handleSelect = (stamp: string) => {
    onSelect(stamp);
    onClose();
  };

  const handleAddStamp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newStamp.trim();
    if (!trimmed) {
      setError("スタンプを入力してください。");
      return;
    }
    if (stamps.includes(trimmed)) {
      setError("同じスタンプが既に登録されています。");
      return;
    }
    setStamps(addReactionStamp(trimmed));
    setNewStamp("");
    setError(null);
  };

  let panel: React.ReactNode;

  if (isManaging) {
    panel = (
      <div className="w-56 rounded-xl border border-ui-border bg-ui-surface p-3 shadow-xl">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-ui-text">スタンプ管理</span>
          <button
            type="button"
            onClick={() => setIsManaging(false)}
            className="text-xs text-ui-text-secondary hover:text-ui-text"
          >
            戻る
          </button>
        </div>

        <div className="grid max-h-40 grid-cols-4 gap-1 overflow-y-auto">
          {stamps.map((stamp) => (
            <div key={stamp} className="relative">
              <div className="flex h-9 w-full items-center justify-center rounded-md text-xl">
                {stamp}
              </div>
              <button
                type="button"
                onClick={() => setStamps(removeReactionStamp(stamp))}
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] text-white"
                title="削除"
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddStamp} className="mt-3 flex gap-1">
          <input
            type="text"
            value={newStamp}
            onChange={(event) => setNewStamp(event.target.value)}
            placeholder="絵文字や短い文字"
            maxLength={8}
            className="min-w-0 flex-1 rounded border border-ui-input-border bg-ui-input-bg px-2 py-1 text-sm text-ui-text outline-none focus:border-ui-text-secondary"
          />
          <button
            type="submit"
            className="rounded bg-ui-primary px-2 py-1 text-xs font-medium text-ui-primary-text"
          >
            追加
          </button>
        </form>

        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => setStamps(resetReactionStamps())}
            className="text-[10px] text-ui-text-secondary hover:text-ui-text"
          >
            初期化
          </button>
        </div>
        {error ? <p className="mt-2 text-[10px] text-red-600">{error}</p> : null}
      </div>
    );
  } else if (isExpanded) {
    panel = (
      <div className="w-56 rounded-xl border border-ui-border bg-ui-surface p-2 shadow-xl">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-ui-text">スタンプ</span>
          <button
            type="button"
            onClick={() => setIsExpanded(false)}
            className="text-xs text-ui-text-secondary hover:text-ui-text"
          >
            戻る
          </button>
        </div>

        <div className="grid max-h-48 grid-cols-4 gap-0.5 overflow-y-auto">
          {stamps.map((stamp) => (
            <StampButton
              key={stamp}
              stamp={stamp}
              onClick={() => handleSelect(stamp)}
            />
          ))}
        </div>

        <div className="mt-2 border-t border-ui-border pt-2">
          <button
            type="button"
            onClick={() => setIsManaging(true)}
            className="w-full rounded-md px-2 py-1.5 text-left text-[10px] text-ui-text-secondary hover:bg-ui-hover hover:text-ui-text"
          >
            スタンプを管理
          </button>
        </div>
      </div>
    );
  } else {
    panel = (
      <div className="flex items-center gap-0.5 rounded-full border border-ui-border bg-ui-surface px-1.5 py-1 shadow-lg">
        {previewStamps.map((stamp) => (
          <StampButton
            key={stamp}
            stamp={stamp}
            onClick={() => handleSelect(stamp)}
          />
        ))}
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-ui-text-secondary transition hover:bg-ui-hover hover:text-ui-text"
          title={hasMoreStamps ? "もっと見る" : "スタンプ一覧"}
          aria-label={hasMoreStamps ? "スタンプをもっと見る" : "スタンプ一覧"}
        >
          ⋯
        </button>
      </div>
    );
  }

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[100]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div style={popoverStyle}>{panel}</div>
    </>,
    document.body,
  );
}
