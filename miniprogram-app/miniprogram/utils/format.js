function shortDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y === String(new Date().getFullYear()) ? `${m}/${d}` : `${y}/${m}/${d}`;
}

function dateRange(start, end) {
  if (start && end)
    return start === end ? shortDate(start) : `${shortDate(start)} – ${shortDate(end)}`;
  return shortDate(start || end);
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Display name for a member: nickname, or a short placeholder when not set yet. */
function nameOf(member, t) {
  if (!member) return "?";
  return member.nickname || `${t("unnamed")}${member.id.slice(-4)}`;
}

module.exports = { shortDate, dateRange, todayIso, nameOf };
