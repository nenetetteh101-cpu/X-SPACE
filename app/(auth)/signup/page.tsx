import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { getCurrentUser } from "@/lib/server/auth/context";

export const metadata: Metadata = {
  title: "Create account · X-Pace",
  description:
    "Create a verified X-Pace account to list or rent a home in Ghana.",
};

export default async function SignupPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return <AuthForm mode="signup" />;
}
