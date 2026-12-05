/**
 * Business logic for the mini program backend. Mirrors src/server/* of the web app.
 *
 * Every handler receives the caller's openid (from WeChat, trustworthy) and a payload.
 * Storage goes through `repo` (see repo.js for the cloud database implementation and
 * tests/miniprogram/memory-repo.ts for the in-memory one used in tests).
 */
const {
  CURRENCY_CODES,
  splitEqually,
  validateCustomSplit,
  pairBalancesFor,
  memberNets,
  spendTotals,
  parseOcrText,
} = require("./shared");

class AppError extends Error {
  constructor(code, extra) {
    super(code);
    this.code = code;
    this.extra = extra || {};
  }
}

const MAX_BATCH = 50;

// ---------- validation helpers ----------
function str(v, { min = 0, max = 100, field = "value" } = {}) {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length < min || s.length > max) throw new AppError("invalid_input", { field });
  return s;
}
function optDate(v, field) {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v))
    throw new AppError("invalid_input", { field });
  return v;
}
function currency(v, field = "currency") {
  if (!CURRENCY_CODES.includes(v)) throw new AppError("invalid_input", { field });
  return v;
}
function positiveInt(v, field) {
  if (!Number.isInteger(v) || v <= 0 || v > 2000000000)
    throw new AppError("invalid_input", { field });
  return v;
}

