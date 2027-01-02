"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { searchRbimResidents, type RbimResident } from "@/actions/walk-ins";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDay } from "@/lib/pages/ayuda";

// Finds a resident in the RBIM by name.
export default function ResidentPicker({ onSelect }: { onSelect: (resident: RbimResident) => void }) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timeout);
  }, [search]);

  const { data, isError } = useQuery({
    queryKey: ["rbim-residents", debouncedSearch],
    queryFn: () => searchRbimResidents(debouncedSearch),
    enabled: debouncedSearch !== "",
    placeholderData: keepPreviousData,
  });

  return (
    <div className="min-w-0 space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="walk-in-search">Resident</Label>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="walk-in-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search the RBIM by name…"
            autoComplete="off"
            className="pl-8"
          />
        </div>
      </div>

      {debouncedSearch === "" ? (
        <p className="text-sm text-muted-foreground">Only people in the RBIM can be chosen.</p>
      ) : isError ? (
        <p className="text-sm text-destructive">The RBIM couldn&apos;t be searched. Please try again.</p>
      ) : !data ? (
        <Skeleton className="h-32 w-full" />
      ) : data.residents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No one in the RBIM has this name.</p>
      ) : (
        <>
          <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
            {data.residents.map((resident) => (
              <li key={resident.key}>
                <button
                  type="button"
                  onClick={() => onSelect(resident)}
                  className="w-full px-3 py-2 text-left text-sm outline-none hover:bg-muted/50 focus-visible:bg-muted"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{resident.name}</span>
                    {resident.hasAccount && <Badge variant="secondary">Has an account</Badge>}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {[resident.dateOfBirth && `Born ${formatDay(resident.dateOfBirth)}`, resident.address]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {data.found > data.residents.length && (
            <p className="text-xs text-muted-foreground">
              Showing the first {data.residents.length} of {data.found}. Type more of the name to find the others.
            </p>
          )}
        </>
      )}
    </div>
  );
}
