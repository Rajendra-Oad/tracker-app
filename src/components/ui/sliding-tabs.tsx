import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "cn";

export interface SlidingTabOption<T extends string> {
  value: T;
  label: ReactNode;
}

export function SlidingTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  pillClassName,
  tabClassName,
}: {
  options: Array<SlidingTabOption<T>>;
  value: T;
  onChange: (nextValue: T) => void;
  ariaLabel: string;
  className?: string;
  pillClassName?: string;
  tabClassName?: string;
}) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const prevValueRef = useRef<T | null>(null);
  const prevBarWidthRef = useRef<number>(0);

  const moveTo = useCallback((targetValue: T, animate: boolean) => {
    const pill = pillRef.current;
    const button = tabRefs.current[targetValue];
    if (!pill || !button || button.offsetWidth === 0) return;

    if (!animate) {
      const prev = pill.style.transition;
      pill.style.transition = "none";
      pill.style.transform = `translateX(${button.offsetLeft}px)`;
      pill.style.width = `${button.offsetWidth}px`;
      void pill.offsetWidth;
      pill.style.transition = prev;
    } else {
      pill.style.transform = `translateX(${button.offsetLeft}px)`;
      pill.style.width = `${button.offsetWidth}px`;
    }
  }, []);

  useLayoutEffect(() => {
    const prevValue = prevValueRef.current;
    const animate = prevValue !== null && prevValue !== value;
    prevValueRef.current = value;
    moveTo(value, animate);
  }, [value, moveTo]);

  useEffect(() => {
    const handleResize = () => moveTo(value, false);
    window.addEventListener("resize", handleResize);

    const bar = barRef.current;
    if (bar) {
      prevBarWidthRef.current = bar.offsetWidth;
    }
    const observer =
      typeof ResizeObserver !== "undefined" && bar
        ? new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect.width ?? bar.offsetWidth;
            if (Math.abs(width - prevBarWidthRef.current) > 0.5) {
              prevBarWidthRef.current = width;
              moveTo(value, false);
            }
          })
        : null;
    if (observer && bar) observer.observe(bar);

    return () => {
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, [value, moveTo]);

  return (
    <div ref={barRef} className={cn("t-tabs", className)} role="tablist" aria-label={ariaLabel}>
      <span ref={pillRef} className={cn("t-tabs-pill", pillClassName)} aria-hidden="true" />
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              tabRefs.current[option.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            className={cn("t-tab", active && "on", tabClassName)}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
