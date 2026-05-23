import { HydrateClient } from "~/trpc/server";
import { FeedPage } from "./_components/feed-page";

export default function Home() {
  return (
    <HydrateClient>
      <FeedPage />
    </HydrateClient>
  );
}
