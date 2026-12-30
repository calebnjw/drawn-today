import { Button, InputField } from "@calebnjw/index";
import { RiEyeLine, RiEyeOffLine } from "@remixicon/react";
import Form from "next/form";
import { useActionState, useId, useState } from "react";
import { useJournal } from "./journal-provider";

export default function Login() {
  const { signIn } = useJournal();
  const [visible, setVisible] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const passwordId = useId();
  // A function action keeps credentials out of the URL and retains /api/login's POST flow.
  const [, submit, busy] = useActionState(async (_: void, form: FormData) => {
    setError("");
    try {
      await signIn(form);
    } catch (err) {
      setError((err as Error).message);
    }
  }, undefined);

  return (
    <Form
      className="index-card mx-auto max-w-md gap-6 sm:p-8"
      action={submit}
      onChange={() => setError("")}
    >
      <div>
        <h1 className="index-display text-[40px] leading-[1.1]">
          Sign in to Sketchbook
        </h1>
        <p className="mt-3 text-body-md text-on-surface-muted">
          Sign in to start today’s check-in, upload drawings, and edit past entries.
        </p>
      </div>
      <label className="flex flex-col">
        <span className="text-body-md font-medium">Email</span>
        <InputField
          type="email"
          name="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="username"
          placeholder="you@example.com"
          aria-invalid={!!error}
          required
        />
      </label>
      <div>
        <div className="flex items-center justify-between">
          <label className="text-body-md font-medium" htmlFor={passwordId}>
            Password
          </label>
          <Button
            variant="icon"
            className="-my-1 size-8"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible(!visible)}
          >
            {visible ? (
              <RiEyeOffLine size={16} aria-hidden="true" />
            ) : (
              <RiEyeLine size={16} aria-hidden="true" />
            )}
          </Button>
        </div>
        <InputField
          id={passwordId}
          name="password"
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          aria-invalid={!!error}
          required
        />
      </div>
      <Button
        variant="text"
        className="self-end"
        aria-expanded={forgot}
        onClick={() => setForgot(!forgot)}
      >
        Forgot password?
      </Button>
      {forgot && (
        <p className="text-body-md">
          Manage the owner account in the Supabase dashboard under
          Authentication → Users.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <Button variant="primary" type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </Form>
  );
}
