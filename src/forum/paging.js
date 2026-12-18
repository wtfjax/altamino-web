// A group's native offsets are independent. Try an unseen group before
// fetching older posts from the groups that still have content.
export function nextBatch(pages) {
  const last = pages.at(-1);
  if (!last) return null;
  const groups = new Map(pages.map(page => [page.group, page]));
  for (let i = 1; i <= last.groups; i++) {
    const group = (last.group + i) % last.groups;
    const loaded = groups.get(group);
    if (!loaded) return { group, start: 0 };
    if (loaded.more) return { group, start: loaded.next };
  }
  return null;
}
