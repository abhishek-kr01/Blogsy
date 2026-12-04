import { Choice, Field, Input } from "@/components/ui/fields";
import { PasswordInput } from "@/components/ui/password-input";

export function CredentialsFields({
  register,
  disabled,
  errors = {},
  live = false,
}: {
  register: boolean;
  disabled: boolean;
  errors?: Record<string, string>;
  live?: boolean;
}) {
  function attributes(id: string, hint?: string) {
    return {
      id,
      disabled,
      required: true,
      "aria-invalid": errors[id] ? true : undefined,
      "aria-describedby":
        [hint && id + "-hint", errors[id] && id + "-error"]
          .filter(Boolean)
          .join(" ") || undefined,
    };
  }
  return (
    <>
      {register && (
        <Field
          id="reader-name"
          label="Display name"
          error={errors["reader-name"]}
        >
          <Input
            {...attributes("reader-name")}
            autoComplete="nickname"
            maxLength={80}
          />
        </Field>
      )}
      <Field
        id="identity-email"
        label="Email address"
        error={errors["identity-email"]}
      >
        <Input
          {...attributes("identity-email")}
          type="email"
          autoComplete="email"
        />
      </Field>
      <Field
        id="identity-password"
        label="Password"
        hint={
          register
            ? live
              ? "Use 12 to 128 characters."
              : "Use at least eight characters."
            : undefined
        }
        error={errors["identity-password"]}
      >
        <PasswordInput
          {...attributes(
            "identity-password",
            register ? "password" : undefined,
          )}
          minLength={register ? (live ? 12 : 8) : undefined}
          autoComplete={register ? "new-password" : "current-password"}
        />
      </Field>
      {register && (
        <>
          <Field
            id="confirm-password"
            label="Confirm password"
            error={errors["confirm-password"]}
          >
            <PasswordInput
              {...attributes("confirm-password")}
              autoComplete="new-password"
            />
          </Field>
          <div className="grid gap-1">
            <Choice {...attributes("accept-terms")}>
              I agree to the publication terms and guidelines.
            </Choice>
            {errors["accept-terms"] && (
              <p
                id="accept-terms-error"
                className="ds-support text-destructive"
              >
                {errors["accept-terms"]}
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}
