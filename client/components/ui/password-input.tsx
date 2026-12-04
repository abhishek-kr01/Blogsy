"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "./button";
import { Input } from "./fields";

export function PasswordInput({
  className,
  disabled,
  ...props
}: Omit<ComponentProps<typeof Input>, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        {...props}
        disabled={disabled}
        type={visible ? "text" : "password"}
        className={cn(className, "pe-12")}
      />
      <IconButton
        label="Show password"
        variant="ghost"
        disabled={disabled}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
        className="absolute inset-e-0 top-0 h-full"
      >
        {visible ? <EyeOff /> : <Eye />}
      </IconButton>
    </div>
  );
}
