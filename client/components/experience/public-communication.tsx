"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Choice, Field, Input, Select, Textarea } from "@/components/ui/fields";
import { Alert } from "@/components/ui/feedback";
import { accountRequest, authError } from "@/lib/auth-request";

export function PublicCommunicationForm({
  contact = false,
}: {
  contact?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const email = values.get("email");
    const name = String(values.get("name") ?? "").trim();
    setError("");
    setPending(true);
    try {
      await accountRequest(
        contact ? "/contact" : "/newsletter/subscribe",
        "POST",
        contact
          ? {
              email,
              ...(name ? { name } : {}),
              subject: values.get("subject"),
              kind: values.get("kind"),
              message: values.get("message"),
            }
          : { email, consent: values.get("consent") === "on" },
      );
      setSent(true);
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setPending(false);
    }
  }
  if (sent)
    return (
      <Alert
        tone="success"
        announce
        title={contact ? "Message received" : "Check your inbox"}
      >
        {contact
          ? "Your message was submitted privately to the publication."
          : "If confirmation is needed, we’ll send a link to the address you entered."}
      </Alert>
    );
  return (
    <form className="grid max-w-lg gap-4" onSubmit={submit} method="post">
      {contact && (
        <Field id="contact-name" label="Name (optional)">
          <Input
            id="contact-name"
            name="name"
            autoComplete="name"
            maxLength={100}
          />
        </Field>
      )}
      <Field id="communication-email" label="Email address">
        <Input
          id="communication-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
        />
      </Field>
      {contact ? (
        <>
          <Field id="contact-kind" label="Message type">
            <Select id="contact-kind" name="kind">
              <option value="GENERAL">General inquiry</option>
              <option value="BUG">Bug report</option>
              <option value="SUPPORT">Support</option>
            </Select>
          </Field>
          <Field id="contact-subject" label="Subject">
            <Input
              id="contact-subject"
              name="subject"
              maxLength={160}
              required
            />
          </Field>
          <Field id="contact-message" label="Message">
            <Textarea
              id="contact-message"
              name="message"
              rows={7}
              maxLength={4000}
              required
            />
          </Field>
        </>
      ) : (
        <Choice name="consent" required>
          I agree to receive Blogsy newsletters by email.
        </Choice>
      )}
      <p className="ds-support">
        <Link href="/privacy" className="underline">
          Privacy policy
        </Link>
        {contact
          ? " · Share only the information needed for your message."
          : " · Unsubscribe at any time."}
      </p>
      {error && <Alert tone="error" announce title={error} />}
      <Button type="submit" className="w-fit" disabled={pending}>
        {pending ? "Sending…" : contact ? "Send message" : "Subscribe"}
      </Button>
    </form>
  );
}

export function NewsletterAction({ unsubscribe }: { unsubscribe: boolean }) {
  const [token, setToken] = useState<string>();
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.hash.slice(1));
      const value = params.get("token");
      if (value) setToken(value);
      if (window.location.hash)
        window.history.replaceState(null, "", window.location.pathname);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  async function act() {
    setPending(true);
    setError("");
    try {
      await accountRequest(
        "/newsletter/" + (unsubscribe ? "unsubscribe" : "confirm"),
        "POST",
        { token },
      );
      setResult(
        unsubscribe
          ? "You’re unsubscribed from the Blogsy newsletter."
          : "Your newsletter subscription is confirmed.",
      );
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="grid max-w-lg gap-4">
      <h1 className="ds-masthead">
        {unsubscribe
          ? "Unsubscribe from the newsletter"
          : "Confirm your subscription"}
      </h1>
      {result ? (
        <Alert tone="success" title={result} announce />
      ) : (
        <>
          <p className="ds-support">
            {token
              ? unsubscribe
                ? "Confirm to stop newsletter emails. This does not change your Blogsy account or notification preferences."
                : "Confirm to receive the Blogsy newsletter by email."
              : "Open the link from your newsletter email to continue."}
          </p>
          {error && <Alert tone="error" title={error} announce />}
          {token && (
            <Button
              className="w-fit"
              onClick={() => void act()}
              disabled={pending}
            >
              {pending
                ? "Working…"
                : unsubscribe
                  ? "Unsubscribe"
                  : "Confirm subscription"}
            </Button>
          )}
        </>
      )}
      <Link href="/newsletter" className="ds-label w-fit underline">
        Newsletter
      </Link>
    </div>
  );
}
