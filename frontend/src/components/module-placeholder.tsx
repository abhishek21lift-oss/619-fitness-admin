export function ModulePlaceholder({ label, phase }: { label: string; phase: string }) {
  return (
    <div className="space-y-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Phase {phase}</p>
      <h1 className="text-2xl font-semibold tracking-tight">{label}</h1>
      <p className="text-sm text-muted-foreground">
        This module is scheduled for Phase {phase} of the rebuild. The legacy screen remains available until cutover.
      </p>
    </div>
  );
}
