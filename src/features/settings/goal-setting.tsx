"use client";

import { useState } from "react";
import { DurationInput } from "@/components/ui/duration-input";
import { Switch } from "@/components/ui/switch";
import { Row } from "./parts";

type Props = {
  label: string;
  hint: string;
  /** In minutes. Null means that there is no goal. */
  value: number | null;
  suggestion: number;
  maximum: number;
  onChange: (minutes: number | null) => void;
};

/** A goal can be off, and off is the normal state. */
export function GoalSetting({ label, hint, value, suggestion, maximum, onChange }: Props) {
  const [draft, setDraft] = useState<number | null>(null);
  const [visit, setVisit] = useState(0);
  return (
    <Row label={label} hint={hint}>
      <div className="flex items-center gap-4">
        {value !== null && (
          <div
            // Saves when somebody leaves both boxes, and not after every digit.
            onBlur={(event) => {
              if (event.currentTarget.contains(event.relatedTarget)) return;
              if (draft && draft !== value) onChange(Math.min(draft, maximum));
              setDraft(null);
              // Draws the boxes again, so they show the goal that is really stored. A goal
              // of nothing is not one.
              setVisit(visit + 1);
            }}
          >
            <DurationInput key={`${value} ${visit}`} value={value} onChange={setDraft} />
          </div>
        )}
        <Switch
          label={label}
          checked={value !== null}
          onChange={(on) => onChange(on ? suggestion : null)}
        />
      </div>
    </Row>
  );
}
