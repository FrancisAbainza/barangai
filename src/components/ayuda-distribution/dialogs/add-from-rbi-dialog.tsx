"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Loader2, UserPlus } from "lucide-react";
import { addAyudaFromRbi, getAyudaCriteriaOptions, previewAyudaFromRbi } from "@/actions/ayuda";
import MultiSelect from "@/components/multi-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import type { AyudaProgram } from "@/db/schema";
import { useAyudaMutation } from "@/hooks/use-ayuda-mutation";
import { formatRecipientCount, getGroupNoun } from "@/lib/pages/ayuda";
import type { AyudaCriteria } from "@/schemas/ayuda-schema";

interface AddFromRbiDialogProps {
  program: AyudaProgram;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const NO_CRITERIA: AyudaCriteria = { sectors: [], puroks: [], minAge: null, maxAge: null };

const toOptions = (values: string[] = []) => values.map((value) => ({ value, label: value }));
const toAge = (value: string) => (value === "" ? null : Number(value));

export default function AddFromRbiDialog({ program, open, onOpenChange }: AddFromRbiDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add from the RBI</DialogTitle>
          <DialogDescription>
            Add everyone who matches the filters, or tick only the ones you want. The RBI has no income, so check
            who qualifies.
          </DialogDescription>
        </DialogHeader>
        <AddFromRbiForm program={program} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function AddFromRbiForm({ program, onClose }: { program: AyudaProgram; onClose: () => void }) {
  const groupNoun = getGroupNoun(program.givenTo);
  const [criteria, setCriteria] = useState<AyudaCriteria>(() => {
    const saved = program.criteria ?? NO_CRITERIA;
    // A household or family has no age, so those filters are only shown for people.
    return groupNoun ? { ...saved, minAge: null, maxAge: null } : saved;
  });
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  // The ones ticked, kept while searching for others. If none are, everyone who matches is added.
  const [chosen, setChosen] = useState<string[]>([]);
  const { run, isPending } = useAyudaMutation();

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timeout);
  }, [search]);

  function changeCriteria(next: AyudaCriteria) {
    setCriteria(next);
    // They may not match the new filters.
    setChosen([]);
  }

  const { data: options } = useQuery({
    queryKey: ["ayuda", "criteria-options"],
    queryFn: () => getAyudaCriteriaOptions(),
  });
  const {
    data: preview,
    isFetching,
    isPlaceholderData,
    isError,
  } = useQuery({
    queryKey: ["ayuda", "rbi-preview", program.id, criteria, debouncedSearch],
    queryFn: () => previewAyudaFromRbi(program.id, criteria, debouncedSearch),
    placeholderData: keepPreviousData,
  });

  const error = isError
    ? "The RBI couldn't be loaded. Please try again."
    : preview && "error" in preview
      ? preview.error
      : null;
  const result = preview && !("error" in preview) ? preview : null;

  // While searching, some have to be ticked, so "all" can't be mistaken for the ones found.
  const canAdd = !!result && (chosen.length > 0 || (result.toAdd > 0 && !search.trim()));

  async function add() {
    const isSaved = await run(
      () => addAyudaFromRbi(program.id, criteria, chosen.length > 0 ? chosen : null),
      "Added to the masterlist."
    );
    if (isSaved) onClose();
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>{groupNoun ? "Has a Member in Sector" : "Sector"}</Label>
          <MultiSelect
            options={toOptions(options?.sectors)}
            value={criteria.sectors}
            onChange={(sectors) => changeCriteria({ ...criteria, sectors })}
            placeholder={groupNoun ? "Any sector" : "All residents"}
            aria-label={groupNoun ? "Has a member in sector" : "Sector"}
          />
          <p className="text-xs text-muted-foreground">Senior includes everyone aged 60 and up.</p>
        </div>
        <div className="space-y-1.5">
          <Label>Purok or Subdivision</Label>
          <MultiSelect
            options={toOptions(options?.puroks)}
            value={criteria.puroks}
            onChange={(puroks) => changeCriteria({ ...criteria, puroks })}
            placeholder="All puroks"
            aria-label="Purok or Subdivision"
          />
        </div>
        {!groupNoun && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="ayuda-min-age">Youngest Age</Label>
              <Input
                id="ayuda-min-age"
                type="number"
                min={0}
                max={150}
                placeholder="Any"
                value={criteria.minAge ?? ""}
                onChange={(event) => changeCriteria({ ...criteria, minAge: toAge(event.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ayuda-max-age">Oldest Age</Label>
              <Input
                id="ayuda-max-age"
                type="number"
                min={0}
                max={150}
                placeholder="Any"
                value={criteria.maxAge ?? ""}
                onChange={(event) => changeCriteria({ ...criteria, maxAge: toAge(event.target.value) })}
              />
            </div>
          </>
        )}
      </div>

      {groupNoun && (
        <p className="text-sm text-muted-foreground">
          Leave both as they are to include every {groupNoun}. Each is named after its head, or else its
          oldest member, and any member can claim.
        </p>
      )}

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : !result ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="space-y-2">
          <p className="text-sm font-medium">
            {formatRecipientCount(program.givenTo, result.toAdd)} to add{" "}
            <span className="font-normal text-muted-foreground">of {result.matched} matching</span>
          </p>
          {result.toAdd < result.matched && (
            <p className="text-xs text-muted-foreground">
              Skips those already on the masterlist or removed from it.
            </p>
          )}
          {result.withoutNumber > 0 && (
            <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
              No {groupNoun} number in the RBI: {result.withoutNumber}. Each of them is listed alone, so check that no
              two are from the same {groupNoun}.
            </p>
          )}
          {result.toAdd > 0 && (
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name…"
              aria-label="Search the list by name"
            />
          )}
          {result.toAdd > 0 && result.found === 0 && (
            <p className="text-sm text-muted-foreground">
              No one to add has this name. They may be on the masterlist already, or not in the RBI.
            </p>
          )}
          {result.groups.length > 0 && (
            <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border">
              {result.groups.map((group) => (
                <li key={group.key}>
                  <label className="flex cursor-pointer items-start gap-3 px-3 py-2 text-sm hover:bg-muted/50">
                    <Checkbox
                      checked={chosen.includes(group.key)}
                      onCheckedChange={(checked) =>
                        setChosen(checked ? [...chosen, group.key] : chosen.filter((key) => key !== group.key))
                      }
                      disabled={isPending || isPlaceholderData}
                      aria-label={group.name}
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <p className="font-medium">{group.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {[group.sectorCode, group.address].filter(Boolean).join(" · ")}
                      </p>
                      {group.memberNames && (
                        <p className="text-xs text-muted-foreground">Members: {group.memberNames}</p>
                      )}
                      {group.households.length > 0 && (
                        <p className="text-xs text-muted-foreground">In households {group.households.join(", ")}</p>
                      )}
                    </div>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {result.found > result.groups.length && (
            <p className="text-xs text-muted-foreground">
              Showing the first {result.groups.length}. Search by name to find the others.
            </p>
          )}
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={isPending}>
          Cancel
        </Button>
        <Button onClick={add} disabled={isPending || isFetching || !canAdd}>
          {isPending ? <Loader2 className="animate-spin" /> : <UserPlus />}
          {chosen.length > 0
            ? `Add ${chosen.length} Selected`
            : canAdd
              ? `Add All ${result.toAdd}`
              : "Add to Masterlist"}
        </Button>
      </DialogFooter>
    </div>
  );
}
