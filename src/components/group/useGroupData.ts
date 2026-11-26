"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import type { Balances, ExpenseListItem, GroupDetail, Me } from "@/lib/types";

export function useMe() {
  return useSWR<{ user: Me }>("/api/me", fetcher).data?.user;
}

export function useGroup(groupId: string) {
  return useSWR<{ group: GroupDetail }>(`/api/groups/${groupId}`, fetcher);
}

export function useBalances(groupId: string) {
  return useSWR<Balances>(`/api/groups/${groupId}/balances`, fetcher);
}

export function useExpenses(groupId: string) {
  return useSWR<{ expenses: ExpenseListItem[] }>(`/api/groups/${groupId}/expenses`, fetcher);
}
