import { ChangeDetail } from "~/app/_components/change-detail";

/**
 * /changes/[id]
 * RSC shell — extracts the id from params (async in Next.js 15),
 * then hands off to the ChangeDetail client component which reads
 * the user's email from localStorage and makes the tRPC query.
 */
export default async function ChangePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ChangeDetail id={id} />;
}
