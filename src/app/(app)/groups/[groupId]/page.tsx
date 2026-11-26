import { GroupView, type Tab } from "@/components/group/GroupView";

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { groupId } = await params;
  const { tab } = await searchParams;
  const initialTab: Tab = tab === "expenses" || tab === "members" ? tab : "balances";
  return <GroupView groupId={groupId} initialTab={initialTab} />;
}
