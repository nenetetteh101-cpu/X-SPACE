"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { GHANA_REGIONS, LISTING_CATEGORIES } from "@/lib/core/listing";
import { createListingAction } from "@/lib/server/landlord/actions";
import { FieldError, FormAlert } from "./field";
import { INITIAL_LANDLORD_STATE } from "./form-state";

const fieldClass =
  "mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const COUNTS = [1, 2, 3, 4, 5, 6, 7, 8];

export function ListingForm() {
  const [state, formAction, pending] = useActionState(
    createListingAction,
    INITIAL_LANDLORD_STATE,
  );

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormAlert message={state.error} />

      <label className="block text-sm">
        <span className="font-medium">Title</span>
        <Input
          name="title"
          placeholder="Modern 2-bedroom apartment with a balcony"
          className="mt-1"
          aria-invalid={Boolean(state.fieldErrors?.title)}
          required
        />
        <FieldError message={state.fieldErrors?.title} />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="font-medium">Category</span>
          <select
            name="category"
            defaultValue=""
            className={fieldClass}
            aria-invalid={Boolean(state.fieldErrors?.category)}
            required
          >
            <option value="" disabled>
              Choose a category
            </option>
            {LISTING_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <FieldError message={state.fieldErrors?.category} />
        </label>

        <label className="block text-sm">
          <span className="font-medium">Region</span>
          <select
            name="region"
            defaultValue=""
            className={fieldClass}
            aria-invalid={Boolean(state.fieldErrors?.region)}
            required
          >
            <option value="" disabled>
              Choose a region
            </option>
            {GHANA_REGIONS.map((region) => (
              <option key={region} value={region}>
                {region}
              </option>
            ))}
          </select>
          <FieldError message={state.fieldErrors?.region} />
        </label>
      </div>

      <label className="block text-sm">
        <span className="font-medium">Location</span>
        <Input
          name="location"
          placeholder="East Legon, Accra"
          className="mt-1"
          aria-invalid={Boolean(state.fieldErrors?.location)}
          required
        />
        <FieldError message={state.fieldErrors?.location} />
      </label>

      <label className="block text-sm">
        <span className="font-medium">Description</span>
        <textarea
          name="description"
          rows={4}
          placeholder="Describe the home, the neighbourhood and what is included."
          className={fieldClass}
          aria-invalid={Boolean(state.fieldErrors?.description)}
          required
        />
        <FieldError message={state.fieldErrors?.description} />
      </label>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm">
          <span className="font-medium">Monthly rent (GH₵)</span>
          <Input
            name="monthlyRent"
            inputMode="decimal"
            placeholder="1,500"
            className="mt-1"
            aria-invalid={Boolean(state.fieldErrors?.monthlyRent)}
            required
          />
          <FieldError message={state.fieldErrors?.monthlyRent} />
        </label>

        <label className="block text-sm">
          <span className="font-medium">Bedrooms</span>
          <select name="beds" defaultValue="1" className={fieldClass}>
            {COUNTS.map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
          <FieldError message={state.fieldErrors?.beds} />
        </label>

        <label className="block text-sm">
          <span className="font-medium">Bathrooms</span>
          <select name="baths" defaultValue="1" className={fieldClass}>
            {COUNTS.map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
          <FieldError message={state.fieldErrors?.baths} />
        </label>
      </div>

      <div className="rounded-xl border border-border/70 bg-muted/30 p-4">
        <p className="text-sm font-medium">Photo (optional)</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Paste a photo URL, or leave this blank and we will use a stock image.
        </p>
        <label className="mt-3 block text-sm">
          <span className="text-muted-foreground">Image URL</span>
          <Input
            name="imageUrl"
            type="url"
            placeholder="https://…"
            className="mt-1"
            aria-invalid={Boolean(state.fieldErrors?.imageUrl)}
          />
          <FieldError message={state.fieldErrors?.imageUrl} />
        </label>
        <label className="mt-3 block text-sm">
          <span className="text-muted-foreground">Image description</span>
          <Input
            name="imageAlt"
            placeholder="Sunny living room with a balcony"
            className="mt-1"
          />
        </label>
      </div>

      <button
        type="submit"
        disabled={pending}
        className={buttonVariants({ size: "lg", className: "w-full" })}
      >
        {pending ? "Publishing…" : "Publish this home"}
      </button>
    </form>
  );
}
