/** Shapes returned by the API, shared by client components. */
export type PublicUser = {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
};

export type GroupSummary = {
  id: string;
  destination: string;
  startDate: string | null;
  endDate: string | null;
  defaultCurrency: string;
  memberCount: number;
  expenseCount: number;
  pendingForMe: number;
};

export type GroupDetail = {
  id: string;
  destination: string;
  startDate: string | null;
  endDate: string | null;
  defaultCurrency: string;
  inviteCode: string;
  createdById: string;
  members: (PublicUser & { joinedAt: string })[];
};

export type ExpenseListItem = {
  id: string;
  groupId: string;
  title: string;
  amountMinor: number;
  currency: string;
  splitMode: "EQUAL" | "CUSTOM";
  paidById: string;
  createdById: string;
  spentAt: string;
  note: string | null;
  payer: PublicUser;
  shares: { userId: string; amountMinor: number; settled: boolean; pending: boolean }[];
  owedCount: number;
  settledCount: number;
};

export type ExpenseDetail = Omit<
  ExpenseListItem,
  "payer" | "shares" | "owedCount" | "settledCount"
> & {
  shares: {
    id: string;
    userId: string;
    amountMinor: number;
    settled: boolean;
    pending: boolean;
    isPayer: boolean;
    user: PublicUser;
  }[];
};

export type Settlement = {
  id: string;
  fromUserId: string;
  toUserId: string;
  currency: string;
  amountMinor: number;
  status: "PENDING" | "CONFIRMED" | "REJECTED" | "CANCELLED";
  createdAt: string;
};

export type Balances = {
  pairs: {
    counterpartId: string;
    currency: string;
    iOweMinor: number;
    theyOweMinor: number;
    netMinor: number;
  }[];
  memberNets: { userId: string; currency: string; netMinor: number }[];
  totals: { userId: string; currency: string; paidMinor: number; consumedMinor: number }[];
  pending: Settlement[];
  history: Settlement[];
};

export type Me = PublicUser & { hasPassword: boolean; hasGithub: boolean; email: string | null };

export const userLabel = (u: Pick<PublicUser, "displayName" | "username"> | undefined) =>
  u ? u.displayName || u.username : "?";
