import type { ReactNode } from "react";

type Props = {
  title: string;
  children: ReactNode;
  actions: { label: string; onClick: () => void }[];
  className?: string;
};

/** A question inside of the timer panel, with its possible answers. */
export function FieldNotice({ title, children, actions, className }: Props) {
  return (
    <div className={className}>
      <div className="rounded-menu bg-field-control p-4">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-field-soft">{children}</p>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {actions.map(({ label, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className="h-10 rounded-control bg-field-control px-3.5 text-sm font-semibold transition-colors hover:bg-field-control-strong pointer-coarse:h-11"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
