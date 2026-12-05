const COLORS = ["#14b8a6", "#f59e0b", "#0ea5e9", "#f43f5e", "#8b5cf6", "#65a30d"];

Component({
  properties: {
    user: { type: Object, value: null },
    size: { type: Number, value: 64 },
  },
  data: { initial: "?", color: COLORS[0] },
  observers: {
    user(u) {
      const id = (u && u.id) || "?";
      const name = (u && u.nickname) || "";
      const sum = id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
      this.setData({
        initial: name ? name.slice(0, 1).toUpperCase() : "?",
        color: COLORS[sum % COLORS.length],
      });
    },
  },
});
