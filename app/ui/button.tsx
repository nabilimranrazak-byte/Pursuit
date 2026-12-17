import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
const variants = cva(
  "inline-flex items-center justify-center disabled:pointer-events-none",
  {
    variants: { variant: { primary: "primary", secondary: "btn" } },
    defaultVariants: { variant: "primary" },
  },
);
export function Button({
  asChild = false,
  variant,
  className,
  ...props
}: ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "primary" | "secondary";
}) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      data-slot="button"
      className={variants({ variant, className })}
      {...props}
    />
  );
}
