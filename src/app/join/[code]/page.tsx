import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { JoinGroup } from "./JoinGroup";

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!(await auth())?.user) redirect(`/login?callbackUrl=${encodeURIComponent(`/join/${code}`)}`);
  return <JoinGroup code={code} />;
}
