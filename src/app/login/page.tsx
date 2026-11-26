import { redirect } from "next/navigation";
import { auth, githubEnabled } from "@/auth";
import { LoginForm } from "./LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  const safeCallback = callbackUrl?.startsWith("/") ? callbackUrl : "/";
  if ((await auth())?.user) redirect(safeCallback);
  return <LoginForm githubEnabled={githubEnabled} callbackUrl={safeCallback} />;
}
