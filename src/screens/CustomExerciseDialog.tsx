import { useState, type FormEvent } from "react";
import { Button } from "../components/ui/button";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "../components/ui/drawer";
import { Icon } from "../components/ui/Icon";
import { Input } from "../components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "../components/ui/toggle-group";
import { EQUIPMENT_OPTIONS } from "../data/training";
import { BODY_PARTS } from "../features/dashboard/utils/dashboardUtils";
import type { Equipment, Exercise } from "../types";

export function CustomExerciseDialog({
  open,
  onClose,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (exercise: Exercise) => void;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<"Upper body" | "Lower body" | "Core">("Upper body");
  const [equipment, setEquipment] = useState<Equipment>("bodyweight");
  const [mode, setMode] = useState<"reps" | "timed">("reps");
  const [targetVal, setTargetVal] = useState("10");
  const [muscle, setMuscle] = useState("Chest");
  const [error, setError] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 48) {
      setError("Enter an exercise name (1–48 characters).");
      return;
    }
    const num = Math.max(1, Math.min(300, Math.round(Number(targetVal) || 10)));
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const id = `custom-${slug || "move"}-${Date.now().toString(36).slice(-4)}`;
    const exercise: Exercise = {
      id,
      name: cleanName,
      category,
      equipment,
      variation: "Custom",
      target: mode === "timed" ? `${num} sec` : String(num),
      description: `Custom ${equipment} exercise targeting ${muscle}.`,
      technique: ["Control each repetition with steady form and full range of motion."],
      muscles: [muscle],
      muscleWeights: { [muscle]: 90 },
      primary: [{ name: muscle, activation: 90, category: "primary" }],
      secondary: [],
      stabilizers: [],
    };
    onSave(exercise);
    setName("");
    setError("");
    onClose();
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      showSwipeHandle
    >
      <DrawerContent className="max-h-[90dvh] rounded-t-3xl">
        <DrawerHeader className="flex-row items-center justify-between gap-3 px-5 pt-2 pb-3 text-left">
          <div>
            <DrawerTitle className="text-base font-semibold text-foreground">
              Create custom exercise
            </DrawerTitle>
            <p className="text-xs text-muted-foreground">Saved locally on this device</p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-11 w-11 rounded-xl"
            aria-label="Close custom exercise builder"
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </Button>
        </DrawerHeader>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-3.5 overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
          noValidate
        >
          <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
            <span>Exercise name</span>
            <Input
              className="h-11 rounded-xl"
              placeholder="e.g. Bulgarian split squat"
              value={name}
              onChange={(e) => {
                setError("");
                setName(e.target.value);
              }}
            />
          </label>

          <div className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Category</span>
            <ToggleGroup
              type="single"
              value={category}
              onValueChange={(v) => {
                if (v === "Upper body" || v === "Lower body" || v === "Core") setCategory(v);
              }}
              className="w-full"
            >
              {(["Upper body", "Lower body", "Core"] as const).map((cat) => (
                <ToggleGroupItem key={cat} value={cat} className="h-11 flex-1 rounded-lg text-xs">
                  {cat}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Primary muscle</span>
            <ToggleGroup
              type="single"
              variant="outline"
              value={muscle}
              onValueChange={(v) => {
                if (v) setMuscle(v);
              }}
              className="flex flex-wrap gap-1.5 bg-transparent p-0"
            >
              {BODY_PARTS.map((part) => (
                <ToggleGroupItem
                  key={part.name}
                  value={part.name}
                  variant="outline"
                  className="h-11 rounded-xl px-3 text-xs font-medium"
                >
                  {part.name}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Equipment</span>
            <ToggleGroup
              type="single"
              variant="outline"
              value={equipment}
              onValueChange={(v) => {
                if (v) setEquipment(v as Equipment);
              }}
              className="flex flex-wrap gap-1.5 bg-transparent p-0"
            >
              {EQUIPMENT_OPTIONS.map((opt) => (
                <ToggleGroupItem
                  key={opt.id}
                  value={opt.id}
                  variant="outline"
                  className="h-11 rounded-xl px-3 text-xs font-medium"
                >
                  {opt.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
              <span>{mode === "timed" ? "Target hold (sec)" : "Target reps"}</span>
              <Input
                type="number"
                inputMode="numeric"
                className="h-11 rounded-xl"
                value={targetVal}
                onChange={(e) => setTargetVal(e.target.value)}
              />
            </label>
            <ToggleGroup
              type="single"
              value={mode}
              onValueChange={(v) => {
                if (v === "reps" || v === "timed") setMode(v);
              }}
            >
              <ToggleGroupItem value="reps" className="h-11 rounded-lg px-3 text-xs">
                Reps
              </ToggleGroupItem>
              <ToggleGroupItem value="timed" className="h-11 rounded-lg px-3 text-xs">
                Sec
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          {error && (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          )}

          <Button type="submit" className="mt-1 h-12 w-full rounded-xl font-semibold">
            Save &amp; add to catalog
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
