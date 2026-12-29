import { RiEyeLine, RiEyeOffLine } from "@remixicon/react";
import { useId, useState, type FormEvent } from "react";
import { useJournal } from "./journal-provider";
import { Button } from "./ui/button";
import { InputField } from "./ui/fields";

export default function Login({
  onSuccess,
}: {
  onSuccess?: () => Promise<void>;
}) {
  const {
    data: { configured, cloud },
    signIn,
  } = useJournal();
  const [visible, setVisible] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const passwordId = useId();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await signIn(new FormData(e.currentTarget));
      await onSuccess?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="card m-auto max-w-md" onSubmit={submit}>
      <div>
        <h1 className="text-headline-lg">Sign in to Sketchbook</h1>
        <p className="mt-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {onSuccess
            ? "Sign in to submit your drawing."
            : "Sign in to edit your past drawing prompts, tools, and uploaded images."}
        </p>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="font-medium">Email</span>
        <InputField
          type="email"
          name="email"
          autoComplete="username"
          placeholder="you@example.com"
          required
        />
      </label>
      <div>
        <label className="font-medium" htmlFor={passwordId}>
          Password
        </label>
        <div className="relative mt-1.5">
          <InputField
            className="pr-11"
            id={passwordId}
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            required
          />
          <Button
            variant="icon"
            className="absolute top-1/2 right-2 size-8 -translate-y-1/2"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible(!visible)}
          >
            {visible ? (
              <RiEyeOffLine size={18} aria-hidden="true" />
            ) : (
              <RiEyeLine size={18} aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>
      <Button
        variant="text"
        className="self-end"
        aria-expanded={forgot}
        onClick={() => setForgot(!forgot)}
      >
        Forgot password?
      </Button>
      {forgot && cloud && (
        <p>
          Manage the owner account in the Supabase dashboard under
          Authentication → Users.
        </p>
      )}
      {!cloud && (forgot || !configured) && (
        <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
          To {configured ? "reset the password" : "set up owner access"}, run{" "}
          <code>npm run owner -- your@email.com</code> in the project directory
          on the server. Use your own email address.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <Button variant="primary" type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
