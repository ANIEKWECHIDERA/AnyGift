"use client";
import { usePathname } from "next/navigation";
import { isWorkspacePath } from "@/features/account/validation";
export function SkipLink() {
  return <a className="skip-link" href={isWorkspacePath(usePathname()) ? "#workspace-content" : "#main-content"}>Skip to content</a>;
}