function createHandlers(repo, deps = {}) {
  const now = deps.now || (() => new Date().toISOString());
  const randomCode =
    deps.randomCode ||
    (() => {
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let s = "";
      for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
      return s;
    });

  // ---------- shared helpers ----------
  async function ensureUser(openid) {
    let user = await repo.getUser(openid);
    if (!user) {
      user = { _id: openid, nickname: "", avatarUrl: "", createdAt: now() };
      await repo.saveUser(user);
    }
    return user;
  }

  async function memberGroup(groupId, openid) {
    const group = groupId ? await repo.getGroup(groupId) : null;
    if (!group || !group.memberIds.includes(openid)) throw new AppError("group_not_found");
    return group;
  }

  function publicUser(u, id) {
    return u
      ? { id: u._id, nickname: u.nickname || "", avatarUrl: u.avatarUrl || "" }
      : { id, nickname: "", avatarUrl: "" };
  }

  async function membersOf(group) {
    const users = await repo.getUsers(group.memberIds);
    const byId = new Map(users.map((u) => [u._id, u]));
    return group.memberIds.map((id) => publicUser(byId.get(id), id));
  }

  /** A share is pending while a claim covers it and it isn't settled yet. */
  const isPending = (s) => Boolean(s.settlementId) && !s.settledAt;

  function shareRows(expenses) {
    const rows = [];
    for (const e of expenses) {
      for (const s of e.shares) {
        rows.push({
          shareId: `${e._id}|${s.userId}`,
          debtorId: s.userId,
          creditorId: e.paidBy,
          currency: e.currency,
          amountMinor: s.amountMinor,
          settled: Boolean(s.settledAt),
          pendingSettlementId: isPending(s) ? s.settlementId : null,
        });
      }
    }
    return rows;
  }

  /** Apply `patch(share)` to the given shareIds ("expenseId|userId"), one update per expense. */
  async function patchShares(shareIds, patch) {
    const byExpense = new Map();
    for (const id of shareIds) {
      const [expenseId, userId] = id.split("|");
      if (!byExpense.has(expenseId)) byExpense.set(expenseId, new Set());
      byExpense.get(expenseId).add(userId);
    }
    for (const [expenseId, userIds] of byExpense) {
      const e = await repo.getExpense(expenseId);
      if (!e) continue;
      const shares = e.shares.map((s) => (userIds.has(s.userId) ? { ...s, ...patch(s) } : s));
      await repo.updateExpense(expenseId, { shares });
    }
  }

  function buildShares(members, input) {
    if (!members.has(input.paidBy)) throw new AppError("payer_not_member");
    let shares;
    if (input.splitMode === "EQUAL") {
      const ids = Array.isArray(input.participantIds) ? input.participantIds : [];
      if (ids.length === 0) throw new AppError("no_participants");
      shares = splitEqually(input.amountMinor, ids);
    } else if (input.splitMode === "CUSTOM") {
      shares = (Array.isArray(input.shares) ? input.shares : [])
        .map((s) => ({ userId: String(s.userId), amountMinor: s.amountMinor }))
        .filter((s) => s.amountMinor !== 0);
      const err = validateCustomSplit(input.amountMinor, shares);
      if (err) throw new AppError(err.toLowerCase());
    } else {
      throw new AppError("invalid_input", { field: "splitMode" });
    }
    if (shares.some((s) => !members.has(s.userId))) throw new AppError("participant_not_member");
    return shares.map((s) => ({ ...s, settledAt: null, settledBy: null, settlementId: null }));
  }

  function parseExpenseInput(raw) {
    const p = raw || {};
    return {
      title: str(p.title, { min: 1, max: 100, field: "title" }),
      amountMinor: positiveInt(p.amountMinor, "amountMinor"),
      currency: currency(p.currency),
      paidBy: str(p.paidBy, { min: 1, max: 100, field: "paidBy" }),
      spentAt: optDate(p.spentAt, "spentAt") || now().slice(0, 10),
      note: p.note ? str(p.note, { max: 500, field: "note" }) : "",
      splitMode: p.splitMode,
      participantIds: p.participantIds,
      shares: p.shares,
    };
  }

  function expenseDoc(groupId, openid, input, shares) {
    return {
      groupId,
      title: input.title,
      amountMinor: input.amountMinor,
      currency: input.currency,
      splitMode: input.splitMode,
      paidBy: input.paidBy,
      createdBy: openid,
      spentAt: input.spentAt,
      note: input.note,
      shares,
      createdAt: now(),
      updatedAt: now(),
    };
  }

  function presentExpense(e) {
    const owed = e.shares.filter((s) => s.userId !== e.paidBy && s.amountMinor > 0);
    return {
      id: e._id,
      groupId: e.groupId,
      title: e.title,
      amountMinor: e.amountMinor,
      currency: e.currency,
      splitMode: e.splitMode,
      paidBy: e.paidBy,
      createdBy: e.createdBy,
      spentAt: e.spentAt,
      note: e.note || "",
      shares: e.shares.map((s) => ({
        userId: s.userId,
        amountMinor: s.amountMinor,
        settled: Boolean(s.settledAt),
        pending: isPending(s),
        isPayer: s.userId === e.paidBy,
      })),
      owedCount: owed.length,
      settledCount: owed.filter((s) => s.settledAt).length,
    };
  }

  const locked = (e) =>
    e.shares.some((s) => s.userId !== e.paidBy && (s.settledAt || s.settlementId));

  async function loadOwnedExpense(expenseId, openid) {
    const e = expenseId ? await repo.getExpense(expenseId) : null;
    if (!e) throw new AppError("expense_not_found");
    await memberGroup(e.groupId, openid);
    if (e.createdBy !== openid) throw new AppError("only_publisher");
    return e;
  }

  async function hasOpenBalance(groupId, userId) {
    const expenses = await repo.listExpenses(groupId);
    return expenses.some((e) =>
      e.shares.some(
        (s) =>
          s.userId !== e.paidBy &&
          !s.settledAt &&
          s.amountMinor > 0 &&
          (s.userId === userId || e.paidBy === userId),
      ),
    );
  }

  // ---------- handlers ----------
  return {
    async login(openid) {
      const user = await ensureUser(openid);
      return { user: publicUser(user), needsProfile: !user.nickname };
    },

    async updateProfile(openid, p) {
      const user = await ensureUser(openid);
      const nickname = str(p && p.nickname, { min: 1, max: 20, field: "nickname" });
      const avatarUrl =
        p && typeof p.avatarUrl === "string" ? p.avatarUrl.slice(0, 500) : user.avatarUrl;
      await repo.saveUser({ ...user, nickname, avatarUrl });
      return { user: publicUser({ ...user, nickname, avatarUrl }) };
    },

    async listGroups(openid) {
      const [groups, pending] = await Promise.all([
        repo.groupsForUser(openid),
        repo.pendingSettlementsFor(openid),
      ]);
      groups.sort((a, b) => (b.startDate || b.createdAt).localeCompare(a.startDate || a.createdAt));
      return {
        groups: groups.map((g) => ({
          id: g._id,
          destination: g.destination,
          startDate: g.startDate,
          endDate: g.endDate,
          defaultCurrency: g.defaultCurrency,
          memberCount: g.memberIds.length,
          pendingForMe: pending.filter((s) => s.groupId === g._id && s.to === openid).length,
        })),
      };
    },

    async createGroup(openid, p) {
      await ensureUser(openid);
      const startDate = optDate(p && p.startDate, "startDate");
      const endDate = optDate(p && p.endDate, "endDate");
      if (startDate && endDate && startDate > endDate) throw new AppError("invalid_dates");
      const group = {
        destination: str(p && p.destination, { min: 1, max: 80, field: "destination" }),
        startDate,
        endDate,
        defaultCurrency: currency((p && p.defaultCurrency) || "CNY", "defaultCurrency"),
        inviteCode: randomCode(),
        createdBy: openid,
        memberIds: [openid],
        createdAt: now(),
      };
      const id = await repo.insertGroup(group);
      return { groupId: id };
    },

    async getGroup(openid, p) {
      const g = await memberGroup(p && p.groupId, openid);
      return {
        group: {
          id: g._id,
          destination: g.destination,
          startDate: g.startDate,
          endDate: g.endDate,
          defaultCurrency: g.defaultCurrency,
          inviteCode: g.inviteCode,
          createdBy: g.createdBy,
          members: await membersOf(g),
        },
      };
    },

    /** Any member may edit the title (destination / dates) and default currency. */
    async updateGroup(openid, p) {
      const g = await memberGroup(p && p.groupId, openid);
      const patch = {};
      if (p.destination !== undefined)
        patch.destination = str(p.destination, { min: 1, max: 80, field: "destination" });
      if (p.startDate !== undefined) patch.startDate = optDate(p.startDate, "startDate");
      if (p.endDate !== undefined) patch.endDate = optDate(p.endDate, "endDate");
      if (p.defaultCurrency !== undefined)
        patch.defaultCurrency = currency(p.defaultCurrency, "defaultCurrency");
      const start = patch.startDate !== undefined ? patch.startDate : g.startDate;
      const end = patch.endDate !== undefined ? patch.endDate : g.endDate;
      if (start && end && start > end) throw new AppError("invalid_dates");
      await repo.updateGroup(g._id, patch);
      return {};
    },

    async deleteGroup(openid, p) {
      const g = await memberGroup(p && p.groupId, openid);
      if (g.createdBy !== openid) throw new AppError("only_creator");
      await repo.deleteGroup(g._id);
      return {};
    },

    async joinGroup(openid, p) {
      await ensureUser(openid);
      const code = str(p && p.code, { min: 1, max: 20, field: "code" }).toUpperCase();
      const g = await repo.getGroupByInviteCode(code);
      if (!g) throw new AppError("invite_invalid");
      if (!g.memberIds.includes(openid)) await repo.addMember(g._id, openid);
      return { groupId: g._id };
    },

    async regenerateInvite(openid, p) {
      const g = await memberGroup(p && p.groupId, openid);
      if (g.createdBy !== openid) throw new AppError("only_creator");
      const inviteCode = randomCode();
      await repo.updateGroup(g._id, { inviteCode });
      return { inviteCode };
    },

    /** Leave (own id) or remove a member (creator only). Balances must be settled first. */
    async removeMember(openid, p) {
      const g = await memberGroup(p && p.groupId, openid);
      const target = (p && p.userId) || openid;
      if (target !== openid && g.createdBy !== openid) throw new AppError("only_creator");
      if (!g.memberIds.includes(target)) throw new AppError("user_not_found");
      if (await hasOpenBalance(g._id, target)) throw new AppError("member_has_balance");
      const remaining = g.memberIds.filter((id) => id !== target);
      if (remaining.length === 0) {
        await repo.deleteGroup(g._id);
        return { deleted: true };
      }
      await repo.updateGroup(g._id, {
        memberIds: remaining,
        ...(g.createdBy === target ? { createdBy: remaining[0] } : {}),
      });
      return {};
    },

    async listExpenses(openid, p) {
      const g = await memberGroup(p && p.groupId, openid);
      const expenses = await repo.listExpenses(g._id);
      expenses.sort(
        (a, b) => b.spentAt.localeCompare(a.spentAt) || b.createdAt.localeCompare(a.createdAt),
      );
      return { expenses: expenses.map(presentExpense) };
    },

    async getExpense(openid, p) {
      const e = p && p.expenseId ? await repo.getExpense(p.expenseId) : null;
      if (!e) throw new AppError("expense_not_found");
      await memberGroup(e.groupId, openid);
      return { expense: presentExpense(e) };
    },

    async createExpense(openid, p) {
      const g = await memberGroup(p && p.groupId, openid);
      const input = parseExpenseInput(p && p.expense);
      const shares = buildShares(new Set(g.memberIds), input);
      const id = await repo.insertExpense(expenseDoc(g._id, openid, input, shares));
      return { expenseId: id };
    },

    /** All-or-nothing: every row is validated before anything is written. */
    async createExpensesBatch(openid, p) {
      const g = await memberGroup(p && p.groupId, openid);
      const list = p && Array.isArray(p.expenses) ? p.expenses : [];
      if (list.length === 0 || list.length > MAX_BATCH)
        throw new AppError("invalid_input", { field: "expenses" });
      const members = new Set(g.memberIds);
      const docs = list.map((raw, row) => {
        try {
          const input = parseExpenseInput(raw);
          return expenseDoc(g._id, openid, input, buildShares(members, input));
        } catch (err) {
          if (err instanceof AppError) throw new AppError(err.code, { ...err.extra, row });
          throw err;
        }
      });
      const ids = await repo.insertExpenses(docs);
      return { count: ids.length };
    },

    async updateExpense(openid, p) {
      const e = await loadOwnedExpense(p && p.expenseId, openid);
      if (locked(e)) throw new AppError("expense_locked");
      const g = await repo.getGroup(e.groupId);
      const input = parseExpenseInput(p.expense);
      const shares = buildShares(new Set(g.memberIds), input);
      const { createdAt, createdBy } = e;
      const doc = expenseDoc(e.groupId, createdBy, input, shares);
      await repo.updateExpense(e._id, { ...doc, createdAt, updatedAt: now() });
      return {};
    },

    async deleteExpense(openid, p) {
      const e = await loadOwnedExpense(p && p.expenseId, openid);
      if (locked(e)) throw new AppError("expense_locked");
      await repo.deleteExpense(e._id);
      return {};
    },

    /** Tick / untick owed shares — one participant (`userId`) or the whole expense. */
    async settleShare(openid, p) {
      const e = p && p.expenseId ? await repo.getExpense(p.expenseId) : null;
      if (!e) throw new AppError("expense_not_found");
      await memberGroup(e.groupId, openid);
      if (openid !== e.createdBy && openid !== e.paidBy)
        throw new AppError("only_publisher_or_payer");
      const target = p.userId;
      if (target === e.paidBy) throw new AppError("payer_share");
      const settled = Boolean(p.settled);
      const candidates = e.shares.filter(
        (s) => s.userId !== e.paidBy && (!target || s.userId === target),
      );
      if (target && candidates.length === 0) throw new AppError("share_not_found");
      if (target && candidates.some(isPending)) throw new AppError("share_pending");
      const ids = new Set(candidates.filter((s) => !isPending(s)).map((s) => s.userId));
      let updated = 0;
      const shares = e.shares.map((s) => {
        if (!ids.has(s.userId)) return s;
        updated++;
        if (settled) return s.settledAt ? s : { ...s, settledAt: now(), settledBy: openid };
        return { ...s, settledAt: null, settledBy: null, settlementId: null };
      });
      await repo.updateExpense(e._id, { shares });
      return { updated };
    },

    async balances(openid, p) {
      const g = await memberGroup(p && p.groupId, openid);
      const [expenses, settlements] = await Promise.all([
        repo.listExpenses(g._id),
        repo.listSettlements(g._id),
      ]);
      const rows = shareRows(expenses);
      const visible = settlements
        .filter((s) => s.status !== "CANCELLED")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((s) => ({
          id: s._id,
          from: s.from,
          to: s.to,
          currency: s.currency,
          amountMinor: s.amountMinor,
          status: s.status,
          createdAt: s.createdAt,
        }));
      return {
        pairs: pairBalancesFor(openid, rows).map((x) => ({
          counterpartId: x.counterpartId,
          currency: x.currency,
          iOweMinor: x.iOweMinor,
          theyOweMinor: x.theyOweMinor,
          netMinor: x.netMinor,
        })),
        memberNets: memberNets(rows),
        totals: spendTotals(
          expenses.map((e) => ({
            paidById: e.paidBy,
            currency: e.currency,
            amountMinor: e.amountMinor,
          })),
          rows.map((r) => ({
            userId: r.debtorId,
            currency: r.currency,
            amountMinor: r.amountMinor,
          })),
        ),
        pending: visible.filter((s) => s.status === "PENDING"),
        history: visible.filter((s) => s.status !== "PENDING").slice(0, 20),
      };
    },

    /**
     * Settle everything open between me and `counterpartId` in one currency.
     * I owe → PENDING claim the counterpart confirms. I'm owed (or it nets to 0) → settled now.
     */
    async createSettlement(openid, p) {
      const g = await memberGroup(p && p.groupId, openid);
      const counterpartId = p.counterpartId;
      const cur = currency(p.currency);
      if (!counterpartId || counterpartId === openid) throw new AppError("self_settlement");
      const pair = pairBalancesFor(openid, shareRows(await repo.listExpenses(g._id))).find(
        (x) => x.counterpartId === counterpartId && x.currency === cur,
      );
      if (!pair || pair.shareIds.length === 0) throw new AppError("nothing_to_settle");
      const iOwe = pair.netMinor < 0;
      const ts = now();
      const id = await repo.insertSettlement({
        groupId: g._id,
        from: iOwe ? openid : counterpartId,
        to: iOwe ? counterpartId : openid,
        currency: cur,
        amountMinor: Math.abs(pair.netMinor),
        status: iOwe ? "PENDING" : "CONFIRMED",
        shareIds: pair.shareIds,
        createdAt: ts,
        resolvedAt: iOwe ? null : ts,
      });
      await patchShares(pair.shareIds, (s) =>
        s.settledAt || s.settlementId
          ? {}
          : iOwe
            ? { settlementId: id }
            : { settlementId: id, settledAt: ts, settledBy: openid },
      );
      return { settlementId: id, status: iOwe ? "PENDING" : "CONFIRMED" };
    },

    async resolveSettlement(openid, p) {
      const s = p && p.settlementId ? await repo.getSettlement(p.settlementId) : null;
      if (!s) throw new AppError("settlement_not_found");
      await memberGroup(s.groupId, openid);
      if (s.status !== "PENDING") throw new AppError("settlement_not_pending");
      const action = p.action;
      if (!["confirm", "reject", "cancel"].includes(action))
        throw new AppError("invalid_input", { field: "action" });
      if (action === "cancel" ? s.from !== openid : s.to !== openid)
        throw new AppError("not_allowed");
      const ts = now();
      const status =
        action === "confirm" ? "CONFIRMED" : action === "reject" ? "REJECTED" : "CANCELLED";
      await repo.updateSettlement(s._id, { status, resolvedAt: ts });
      await patchShares(s.shareIds, (share) =>
        share.settlementId !== s._id
          ? {}
          : action === "confirm"
            ? { settledAt: ts, settledBy: openid }
            : { settlementId: null },
      );
      return { groupId: s.groupId };
    },

    /** OCR a receipt / payment screenshot uploaded to cloud storage. */
    async ocr(openid, p) {
      const fileID = str(p && p.fileID, { min: 1, max: 500, field: "fileID" });
      if (!deps.ocr) throw new AppError("ocr_unavailable");
      let text;
      try {
        text = await deps.ocr(fileID);
      } catch (err) {
        console.error("ocr failed", err);
        throw new AppError("ocr_failed");
      }
      return { suggestion: parseOcrText(text || ""), text: text || "" };
    },
  };
}

module.exports = { createHandlers, AppError, MAX_BATCH };
