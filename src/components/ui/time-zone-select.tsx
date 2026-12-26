"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown, Search } from "lucide-react";
import { useState } from "react";
import { cn } from "./cn";
import { inputClass } from "./field";
import { optionClass } from "./option";

type Zone = { value: string; label: string; offset: string };

function describe(value: string, now: number): Zone {
  const offset =
    new Intl.DateTimeFormat("en-US", { timeZone: value, timeZoneName: "shortOffset" })
      .formatToParts(now)
      .find((part) => part.type === "timeZoneName")?.value ?? "";
  return { value, label: value.replaceAll("_", " "), offset };
}

/** All zones that this browser knows, and the chosen one in any case. */
function allZones(selected: string): Zone[] {
  const now = Date.now();
  const names = new Set([...Intl.supportedValuesOf("timeZone"), selected]);
  return [...names].sort().map((name) => describe(name, now));
}

type Props = { id?: string; value: string; onChange: (zone: string) => void };

/** More than 400 time zones, so this one can be searched. */
export function TimeZoneSelect({ id, value, onChange }: Props) {
  const [zones] = useState(() => allZones(value));
  const selected = zones.find((zone) => zone.value === value) ?? describe(value, 0);
  return (
    <Combobox.Root
      items={zones}
      value={selected}
      onValueChange={(zone) => zone && onChange(zone.value)}
      itemToStringLabel={(zone: Zone) => `${zone.label} ${zone.offset}`}
      isItemEqualToValue={(a: Zone, b: Zone) => a.value === b.value}
      autoHighlight
    >
      <Combobox.Trigger
        id={id}
        aria-label="Time zone"
        className={cn(
          inputClass,
          "group flex items-center justify-between gap-2 text-start data-popup-open:border-accent data-popup-open:ring-3 data-popup-open:ring-accent/15",
        )}
      >
        <span className="truncate">{selected.label}</span>
        <span className="ms-auto text-sm text-faint">{selected.offset}</span>
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 optical opacity-70 transition-transform duration-200 group-data-popup-open:rotate-180"
        />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner className="z-50 outline-none" sideOffset={6} collisionPadding={12}>
          <Combobox.Popup
            aria-label="Time zones"
            className="flex max-h-(--available-height) w-(--anchor-width) min-w-72 flex-col rounded-menu border border-line bg-surface p-1 text-ink shadow-pop outline-none"
          >
            <div className="relative mb-1">
              <Search
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-faint"
              />
              <Combobox.Input
                aria-label="Search time zones"
                placeholder="Search a city"
                className={cn(inputClass, "h-10 ps-9 text-sm")}
              />
            </div>
            <Combobox.Empty className="px-2.5 py-3 text-sm text-soft empty:hidden">
              No city like that.
            </Combobox.Empty>
            <Combobox.List className="max-h-64 overflow-y-auto overscroll-contain outline-none scroll-hint">
              {(zone: Zone) => (
                <Combobox.Item
                  key={zone.value}
                  value={zone}
                  // The focus stays in the search box, so the highlight has to be stronger here.
                  className={cn(optionClass, "ps-2.5 data-highlighted:bg-fill-strong")}
                >
                  <span className="min-w-0 flex-1 truncate">{zone.label}</span>
                  <span className="text-soft">{zone.offset}</span>
                  <span className="flex size-4 shrink-0 optical text-accent">
                    <Combobox.ItemIndicator className="flex">
                      <Check aria-hidden className="size-4" />
                    </Combobox.ItemIndicator>
                  </span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
