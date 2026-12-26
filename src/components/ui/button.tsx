import { Button as Base } from "@base-ui/react/button";
import { cn } from "./cn";

const variants = {
  /** The one action that matters most in its surroundings. */
  primary: "bg-accent text-on-accent hover:bg-accent-strong",
  outline: "border border-line-strong bg-surface text-ink hover:bg-fill",
  quiet: "text-soft hover:bg-fill hover:text-ink data-popup-open:bg-fill data-popup-open:text-ink",
  danger: "bg-danger text-on-accent hover:bg-danger-strong dark:text-page",
};

const sizes = {
  sm: "h-9 px-3.5 text-sm pointer-coarse:h-11 [&_svg]:optical",
  md: "h-10 px-4 text-sm pointer-coarse:h-11 [&_svg]:optical",
  lg: "h-12 px-5 text-base [&_svg]:optical",
  icon: "size-9 pointer-coarse:size-11",
};

type Props = Omit<Base.Props, "className"> & {
  className?: string;
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
};

export function buttonClass(
  options: { variant?: keyof typeof variants; size?: keyof typeof sizes; className?: string } = {},
): string {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-colors select-none",
    "disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50",
    "[&_svg]:size-4 [&_svg]:shrink-0",
    variants[options.variant ?? "outline"],
    sizes[options.size ?? "md"],
    options.className,
  );
}

export function Button({ className, variant, size, type = "button", ...props }: Props) {
  return <Base type={type} className={buttonClass({ variant, size, className })} {...props} />;
}
