"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/field";

type Props = Omit<ComponentProps<"input">, "type" | "className"> & {
  onVisibleChange?: (visible: boolean) => void;
};

export function PasswordInput({ onVisibleChange, ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className="pe-12" />
      <button
        type="button"
        aria-label={visible ? "Hide password" : "Show password"}
        onClick={() => {
          setVisible(!visible);
          onVisibleChange?.(!visible);
        }}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-control text-faint hover:text-ink"
      >
        <Icon aria-hidden className="size-4.5" />
      </button>
    </div>
  );
}
