import { ExpenseDetailView } from "@/components/expense/ExpenseDetailView";

export default async function ExpensePage({
  params,
}: {
  params: Promise<{ groupId: string; expenseId: string }>;
}) {
  const { groupId, expenseId } = await params;
  return <ExpenseDetailView groupId={groupId} expenseId={expenseId} />;
}
