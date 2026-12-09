import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { getCurrentUser } from "@/lib/server/auth/context";

export const metadata: Metadata = {
  title: "Log in · X-Pace",
  description: "Log in to X-Pace to manage your listings and rentals.",
};

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return <AuthForm mode="login" />;
}
