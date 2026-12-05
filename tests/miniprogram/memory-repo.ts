/** In-memory implementation of the mini program repo interface, for tests. */
type Doc = { _id: string; [k: string]: unknown };

export function createMemoryRepo() {
  const tables: Record<string, Map<string, Doc>> = {
    users: new Map(),
    groups: new Map(),
    expenses: new Map(),
    settlements: new Map(),
  };
  let seq = 0;
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
  const get = (t: string, id: string) => (tables[t].has(id) ? clone(tables[t].get(id)!) : null);
  const insert = (t: string, doc: object) => {
    const _id = `${t}_${++seq}`;
    tables[t].set(_id, clone({ ...doc, _id }));
    return _id;
  };
  const update = (t: string, id: string, patch: object) => {
    const cur = tables[t].get(id);
    if (!cur) throw new Error(`${t}/${id} not found`);
    tables[t].set(id, clone({ ...cur, ...patch }));
  };
  const where = (t: string, fn: (d: any) => boolean) =>
    [...tables[t].values()].filter(fn).map(clone);

  return {
    tables,
    getUser: async (id: string) => get("users", id),
    getUsers: async (ids: string[]) => where("users", (u) => ids.includes(u._id)),
    saveUser: async (u: Doc) => void tables.users.set(u._id, clone(u)),
    getGroup: async (id: string) => get("groups", id),
    getGroupByInviteCode: async (code: string) =>
      where("groups", (g) => g.inviteCode === code)[0] ?? null,
    groupsForUser: async (uid: string) => where("groups", (g) => g.memberIds.includes(uid)),
    insertGroup: async (g: object) => insert("groups", g),
    updateGroup: async (id: string, p: object) => update("groups", id, p),
    addMember: async (id: string, uid: string) => {
      const g = tables.groups.get(id)! as any;
      if (!g.memberIds.includes(uid)) g.memberIds.push(uid);
    },
    deleteGroup: async (id: string) => {
      for (const t of ["expenses", "settlements"])
        for (const [k, d] of tables[t]) if ((d as any).groupId === id) tables[t].delete(k);
      tables.groups.delete(id);
    },
    listExpenses: async (groupId: string) => where("expenses", (e) => e.groupId === groupId),
    getExpense: async (id: string) => get("expenses", id),
    insertExpense: async (e: object) => insert("expenses", e),
    insertExpenses: async (list: object[]) => list.map((e) => insert("expenses", e)),
    updateExpense: async (id: string, p: object) => update("expenses", id, p),
    deleteExpense: async (id: string) => void tables.expenses.delete(id),
    listSettlements: async (groupId: string) => where("settlements", (s) => s.groupId === groupId),
    getSettlement: async (id: string) => get("settlements", id),
    insertSettlement: async (s: object) => insert("settlements", s),
    updateSettlement: async (id: string, p: object) => update("settlements", id, p),
    pendingSettlementsFor: async (uid: string) =>
      where("settlements", (s) => s.status === "PENDING" && (s.to === uid || s.from === uid)),
  };
}
