"use client";

type ComposerPreviewProps = {
  label: string;
  preview: string;
  onCancel: () => void;
};

export function ComposerPreview({
  label,
  preview,
  onCancel,
}: ComposerPreviewProps) {
  return (
    <div className="flex items-start justify-between gap-2 border-b border-ui-border bg-ui-hover px-4 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-ui-text">{label}</p>
        <p className="truncate text-xs text-ui-text-secondary">{preview}</p>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="shrink-0 text-xs text-ui-text-secondary hover:text-ui-text"
        aria-label="キャンセル"
      >
        ✕
      </button>
    </div>
  );
}
