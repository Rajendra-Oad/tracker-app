import { Fragment, useState, type FormEvent } from "react";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Separator } from "../../../components/ui/separator";
import type { BodyMeasurementEntry } from "../../../types";

export function BodyMeasurementsSection({
  entries = [],
  onAddEntry,
  onDeleteEntry,
}: {
  entries: BodyMeasurementEntry[];
  onAddEntry: (entry: BodyMeasurementEntry) => void;
  onDeleteEntry: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [waist, setWaist] = useState("");
  const [chest, setChest] = useState("");
  const [arms, setArms] = useState("");
  const [thighs, setThighs] = useState("");
  const [hips, setHips] = useState("");
  const [bodyFat, setBodyFat] = useState("");
  const [error, setError] = useState("");

  const sorted = [...entries].sort((a, b) => b.d - a.d);
  const latest = sorted[0] || null;
  const previous = sorted[1] || null;

  const parseOpt = (raw: string, min: number, max: number): number | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const val = Number(trimmed);
    if (!Number.isFinite(val) || val < min || val > max) return NaN;
    return Math.round(val * 10) / 10;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const waistCm = parseOpt(waist, 30, 250);
    const chestCm = parseOpt(chest, 40, 250);
    const armsCm = parseOpt(arms, 15, 100);
    const thighsCm = parseOpt(thighs, 25, 150);
    const hipsCm = parseOpt(hips, 40, 250);
    const bodyFatPct = parseOpt(bodyFat, 3, 65);

    if ([waistCm, chestCm, armsCm, thighsCm, hipsCm, bodyFatPct].some((v) => Number.isNaN(v))) {
      setError("Please enter valid measurements.");
      return;
    }
    if (
      waistCm === undefined &&
      chestCm === undefined &&
      armsCm === undefined &&
      thighsCm === undefined &&
      hipsCm === undefined &&
      bodyFatPct === undefined
    ) {
      setError("Enter at least one measurement to save.");
      return;
    }

    const now = Date.now();
    onAddEntry({
      id: `bm-${now}-${Math.random().toString(36).slice(2, 6)}`,
      d: now,
      ...(waistCm !== undefined ? { waistCm } : {}),
      ...(chestCm !== undefined ? { chestCm } : {}),
      ...(armsCm !== undefined ? { armsCm } : {}),
      ...(thighsCm !== undefined ? { thighsCm } : {}),
      ...(hipsCm !== undefined ? { hipsCm } : {}),
      ...(bodyFatPct !== undefined ? { bodyFatPct } : {}),
    });
    setWaist("");
    setChest("");
    setArms("");
    setThighs("");
    setHips("");
    setBodyFat("");
    setError("");
    setOpen(false);
  };

  const summaryItems: Array<{ label: string; unit: string; val?: number; prev?: number }> = [
    { label: "Waist", unit: "cm", val: latest?.waistCm, prev: previous?.waistCm },
    { label: "Chest", unit: "cm", val: latest?.chestCm, prev: previous?.chestCm },
    { label: "Arms", unit: "cm", val: latest?.armsCm, prev: previous?.armsCm },
    { label: "Thighs", unit: "cm", val: latest?.thighsCm, prev: previous?.thighsCm },
    { label: "Hips", unit: "cm", val: latest?.hipsCm, prev: previous?.hipsCm },
    { label: "Body fat", unit: "%", val: latest?.bodyFatPct, prev: previous?.bodyFatPct },
  ].filter((item) => typeof item.val === "number");

  return (
    <Card className="rounded-[22px] border bg-card p-4 gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Body measurements</h2>
          <p className="text-xs text-muted-foreground">Track tape measurements (cm)</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant={open ? "secondary" : "outline"}
          className="h-11 rounded-xl px-3 text-xs font-medium"
          onClick={() => {
            setError("");
            setOpen((v) => !v);
          }}
        >
          {open ? "Cancel" : "Log cm"}
        </Button>
      </div>

      {open && (
        <form onSubmit={handleSubmit} className="grid gap-2.5 pt-1" noValidate>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-xs text-muted-foreground">
              <span>Waist (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                placeholder="e.g. 80"
                className="h-11 rounded-xl"
                value={waist}
                onChange={(e) => setWaist(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs text-muted-foreground">
              <span>Chest (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                placeholder="e.g. 98"
                className="h-11 rounded-xl"
                value={chest}
                onChange={(e) => setChest(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs text-muted-foreground">
              <span>Arms (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                placeholder="e.g. 34"
                className="h-11 rounded-xl"
                value={arms}
                onChange={(e) => setArms(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs text-muted-foreground">
              <span>Thighs (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                placeholder="e.g. 56"
                className="h-11 rounded-xl"
                value={thighs}
                onChange={(e) => setThighs(e.target.value)}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-xs text-muted-foreground">
              <span>Hips (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                placeholder="e.g. 95"
                className="h-11 rounded-xl"
                value={hips}
                onChange={(e) => setHips(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs text-muted-foreground">
              <span>Body fat (%)</span>
              <Input
                type="number"
                inputMode="decimal"
                placeholder="e.g. 16.5"
                className="h-11 rounded-xl"
                value={bodyFat}
                onChange={(e) => setBodyFat(e.target.value)}
              />
            </label>
          </div>
          {error && (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" className="h-11 w-full rounded-xl font-semibold">
            Save measurements
          </Button>
        </form>
      )}

      {summaryItems.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {summaryItems.map((item) => {
            const delta =
              typeof item.prev === "number" && typeof item.val === "number"
                ? Math.round((item.val - item.prev) * 10) / 10
                : null;
            return (
              <div
                key={item.label}
                className="rounded-xl border border-border bg-surface-muted/60 px-3 py-2"
              >
                <span className="block text-[11px] text-muted-foreground">{item.label}</span>
                <strong className="text-sm font-semibold tabular-nums text-foreground">
                  {item.val} {item.unit}
                </strong>
                {delta !== null && delta !== 0 && (
                  <span className="block text-[11px] text-muted-foreground tabular-nums">
                    {delta > 0 ? `+${delta}` : delta} {item.unit}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        !open && (
          <p className="text-xs text-muted-foreground">
            No tape measurements logged yet. Tap <strong>Log cm</strong> to record your baseline.
          </p>
        )
      )}

      {sorted.length > 0 && (
        <div className="flex flex-col rounded-xl border border-border overflow-hidden">
          {sorted.slice(0, 5).map((entry, idx) => {
            const parts = [
              entry.waistCm ? `W ${entry.waistCm}` : null,
              entry.chestCm ? `C ${entry.chestCm}` : null,
              entry.armsCm ? `A ${entry.armsCm}` : null,
              entry.thighsCm ? `T ${entry.thighsCm}` : null,
              entry.hipsCm ? `H ${entry.hipsCm}` : null,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <Fragment key={entry.id}>
                {idx > 0 && <Separator />}
                <div className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-foreground">{parts} cm</p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(entry.d).toLocaleDateString()}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-11 rounded-xl px-3 text-xs font-medium text-destructive hover:text-destructive"
                    onClick={() => onDeleteEntry(entry.id)}
                  >
                    Delete
                  </Button>
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
    </Card>
  );
}
