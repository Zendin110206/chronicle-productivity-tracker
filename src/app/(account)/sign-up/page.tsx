import type { Metadata } from "next";
import { SignUp } from "@/features/account/sign-up";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return <SignUp />;
}
