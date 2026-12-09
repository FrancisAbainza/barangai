"use client";

import WelcomeBanner from "@/components/home/welcome-banner";
import QuickActionTiles from "@/components/home/quick-action-tiles";
import MyActivityStrip from "@/components/home/my-activity-strip";
import LatestNewsSection from "@/components/home/latest-news-section";

export default function ResidentHome() {
  return (
    <div className="space-y-6">
      <WelcomeBanner />
      <QuickActionTiles />
      <MyActivityStrip />
      <LatestNewsSection />
    </div>
  );
}
