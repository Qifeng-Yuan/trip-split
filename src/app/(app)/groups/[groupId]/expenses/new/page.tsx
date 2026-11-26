import { ExpenseForm } from "@/components/expense/ExpenseForm";

export default async function NewExpensePage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  return <ExpenseForm groupId={groupId} />;
}
