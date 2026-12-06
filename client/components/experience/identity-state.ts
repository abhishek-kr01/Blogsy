import type { IdentityState } from "./identity-form";

export function identityState(
  value: string | string[] | undefined,
): IdentityState {
  switch (value) {
    case "failure":
    case "loading":
    case "pending":
    case "expired":
    case "recovery":
      return value;
    default:
      return "normal";
  }
}
