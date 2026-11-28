import { BatchExpenseForm } from "@/components/expense/BatchExpenseForm";

export default async function BatchExpensePage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  return <BatchExpenseForm groupId={groupId} />;
}
