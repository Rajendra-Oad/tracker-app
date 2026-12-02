import * as React from "react";
import { cn } from "cn";

export interface AutoScaleInputProps extends Omit<React.ComponentProps<"input">, "size"> {
  /** Starting font size in px when text fits comfortably (default 32). */
  maxFontSize?: number;
  /** Minimum font size in px when text is long (default 14). */
  minFontSize?: number;
  /** Optional className for the outer container. */
  wrapperClassName?: string;
}

function assignRef<T>(ref: React.Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref && typeof ref === "object") {
    (ref as React.MutableRefObject<T | null>).current = value;
  }
}

/**
 * Input that smoothly scales its font size down as text grows to fit its
 * container, and scales back up as characters are removed.
 */
const AutoScaleInput = React.forwardRef<HTMLInputElement, AutoScaleInputProps>(
  (
    {
      className,
      wrapperClassName,
      maxFontSize = 32,
      minFontSize = 14,
      value,
      defaultValue,
      placeholder,
      style,
      onChange,
      ...props
    },
    forwardedRef,
  ) => {
    const inputRef = React.useRef<HTMLInputElement | null>(null);
    const measureRef = React.useRef<HTMLSpanElement | null>(null);
    const [internalValue, setInternalValue] = React.useState(
      defaultValue !== undefined ? String(defaultValue) : "",
    );
    const [fontSize, setFontSize] = React.useState(maxFontSize);

    const isControlled = value !== undefined;
    const currentText = isControlled ? String(value ?? "") : internalValue;
    const textToMeasure = currentText || placeholder || "";

    const recalculate = React.useCallback(() => {
      const el = inputRef.current;
      const mirror = measureRef.current;
      if (!el || !mirror) return;

      const computed = window.getComputedStyle(el);
      const paddingLeft = Number.parseFloat(computed.paddingLeft) || 0;
      const paddingRight = Number.parseFloat(computed.paddingRight) || 0;
      const availableWidth = el.clientWidth - paddingLeft - paddingRight;

      if (availableWidth <= 0) return;

      mirror.style.fontFamily = computed.fontFamily;
      mirror.style.fontWeight = computed.fontWeight;
      mirror.style.letterSpacing = computed.letterSpacing;
      mirror.style.fontSize = `${maxFontSize}px`;
      mirror.textContent = textToMeasure;

      const naturalWidth = mirror.getBoundingClientRect().width;
      if (naturalWidth <= availableWidth || naturalWidth === 0) {
        setFontSize(maxFontSize);
        return;
      }

      const ratio = availableWidth / naturalWidth;
      const nextSize = Math.max(minFontSize, Math.min(maxFontSize, maxFontSize * ratio));
      setFontSize(Number(nextSize.toFixed(2)));
    }, [maxFontSize, minFontSize, textToMeasure]);

    React.useLayoutEffect(() => {
      recalculate();
    }, [recalculate]);

    React.useEffect(() => {
      const el = inputRef.current;
      if (!el || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => recalculate());
      observer.observe(el);
      return () => observer.disconnect();
    }, [recalculate]);

    return (
      <div className={cn("relative flex w-full items-center", wrapperClassName)}>
        <input
          ref={(node) => {
            inputRef.current = node;
            assignRef(forwardedRef, node);
          }}
          value={isControlled ? value : internalValue}
          placeholder={placeholder}
          onChange={(e) => {
            if (!isControlled) {
              setInternalValue(e.target.value);
            }
            onChange?.(e);
          }}
          style={{
            fontSize: `${fontSize}px`,
            ...style,
          }}
          className={cn(
            "w-full min-w-0 rounded-xl border border-input bg-transparent px-3 py-2 font-semibold outline-none transition-[font-size] duration-150 ease-out placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            className,
          )}
          {...props}
        />
        <span
          ref={measureRef}
          aria-hidden="true"
          className="pointer-events-none invisible absolute top-0 left-0 whitespace-pre"
        />
      </div>
    );
  },
);
AutoScaleInput.displayName = "AutoScaleInput";

export { AutoScaleInput };
