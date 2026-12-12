import { useEffect, useRef, useState } from 'react';

export interface InlineEditableTextProps {
  value: string;
  maxLength?: number;
  className?: string;
  title?: string;
  inputAriaLabel: string;
  onCommit: (nextValue: string) => void;
}

/**
 * Reusable text label that enters inline edit mode on double-click,
 * commits on Enter or blur, and cancels on Escape.
 */
export function InlineEditableText({
  value,
  maxLength = 32,
  className = '',
  title,
  inputAriaLabel,
  onCommit,
}: InlineEditableTextProps) {
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [draft, setDraft] = useState<string>(value);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  const startEditing = (): void => {
    setDraft(value);
    setIsEditing(true);
  };

  const commit = (): void => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== value) {
      onCommit(trimmed);
    }
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <input
        ref={inputRef}
        type="text"
        className="inline-rename-input"
        value={draft}
        maxLength={maxLength}
        aria-label={inputAriaLabel}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            setIsEditing(false);
          }
        }}
      />
    );
  }

  return (
    <span
      className={className}
      title={title}
      onDoubleClick={(event) => {
        event.stopPropagation();
        startEditing();
      }}
    >
      {value}
    </span>
  );
}
