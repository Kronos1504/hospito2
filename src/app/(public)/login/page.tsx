import { LoginExperience } from "@/components/auth/login-experience";

export const metadata = {
  title: "Sign in · Hospito",
  description:
    "Public, hospital and administrator access to Mumbai's emergency-response network. Hospital teams report capacity; administrators monitor operations; the public can see the network read-only.",
};

export default function LoginPage() {
  return <LoginExperience />;
}
