import * as React from "react";
import { cn } from "@/lib/utils";

const NON_CARET_TYPES = new Set([
  "checkbox",
  "radio",
  "range",
  "file",
  "color",
  "date",
  "datetime-local",
  "month",
  "time",
  "week",
  "number",
  "submit",
  "button",
  "reset",
  "hidden",
]);

export interface InputProps extends React.ComponentProps<"input"> {
  /** Enable the zero-dependency gliding caret overlay (default true for text inputs). */
  smoothCaret?: boolean;
  /** Optional className for the outer relative wrapper when smoothCaret is active. */
  wrapperClassName?: string;
  /** Skip default shadcn input border/height styles (useful inside custom CSS containers). */
  unstyled?: boolean;
}

function assignRef<T>(ref: React.Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref && typeof ref === "object") {
    (ref as React.MutableRefObject<T | null>).current = value;
  }
}

/**
 * Input with a zero-dependency smooth gliding caret (CSS transform + mirror span).
 * Falls back automatically to the native caret for non-text types, text selections,
 * and `prefers-reduced-motion: reduce`.
 */
const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      wrapperClassName,
      type = "text",
      smoothCaret = true,
      unstyled = false,
      onFocus,
      onBlur,
      onSelect,
      onKeyUp,
      onMouseUp,
      onScroll,
      onChange,
      value,
      defaultValue,
      ...props
    },
    forwardedRef,
  ) => {
    const inputRef = React.useRef<HTMLInputElement | null>(null);
    const mirrorRef = React.useRef<HTMLSpanElement | null>(null);
    const typingTimerRef = React.useRef<number | null>(null);

    const [focused, setFocused] = React.useState(false);
    const [hasSelection, setHasSelection] = React.useState(false);
    const [caretX, setCaretX] = React.useState(0);
    const [caretHeight, setCaretHeight] = React.useState(18);
    const [isMoving, setIsMoving] = React.useState(false);
    const [reducedMotion, setReducedMotion] = React.useState(() =>
      typeof window !== "undefined"
        ? (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
        : false,
    );

    const canUseSmoothCaret =
      smoothCaret && !reducedMotion && !NON_CARET_TYPES.has(type) && !props.disabled;

    React.useEffect(() => {
      if (typeof window === "undefined" || !window.matchMedia) return;
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => setReducedMotion(mq.matches);
      update();
      mq.addEventListener?.("change", update);
      return () => mq.removeEventListener?.("change", update);
    }, []);

    React.useEffect(() => {
      return () => {
        if (typingTimerRef.current !== null) {
          window.clearTimeout(typingTimerRef.current);
        }
      };
    }, []);

    const syncCaret = React.useCallback(
      (markMoving = false) => {
        const el = inputRef.current;
        const mirror = mirrorRef.current;
        if (!el || !mirror || !canUseSmoothCaret) return;

        const start = el.selectionStart;
        const end = el.selectionEnd;
        if (start === null) return;

        setHasSelection(end !== null && start !== end);

        const style = window.getComputedStyle(el);
        // The font shorthand can be empty when the input uses tabular digits.
        mirror.style.fontFamily = style.fontFamily;
        mirror.style.fontSize = style.fontSize;
        mirror.style.fontWeight = style.fontWeight;
        mirror.style.fontStyle = style.fontStyle;
        mirror.style.fontVariantNumeric = style.fontVariantNumeric;
        mirror.style.letterSpacing = style.letterSpacing;
        mirror.style.textTransform = style.textTransform;

        const text = type === "password" ? "•".repeat(el.value.length) : el.value;

        const paddingLeft = Number.parseFloat(style.paddingLeft) || 0;
        const paddingRight = Number.parseFloat(style.paddingRight) || 0;
        const fontSize = Number.parseFloat(style.fontSize) || 16;
        const innerWidth = el.clientWidth - paddingLeft - paddingRight;
        let offset = 0;
        if (style.textAlign === "center" || style.textAlign === "right") {
          mirror.textContent = text;
          const space = Math.max(0, innerWidth - mirror.getBoundingClientRect().width);
          offset = style.textAlign === "center" ? space / 2 : space;
        }
        mirror.textContent = text.slice(0, start);
        const position = offset + mirror.getBoundingClientRect().width - el.scrollLeft;
        const nextX = el.clientLeft + paddingLeft + Math.max(0, Math.min(innerWidth - 2, position));

        setCaretX(nextX);
        setCaretHeight(Math.round(fontSize * 1.25));

        if (markMoving) {
          setIsMoving(true);
          if (typingTimerRef.current !== null) {
            window.clearTimeout(typingTimerRef.current);
          }
          typingTimerRef.current = window.setTimeout(() => setIsMoving(false), 450);
        }
      },
      [canUseSmoothCaret, type],
    );

    React.useLayoutEffect(() => {
      if (focused && canUseSmoothCaret) {
        syncCaret(false);
      }
    }, [focused, canUseSmoothCaret, value, syncCaret]);

    const showCaret = canUseSmoothCaret && focused && !hasSelection;

    return (
      <span
        className={cn(
          "smooth-caret-wrap relative inline-flex w-full min-w-0 items-center",
          wrapperClassName,
        )}
      >
        <input
          ref={(node) => {
            inputRef.current = node;
            assignRef(forwardedRef, node);
          }}
          type={type}
          value={value}
          defaultValue={defaultValue}
          className={cn(
            !unstyled &&
              "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 py-1 text-base transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30",
            canUseSmoothCaret && "caret-transparent",
            className,
          )}
          onFocus={(e) => {
            setFocused(true);
            requestAnimationFrame(() => syncCaret(false));
            const target = e.currentTarget;
            window.setTimeout(() => {
              if (document.activeElement !== target) return;
              target.scrollIntoView({
                block: "center",
                behavior: reducedMotion ? "auto" : "smooth",
              });
            }, 220);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            setIsMoving(false);
            onBlur?.(e);
          }}
          onSelect={(e) => {
            syncCaret(true);
            onSelect?.(e);
          }}
          onKeyUp={(e) => {
            syncCaret(true);
            onKeyUp?.(e);
          }}
          onMouseUp={(e) => {
            syncCaret(true);
            onMouseUp?.(e);
          }}
          onScroll={(e) => {
            syncCaret(false);
            onScroll?.(e);
          }}
          onChange={(e) => {
            requestAnimationFrame(() => syncCaret(true));
            onChange?.(e);
          }}
          {...props}
        />
        {canUseSmoothCaret && (
          <>
            <span
              ref={mirrorRef}
              aria-hidden="true"
              className="pointer-events-none invisible absolute top-0 left-0 w-max whitespace-pre"
            />
            <span
              aria-hidden="true"
              data-visible={showCaret}
              data-moving={isMoving}
              className="smooth-caret-bar"
              style={{
                height: `${caretHeight}px`,
                transform: `translate3d(${caretX}px, -50%, 0)`,
              }}
            />
          </>
        )}
      </span>
    );
  },
);
Input.displayName = "Input";

export { Input, Input as SmoothCaretInput };
