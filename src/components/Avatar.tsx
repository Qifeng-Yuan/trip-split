import type { PublicUser } from "@/lib/types";

const COLORS = [
  "bg-teal-500",
  "bg-amber-500",
  "bg-sky-500",
  "bg-rose-500",
  "bg-violet-500",
  "bg-lime-600",
];

export function Avatar({
  user,
  size = 32,
}: {
  user?: Pick<PublicUser, "username" | "avatarUrl" | "displayName">;
  size?: number;
}) {
  const name = user?.displayName || user?.username || "?";
  if (user?.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl}
        alt={name}
        width={size}
        height={size}
        className="shrink-0 rounded-full"
      />
    );
  }
  const color =
    COLORS[[...(user?.username ?? "?")].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${color}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
