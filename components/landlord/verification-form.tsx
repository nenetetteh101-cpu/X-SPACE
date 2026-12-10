"use client";

import { useActionState } from "react";
import { ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { verifyGhanaCardAction } from "@/lib/server/landlord/actions";
import { FieldError, FormAlert } from "./field";
import { INITIAL_LANDLORD_STATE } from "./form-state";

export function VerificationForm({ defaultName }: { defaultName: string }) {
  const [state, formAction, pending] = useActionState(
    verifyGhanaCardAction,
    INITIAL_LANDLORD_STATE,
  );

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormAlert message={state.error} />

      <label className="block text-sm">
        <span className="font-medium">Full name on the card</span>
        <Input
          name="fullName"
          defaultValue={defaultName}
          autoComplete="name"
          placeholder="Ama Mensah"
          className="mt-1"
          aria-invalid={Boolean(state.fieldErrors?.fullName)}
          required
        />
        <FieldError message={state.fieldErrors?.fullName} />
      </label>

      <label className="block text-sm">
        <span className="font-medium">Ghana Card number</span>
        <Input
          name="cardNumber"
          inputMode="text"
          autoCapitalize="characters"
          placeholder="GHA-123456789-0"
          className="mt-1 font-mono tracking-wide"
          aria-invalid={Boolean(state.fieldErrors?.cardNumber)}
          required
        />
        <FieldError message={state.fieldErrors?.cardNumber} />
        <span className="mt-1 block text-xs text-muted-foreground">
          Find it on the front of your Ghana Card, e.g. GHA-123456789-0.
        </span>
      </label>

      <p className="flex items-start gap-2 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>
          We store your number securely and only use it to confirm you own the
          home you list. Verification unlocks posting.
        </span>
      </p>

      <button
        type="submit"
        disabled={pending}
        className={buttonVariants({ size: "lg", className: "w-full" })}
      >
        {pending ? "Verifying…" : "Verify my Ghana Card"}
      </button>
    </form>
  );
}
