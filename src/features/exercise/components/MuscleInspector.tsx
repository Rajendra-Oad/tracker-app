import { useState } from "react";
import { Check } from "lucide-react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "../../../components/ui/drawer";
import rows from "../../../data/pushUpAnatomy.json";
import { anatomyColor } from "../anatomyPalette";

const pairs = rows.filter((row) => row.side === "left" && row.faces);
const filters = ["All", "Arms", "Torso", "Legs", "Selected"] as const;
function area(parent: string) {
  if (["shoulders", "biceps", "triceps", "forearms"].includes(parent)) return "Arms";
  if (["chest", "core", "back"].includes(parent)) return "Torso";
  return "Legs";
}

interface MuscleInspectorProps {
  open: boolean;
  selected: number[];
  primary: string[];
  onClose: () => void;
  onClear: () => void;
  onToggle: (id: number) => void;
}

export function MuscleInspector({
  open,
  selected,
  primary,
  onClose,
  onClear,
  onToggle,
}: MuscleInspectorProps) {
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      showSwipeHandle
      modal={false}
    >
      <DrawerContent className="muscle-inspector h-(--muscle-sheet-height) max-h-(--muscle-sheet-height) rounded-t-3xl">
        <DrawerHeader className="flex-row items-center gap-3 px-4 py-0.5">
          <DrawerTitle className="flex-1 text-left text-base font-semibold">
            Inspect muscles
          </DrawerTitle>
          <button
            type="button"
            className="h-10 text-sm text-muted-foreground disabled:opacity-40"
            disabled={!selected.length}
            onClick={onClear}
            aria-label="Clear selection"
          >
            Clear
          </button>
          <button type="button" className="h-10 px-1 text-sm font-semibold" onClick={onClose}>
            Done
          </button>
        </DrawerHeader>
        <MuscleList selected={selected} onToggle={onToggle} primary={primary} />
      </DrawerContent>
    </Drawer>
  );
}

function MuscleList({
  selected,
  onToggle,
  primary,
}: Pick<MuscleInspectorProps, "selected" | "onToggle" | "primary">) {
  const [activeFilter, setFilter] = useState<(typeof filters)[number]>("All");
  const isSelected = (id: number) => selected.includes(id) || selected.includes(id + 1);
  const working = new Set(primary.map((name) => name.toLowerCase()));
  const priority = (row: (typeof pairs)[number]) =>
    Number(working.has(row.anatomicalName.toLowerCase()));
  const visible = pairs.filter((row) => {
    if (activeFilter === "All") return true;
    if (activeFilter === "Selected") return isSelected(row.id);
    return area(row.parent) === activeFilter;
  });
  if (activeFilter === "All") visible.sort((a, b) => priority(b) - priority(a));

  return (
    <>
      <div role="group" aria-label="Filter muscles" className="flex justify-between px-3">
        {filters.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={activeFilter === name}
            onClick={() => setFilter(name)}
            className="h-10 min-w-10 border-b-2 border-transparent px-1 text-xs font-medium text-muted-foreground aria-pressed:border-current aria-pressed:text-foreground"
          >
            {name}
          </button>
        ))}
      </div>
      <div
        key={activeFilter}
        role="group"
        aria-label="Select one or more muscles by side"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        {!visible.length && (
          <div className="grid h-full place-content-center text-center text-sm">
            <p className="text-muted-foreground">No muscles selected</p>
            <button type="button" className="h-11 font-medium" onClick={() => setFilter("All")}>
              Show all muscles
            </button>
          </div>
        )}
        {visible.map((row) => {
          const color = anatomyColor(row.parent);
          return (
            <div
              key={row.id}
              className="flex min-h-12 items-center gap-2 rounded-xl px-2"
              style={
                isSelected(row.id)
                  ? { backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)` }
                  : undefined
              }
            >
              <i
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span className="min-w-0 flex-1 text-[13px] font-medium">{row.anatomicalName}</span>
              <div className="flex gap-1">
                {["Left", "Right"].map((side, offset) => {
                  const id = row.id + offset;
                  const active = selected.includes(id);
                  return (
                    <button
                      key={side}
                      type="button"
                      className="flex h-11 w-14 items-center text-xs font-medium"
                      aria-label={`${side} ${row.anatomicalName}`}
                      aria-pressed={active}
                      onClick={() => onToggle(id)}
                    >
                      <span
                        className="flex h-8 w-full items-center justify-center gap-0.5 rounded-full bg-foreground/5"
                        style={
                          active
                            ? {
                                backgroundColor: `color-mix(in srgb, ${color} 72%, white)`,
                                color: "#131316",
                              }
                            : undefined
                        }
                      >
                        {active && <Check size={12} strokeWidth={2.5} aria-hidden="true" />}
                        {side}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
