export interface SearchableFriend {
  name: string;
}

/** Chuan hoa chuoi tim kiem: bo dau, viet thuong, cat khoang trang. */
export const normalizeSearchText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

/** Loc ban be theo ten; tra ve nguyen danh sach khi tu khoa rong. */
export function filterFriendsByName<T extends SearchableFriend>(
  friends: T[],
  query: string
): T[] {
  const keyword = normalizeSearchText(query);

  if (!keyword) return friends;

  return friends.filter((friend) =>
    normalizeSearchText(friend.name).includes(keyword)
  );
}
