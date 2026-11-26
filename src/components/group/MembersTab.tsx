"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useSWRConfig } from "swr";
import { useI18n } from "@/i18n/I18nProvider";
import { api } from "@/lib/fetcher";
import { userLabel, type GroupDetail, type Me, type PublicUser } from "@/lib/types";
import { Avatar } from "../Avatar";

export function MembersTab({
  group,
  me,
  onChanged,
}: {
  group: GroupDetail;
  me: Me;
  onChanged: () => void;
}) {
  const { t, errorText } = useI18n();
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PublicUser[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
  const isCreator = group.createdById === me.id;
  const link = `${origin}/join/${group.inviteCode}`;

  useEffect(() => {
    if (!query.trim()) return;
    const timer = setTimeout(async () => {
      const r = await api<{ users: PublicUser[] }>(
        `/api/users?q=${encodeURIComponent(query)}&excludeGroup=${group.id}`,
      ).catch(() => ({ users: [] }));
      setResults(r.users);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, group.id]);

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      onChanged();
    } catch (err) {
      setError(errorText((err as { code?: string }).code));
    }
  }

  return (
    <div className="space-y-4">
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      <section className="card space-y-2">
        <h2 className="font-semibold">{t("inviteLink")}</h2>
        <div className="flex gap-2">
          <input
            className="input flex-1 text-sm"
            readOnly
            value={link}
            onFocus={(e) => e.target.select()}
          />
          <button
            className="btn-secondary"
            onClick={async () => {
              await navigator.clipboard.writeText(link);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? t("copied") : t("copy")}
          </button>
        </div>
        <p className="text-sm text-stone-500">
          {t("inviteCode")}:{" "}
          <span className="font-mono font-semibold tracking-wider text-stone-800">
            {group.inviteCode}
          </span>
          {isCreator && (
            <button
              className="ml-2 text-brand-600 underline"
              onClick={() => act(() => api(`/api/groups/${group.id}/invite`, { method: "POST" }))}
            >
              {t("regenerate")}
            </button>
          )}
        </p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">{t("addByUsername")}</h2>
        <input
          className="input"
          placeholder={t("searchPlaceholder")}
          autoCapitalize="none"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query.trim() && results.length > 0 && (
          <ul className="divide-y divide-stone-100">
            {results.map((u) => (
              <li key={u.id} className="flex items-center justify-between py-2">
                <span className="flex items-center gap-2">
                  <Avatar user={u} size={28} />
                  {userLabel(u)} <span className="text-xs text-stone-400">@{u.username}</span>
                </span>
                <button
                  className="btn-primary py-1.5"
                  onClick={() =>
                    act(async () => {
                      await api(`/api/groups/${group.id}/members`, {
                        method: "POST",
                        json: { username: u.username },
                      });
                      setQuery("");
                    })
                  }
                >
                  {t("add")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <ul className="divide-y divide-stone-100">
          {group.members.map((m) => (
            <li key={m.id} className="flex items-center justify-between py-2.5">
              <span className="flex items-center gap-2">
                <Avatar user={m} size={32} />
                <span>
                  {userLabel(m)} <span className="text-xs text-stone-400">@{m.username}</span>
                  {m.id === group.createdById && (
                    <span className="ml-1.5 rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">
                      {t("creator")}
                    </span>
                  )}
                </span>
              </span>
              {m.id === me.id ? (
                <button
                  className="btn-danger py-1.5 text-xs"
                  onClick={() =>
                    confirm(t("leaveConfirm")) &&
                    act(async () => {
                      await api(`/api/groups/${group.id}/members/${m.id}`, { method: "DELETE" });
                      mutate("/api/groups");
                      router.push("/");
                    })
                  }
                >
                  {t("leaveGroup")}
                </button>
              ) : (
                isCreator && (
                  <button
                    className="btn-ghost text-xs text-red-600"
                    onClick={() =>
                      confirm(t("removeConfirm", { name: userLabel(m) })) &&
                      act(() =>
                        api(`/api/groups/${group.id}/members/${m.id}`, { method: "DELETE" }),
                      )
                    }
                  >
                    {t("remove")}
                  </button>
                )
              )}
            </li>
          ))}
        </ul>
      </section>

      {isCreator && (
        <button
          className="btn-danger w-full"
          onClick={() =>
            confirm(t("deleteGroupConfirm")) &&
            act(async () => {
              await api(`/api/groups/${group.id}`, { method: "DELETE" });
              mutate("/api/groups");
              router.push("/");
            })
          }
        >
          {t("deleteGroup")}
        </button>
      )}
    </div>
  );
}
