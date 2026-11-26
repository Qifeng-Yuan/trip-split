import { EditExpense } from "@/components/expense/EditExpense";

export default async function EditExpensePage({
  params,
}: {
  params: Promise<{ groupId: string; expenseId: string }>;
}) {
  const { groupId, expenseId } = await params;
  return <EditExpense groupId={groupId} expenseId={expenseId} />;
}
