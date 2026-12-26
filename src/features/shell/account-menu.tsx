"use client";

import { ChevronDown, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { cn } from "@/components/ui/cn";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { signOut } from "@/state/account";
import { useChronicle, useUpdateSettings } from "@/state/chronicle";
import { setTheme, useTheme, type Theme } from "@/state/theme";

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Device", icon: Monitor },
];

export function AccountMenu({ className }: { className?: string }) {
  const { account, settings, store } = useChronicle();
  const update = useUpdateSettings();
  const theme = useTheme();
  const [asking, setAsking] = useState(false);
  const name = settings.display_name || account.email.split("@")[0] || "Account";

  return (
    <>
      <Menu
        className="min-w-60"
        trigger={
          <button
            type="button"
            className={cn(
              "group flex h-9 max-w-44 min-w-0 items-center gap-1.5 rounded-control ps-3 pe-2 text-sm font-semibold transition-colors hover:bg-ink/6 data-popup-open:bg-ink/6 pointer-coarse:h-11",
              className,
            )}
          >
            <span className="truncate">{name}</span>
            <ChevronDown
              aria-hidden
              className="size-4 shrink-0 optical opacity-60 transition-transform duration-200 group-data-popup-open:rotate-180"
            />
          </button>
        }
      >
        <div className="px-2.5 pt-1.5 pb-2">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="truncate text-sm text-faint">{account.email}</p>
        </div>
        <MenuSeparator />
        {THEMES.map((option) => (
          <MenuItem
            key={option.value}
            icon={option.icon}
            onClick={() => {
              setTheme(option.value);
              update.mutate({ theme: option.value });
            }}
          >
            <span className="flex-1">{option.label}</span>
            {theme === option.value && (
              <span className="text-xs font-semibold text-accent">On</span>
            )}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem
          icon={LogOut}
          onClick={() => (store.unsent.length > 0 ? setAsking(true) : void signOut())}
        >
          Sign out
        </MenuItem>
      </Menu>
      {asking && (
        <ConfirmDialog
          onClosed={() => setAsking(false)}
          onConfirm={() => void signOut()}
          title="Sign out with unsent time?"
          action="Sign out anyway"
          danger
        >
          <p>
            Some of your time has not reached the database yet. It stays on this device and is sent
            the next time you sign in here with the same account.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
