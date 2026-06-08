"use client";

import {
  useCallback,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";

export type PopoverPlacement = "top" | "bottom";

export type AnchoredPopoverPosition = {
  top: number;
  left: number;
  placement: PopoverPlacement;
};

type UseAnchoredPopoverOptions = {
  anchorRef: RefObject<HTMLElement | null>;
  isOpen: boolean;
  align: "start" | "end";
  estimatedHeight: number;
};

export function useAnchoredPopover({
  anchorRef,
  isOpen,
  align,
  estimatedHeight,
}: UseAnchoredPopoverOptions): AnchoredPopoverPosition | null {
  const [position, setPosition] = useState<AnchoredPopoverPosition | null>(null);

  const update = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) {
      setPosition(null);
      return;
    }

    const rect = anchor.getBoundingClientRect();
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: PopoverPlacement =
      spaceAbove >= estimatedHeight + 12 || spaceAbove >= spaceBelow
        ? "top"
        : "bottom";

    setPosition({
      top: placement === "top" ? rect.top - 8 : rect.bottom + 8,
      left: align === "end" ? rect.right : rect.left,
      placement,
    });
  }, [anchorRef, align, estimatedHeight]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }

    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);

    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [isOpen, update]);

  return position;
}

export function getPopoverStyle(
  position: AnchoredPopoverPosition,
  align: "start" | "end",
): CSSProperties {
  const transforms: string[] = [];

  if (position.placement === "top") {
    transforms.push("translateY(-100%)");
  }
  if (align === "end") {
    transforms.push("translateX(-100%)");
  }

  return {
    position: "fixed",
    top: position.top,
    left: position.left,
    transform: transforms.length > 0 ? transforms.join(" ") : undefined,
    zIndex: 101,
  };
}
