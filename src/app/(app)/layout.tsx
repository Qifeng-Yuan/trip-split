import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Header } from "@/components/Header";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return (
    <>
      <Header user={session.user} />
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-4">{children}</main>
    </>
  );
}
