import { Show } from "@clerk/nextjs";
import LandingPageHeader from "@/components/landing-page-header";
import { NotFoundMessage } from "@/components/not-found-message";

export default function NotFound() {
  return (
    <>
      <Show when="signed-out">
        <LandingPageHeader />
      </Show>
      <NotFoundMessage />
    </>
  );
}
