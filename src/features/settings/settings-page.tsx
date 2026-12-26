"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { TimeZoneSelect } from "@/components/ui/time-zone-select";
import { toast } from "@/components/ui/toast";
import { PasswordInput } from "@/features/account/password-input";
import { Problem } from "@/features/account/problem";
import { textOf, useFormAction } from "@/features/account/use-form-action";
import { areSignupsOpen, isOwner, setSignupsOpen } from "@/lib/api";
import { changePassword } from "@/lib/auth";
import { REPOSITORY_URL } from "@/lib/project";
import type { Thresholds } from "@/lib/stats/heatmap";
import type { Weekday } from "@/lib/time/days";
import { formatDuration, weekdayName } from "@/lib/time/format";
import { useChronicle, useUpdateSettings } from "@/state/chronicle";
import { setTheme, useTheme, type Theme } from "@/state/theme";
import { CategorySettings } from "./category-settings";
import { DataSettings } from "./data-settings";
import { GoalSetting } from "./goal-setting";
import { InstallSection } from "./install-section";
import { Row, Section } from "./parts";

const minutes = (value: number) => formatDuration(value * 60);

export function SettingsPage() {
  return (
    <div className="py-7 md:py-9">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-1 mb-7 text-soft">Every change is saved right away.</p>
      <CategorySettings />
      <GoalSettings />
      <SquareSettings />
      <TimerSettings />
      <DisplaySettings />
      <DataSettings />
      <InstallSection />
      <AccountSettings />
    </div>
  );
}

function GoalSettings() {
  const { settings } = useChronicle();
  const update = useUpdateSettings();
  return (
    <Section
      title="Goals and streak"
      description="Optional, and only for you. A day off ends the streak and nothing else."
    >
      <GoalSetting
        label="Daily goal"
        hint="Shown next to today's time."
        value={settings.daily_goal_minutes}
        suggestion={180}
        maximum={1440}
        onChange={(value) => update.mutate({ daily_goal_minutes: value })}
      />
      <GoalSetting
        label="Weekly goal"
        hint="Shown under the time of this week."
        value={settings.weekly_goal_minutes}
        suggestion={900}
        maximum={10_080}
        onChange={(value) => update.mutate({ weekly_goal_minutes: value })}
      />
      <Row label="Streak" hint="Counts the days in a row with enough time.">
        <Switch
          label="Streak"
          checked={settings.streak_enabled}
          onChange={(streak_enabled) => update.mutate({ streak_enabled })}
        />
      </Row>
      <Row
        label="Minimum for an active day"
        hint="Days with less time do not count for the streak."
      >
        <Select
          label="Minimum for an active day"
          value={settings.streak_minimum_minutes}
          onChange={(streak_minimum_minutes) => update.mutate({ streak_minimum_minutes })}
          options={withCurrent(
            [0, 5, 10, 15, 30, 45, 60, 90, 120],
            settings.streak_minimum_minutes,
          ).map((value) => ({ value, label: value === 0 ? "Any time at all" : minutes(value) }))}
          align="end"
          className="w-40"
        />
      </Row>
    </Section>
  );
}

/** A value from a backup may not be in the list. It still has to be shown. */
function withCurrent(values: number[], current: number): number[] {
  return values.includes(current) ? values : [...values, current].sort((a, b) => a - b);
}

const LIMITS = [15, 30, 45, 60, 90, 120, 150, 180, 210, 240, 300, 360, 420, 480, 600, 720];

function SquareSettings() {
  const { settings } = useChronicle();
  const update = useUpdateSettings();
  const limits = settings.heatmap_thresholds;
  const names = ["Green from", "Strong green from", "Dark green from"];

  const change = (index: number, value: number) => {
    const next = [...limits] as Thresholds;
    next[index] = value;
    update.mutate({ heatmap_thresholds: next });
  };

  return (
    <Section
      title="Colours of the squares"
      description="What counts as a good day is different for everybody. These limits decide how green a day gets."
    >
      <Row label="Light green" hint={`Anything below ${minutes(limits[0])}.`}>
        <span data-level={1} className="cell me-1 size-5 rounded-[5px]" />
      </Row>
      {limits.map((limit, index) => (
        <Row key={names[index]} label={names[index]}>
          <div className="flex items-center gap-3.5">
            <Select
              label={names[index]}
              value={limit}
              onChange={(value) => change(index, value)}
              options={withCurrent(LIMITS, limit)
                .filter(
                  (value) =>
                    value > (limits[index - 1] ?? 0) && value < (limits[index + 1] ?? 1441),
                )
                .map((value) => ({ value, label: minutes(value) }))}
              align="end"
              className="w-32"
            />
            <span data-level={index + 2} className="cell me-1 size-5 rounded-[5px]" />
          </div>
        </Row>
      ))}
    </Section>
  );
}

const SHORTCUTS = [
  ["Space", "Start, pause, and resume, on Today"],
  ["F", "Finish the session"],
  ["N", "Add time by hand"],
];

