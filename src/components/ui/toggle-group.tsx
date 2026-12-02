import * as React from "react";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import type { VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

import { toggleVariants } from "@/components/ui/toggle";

const ToggleGroupContext = React.createContext<VariantProps<typeof toggleVariants>>({
  size: "default",
  variant: "default",
});

type BaseToggleGroupProps = Omit<
  ToggleGroupPrimitive.Props<string>,
  "value" | "defaultValue" | "onValueChange" | "multiple"
> &
  VariantProps<typeof toggleVariants>;

type SingleToggleGroupProps = BaseToggleGroupProps & {
  type?: "single";
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
};

type MultipleToggleGroupProps = BaseToggleGroupProps & {
  type: "multiple";
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
};

type ToggleGroupProps = SingleToggleGroupProps | MultipleToggleGroupProps;

function ToggleGroup({
  className,
  variant = "default",
  size = "default",
  children,
  type = "single",
  value,
  defaultValue,
  onValueChange,
  ...props
}: ToggleGroupProps) {
  const isMultiple = type === "multiple";

  const mappedValue =
    value === undefined
      ? undefined
      : isMultiple
        ? (value as string[])
        : value
          ? [value as string]
          : [];

  const mappedDefaultValue =
    defaultValue === undefined
      ? undefined
      : isMultiple
        ? (defaultValue as string[])
        : defaultValue
          ? [defaultValue as string]
          : [];

  const handleValueChange = React.useCallback(
    (nextValues: string[]) => {
      if (isMultiple) {
        (onValueChange as ((value: string[]) => void) | undefined)?.(nextValues);
      } else {
        const next = nextValues[0] ?? "";
        if (next) {
          (onValueChange as ((value: string) => void) | undefined)?.(next);
        }
      }
    },
    [isMultiple, onValueChange],
  );

  return (
    <ToggleGroupContext.Provider value={{ variant, size }}>
      <ToggleGroupPrimitive
        data-slot="toggle-group"
        data-variant={variant}
        data-size={size}
        multiple={isMultiple}
        value={mappedValue}
        defaultValue={mappedDefaultValue}
        onValueChange={handleValueChange}
        className={cn(
          "group/toggle-group inline-flex items-center gap-1 rounded-xl bg-muted/60 p-1 text-muted-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </ToggleGroupPrimitive>
    </ToggleGroupContext.Provider>
  );
}

function ToggleGroupItem({
  className,
  children,
  variant,
  size,
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  const context = React.useContext(ToggleGroupContext);

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      data-variant={variant ?? context.variant}
      data-size={size ?? context.size}
      className={cn(
        toggleVariants({
          variant: variant ?? context.variant,
          size: size ?? context.size,
        }),
        "rounded-lg data-pressed:bg-background data-pressed:text-foreground data-pressed:shadow-xs",
        (variant ?? context.variant) === "outline" &&
          "data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </TogglePrimitive>
  );
}

export { ToggleGroup, ToggleGroupItem };
