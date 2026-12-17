import { LandingExperience } from "@/components/landing/landing-experience";

export const metadata = {
  title: "Hospito · The right hospital, the fastest way",
  description:
    "An intelligent emergency-response network for Mumbai that matches ambulances to hospitals that can actually treat the patient right now.",
};

export default function HomePage() {
  return <LandingExperience trafficAware={Boolean(process.env.TOMTOM_API_KEY)} />;
}