function TimerSettings() {
  const { settings } = useChronicle();
  const update = useUpdateSettings();
  return (
    <Section
      title="Timer"
      description="The timer saves when you start, pause, and stop, so it stays right even if the browser was closed."
    >
      <Row
        label="Ask about a forgotten timer"
        hint="After this long without a break, Chronicle asks if you forgot to press Finish. It never changes your time by itself."
      >
        <Select
          label="Ask about a forgotten timer"
          value={settings.long_session_hours}
          onChange={(long_session_hours) => update.mutate({ long_session_hours })}
          options={[
            { value: null, label: "Never" },
            ...withCurrent([2, 3, 4, 5, 6, 8, 10, 12], settings.long_session_hours ?? 6).map(
              (value) => ({
                value,
                label: `After ${value} hours`,
              }),
            ),
          ]}
          align="end"
          className="w-40"
        />
      </Row>
      <Row label="Keyboard shortcuts" hint="They are off while you type.">
        <Switch
          label="Keyboard shortcuts"
          checked={settings.shortcuts_enabled}
          onChange={(shortcuts_enabled) => update.mutate({ shortcuts_enabled })}
        />
        {settings.shortcuts_enabled && (
          <dl className="grid w-full grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm pointer-coarse:hidden">
            {SHORTCUTS.map(([key, meaning]) => (
              <div key={key} className="contents">
                <dt>
                  <kbd className="inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-line-strong bg-surface px-2 font-sans text-xs font-semibold">
                    {key}
                  </kbd>
                </dt>
                <dd className="text-soft">{meaning}</dd>
              </div>
            ))}
          </dl>
        )}
      </Row>
    </Section>
  );
}

function DisplaySettings() {
  const { settings } = useChronicle();
  const update = useUpdateSettings();
  const theme = useTheme();
  return (
    <Section title="Look and calendar" description="The same on all of your devices.">
      <Row label="Theme">
        <Segmented<Theme>
          label="Theme"
          value={theme}
          onChange={(next) => {
            setTheme(next);
            update.mutate({ theme: next });
          }}
          options={[
            { value: "system", label: "Device" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          className="w-full sm:w-64"
        />
      </Row>
      <Row label="Week starts on">
        <Select<Weekday>
          label="Week starts on"
          value={settings.week_starts_on}
          onChange={(week_starts_on) => update.mutate({ week_starts_on })}
          options={([1, 0, 6] as Weekday[]).map((value) => ({ value, label: weekdayName(value) }))}
          align="end"
          className="w-40"
        />
      </Row>
      <Row
        label="Time zone"
        hint="Decides when a day begins and ends. When you change it, all days are counted again."
      >
        <div className="w-full sm:w-72">
          <TimeZoneSelect
            value={settings.time_zone}
            onChange={(time_zone) => update.mutate({ time_zone })}
          />
        </div>
      </Row>
    </Section>
  );
}

function AccountSettings() {
  const { account, settings } = useChronicle();
  const update = useUpdateSettings();
  const [changing, setChanging] = useState(false);
  return (
    <Section title="Account" description={`You are signed in as ${account.email}.`}>
      <Row label="Your name">
        <Input
          key={settings.display_name}
          aria-label="Your name"
          defaultValue={settings.display_name}
          maxLength={60}
          autoComplete="given-name"
          className="sm:w-72"
          onBlur={(event) => {
            const display_name = event.currentTarget.value.trim();
            if (display_name !== settings.display_name) update.mutate({ display_name });
          }}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
        />
      </Row>
      <Row label="Password">
        <Button onClick={() => setChanging(true)}>Change password</Button>
      </Row>
      <SignupSetting />
      <Row label="Source code" hint="Chronicle is free and open source.">
        <a
          href={REPOSITORY_URL}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-accent hover:underline pointer-coarse:py-3"
        >
          Open on GitHub
        </a>
      </Row>
      {changing && <PasswordDialog onClosed={() => setChanging(false)} />}
    </Section>
  );
}

/** Only the owner of this copy sees this. */
function SignupSetting() {
  const { account } = useChronicle();
  const owner = useQuery({
    queryKey: ["owner", account.id],
    queryFn: isOwner,
    staleTime: Infinity,
  });
  const open = useQuery({
    queryKey: ["signups", account.id],
    queryFn: areSignupsOpen,
    enabled: owner.data === true,
  });
  const [saving, setSaving] = useState(false);
  if (!owner.data || open.data === undefined) return null;
  return (
    <Row
      label="Let other people create an account"
      hint="Everybody only sees their own time. While this is off, nobody else can sign up here."
    >
      <Switch
        label="Let other people create an account"
        checked={open.data}
        disabled={saving}
        onChange={async (next) => {
          setSaving(true);
          try {
            await setSignupsOpen(next);
            await open.refetch();
          } catch (error) {
            toast("The setting was not saved", {
              type: "error",
              description: error instanceof Error ? error.message : undefined,
            });
          } finally {
            setSaving(false);
          }
        }}
      />
    </Row>
  );
}

function PasswordDialog({ onClosed }: { onClosed: () => void }) {
  const dialog = useDialog(onClosed);
  const { busy, problem, onSubmit } = useFormAction(async (data) => {
    await changePassword(textOf(data, "password"));
    toast("Password changed");
    dialog.close();
  });
  return (
    <Dialog
      state={dialog}
      title="Change password"
      onSubmit={onSubmit}
      footer={
        <Button type="submit" variant="primary" size="lg" className="flex-1" disabled={busy}>
          {busy ? "Saving" : "Save password"}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="New password" hint="At least 8 characters.">
          {(control) => (
            <PasswordInput
              {...control}
              name="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
            />
          )}
        </Field>
        <Problem>{problem}</Problem>
      </div>
    </Dialog>
  );
}
