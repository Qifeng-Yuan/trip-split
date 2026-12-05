/**
 * Cloud database implementation of the storage interface used by handlers.js.
 * Collections: users, groups, expenses, settlements (create them in the 云开发 console;
 * permission "仅创建者可读写" or stricter — clients never touch them directly).
 */
const PAGE = 100;

function createRepo(db) {
  const _ = db.command;
  const col = (name) => db.collection(name);

  async function getDoc(name, id) {
    try {
      const { data } = await col(name).doc(id).get();
      return data || null;
    } catch (err) {
      // doc().get() throws when the document doesn't exist.
      if (String(err && (err.errMsg || err.message)).includes("not exist")) return null;
      if (err && err.errCode === -502001) return null;
      throw err;
    }
  }

  /** Fetch every matching document, paging past the per-query limit. */
  async function all(name, where) {
    const out = [];
    for (let skip = 0; ; skip += PAGE) {
      const { data } = await col(name).where(where).skip(skip).limit(PAGE).get();
      out.push(...data);
      if (data.length < PAGE) return out;
    }
  }

  const strip = (doc) => {
    const { _id, ...rest } = doc;
    return rest;
  };

  return {
    getUser: (id) => getDoc("users", id),
    async getUsers(ids) {
      if (ids.length === 0) return [];
      return all("users", { _id: _.in(ids) });
    },
    async saveUser(user) {
      await col("users")
        .doc(user._id)
        .set({ data: strip(user) });
    },

    getGroup: (id) => getDoc("groups", id),
    async getGroupByInviteCode(code) {
      const { data } = await col("groups").where({ inviteCode: code }).limit(1).get();
      return data[0] || null;
    },
    groupsForUser: (uid) => all("groups", { memberIds: uid }),
    async insertGroup(g) {
      const { _id } = await col("groups").add({ data: g });
      return _id;
    },
    async updateGroup(id, patch) {
      await col("groups").doc(id).update({ data: patch });
    },
    async addMember(id, uid) {
      await col("groups")
        .doc(id)
        .update({ data: { memberIds: _.addToSet(uid) } });
    },
    async deleteGroup(id) {
      await col("expenses").where({ groupId: id }).remove();
      await col("settlements").where({ groupId: id }).remove();
      await col("groups").doc(id).remove();
    },

    listExpenses: (groupId) => all("expenses", { groupId }),
    getExpense: (id) => getDoc("expenses", id),
    async insertExpense(e) {
      const { _id } = await col("expenses").add({ data: e });
      return _id;
    },
    async insertExpenses(list) {
      const ids = [];
      for (const e of list) ids.push((await col("expenses").add({ data: e }))._id);
      return ids;
    },
    async updateExpense(id, patch) {
      // `set`-style replacement of nested arrays is safest via update with the full array.
      await col("expenses").doc(id).update({ data: patch });
    },
    async deleteExpense(id) {
      await col("expenses").doc(id).remove();
    },

    listSettlements: (groupId) => all("settlements", { groupId }),
    getSettlement: (id) => getDoc("settlements", id),
    async insertSettlement(s) {
      const { _id } = await col("settlements").add({ data: s });
      return _id;
    },
    async updateSettlement(id, patch) {
      await col("settlements").doc(id).update({ data: patch });
    },
    pendingSettlementsFor: (uid) =>
      all("settlements", _.and([{ status: "PENDING" }, _.or([{ to: uid }, { from: uid }])])),
  };
}

module.exports = { createRepo };
