import { LandingExperience } from "@/components/landing/landing-experience";
import { hasLiveTraffic } from "@/lib/providers";

export const metadata = {
  title: "Hospito · The right hospital, the fastest way",
  description:
    "An intelligent emergency-response network for Mumbai that matches ambulances to hospitals that can actually treat the patient right now.",
};

export default function HomePage() {
  return <LandingExperience trafficAware={hasLiveTraffic()} />;
}
