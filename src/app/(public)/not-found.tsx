import { NotFoundMessage } from "@/components/not-found-message";

// The layout of these pages already has the header, which src/app/not-found.tsx adds itself.
export default function PublicNotFound() {
  return <NotFoundMessage />;
}
