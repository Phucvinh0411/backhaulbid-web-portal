import { shortId } from "../../lib/format.js";

function normalizeSearchText(value) {
  return String(value ?? "").trim().toLocaleLowerCase("vi");
}

function foldVietnamese(value) {
  return normalizeSearchText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

/** Matches either exact Vietnamese lowercase substring or diacritic-folded substring. */
export function matchesSearchQuery(fields, query) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;
  const foldedQuery = foldVietnamese(normalizedQuery);
  return fields.some((field) => {
    if (field === null || field === undefined || field === "") return false;
    const text = normalizeSearchText(field);
    if (text.includes(normalizedQuery)) return true;
    return foldedQuery.length > 0 && foldVietnamese(text).includes(foldedQuery);
  });
}

/** Builds a lookup map of accountId -> readable company/person label from admin account records. */
export function buildAccountLabelMap(accounts) {
  const map = {};
  if (!Array.isArray(accounts)) return map;
  for (const account of accounts) {
    if (!account?.id) continue;
    const personName = account.displayName || account.fullName;
    const label =
      account.companyName && personName && account.companyName !== personName
        ? `${personName} · ${account.companyName}`
        : account.companyName || personName || account.phone || account.email;
    map[String(account.id)] = label || `Tài khoản #${shortId(account.id)}`;
  }
  return map;
}

/** Fetches every page sequentially/in parallel so search filters operate across all records rather than one page. */
export async function fetchAllPages({
  fetchPage,
  firstPage = 1,
  pageSize = 100,
  extractItems,
  extractMeta,
  maxPages = 50,
}) {
  const firstResponse = await fetchPage(firstPage, pageSize);
  const firstItems = extractItems(firstResponse);
  const meta = extractMeta(firstResponse);
  const totalItems = Number.isFinite(Number(meta?.totalItems)) ? Number(meta.totalItems) : firstItems.length;
  const totalPages = Math.min(
    maxPages,
    Math.max(1, Number.isFinite(Number(meta?.totalPages)) && Number(meta.totalPages) > 0 ? Number(meta.totalPages) : 1),
  );

  if (totalPages <= 1) {
    return { items: firstItems, totalItems };
  }

  const remainingPageNumbers = [];
  for (let offset = 1; offset < totalPages; offset += 1) {
    remainingPageNumbers.push(firstPage + offset);
  }
  const restResponses = await Promise.all(
    remainingPageNumbers.map((pageNumber) => fetchPage(pageNumber, pageSize)),
  );
  const allItems = [...firstItems];
  for (const response of restResponses) {
    allItems.push(...extractItems(response));
  }
  return { items: allItems, totalItems };
}

/** Filters admin user records by search query, role, and account status (ACTIVE/INACTIVE/BLOCKED). */
export function filterAdminUsers(
  users,
  { searchQuery = "", filterType = "all", filterStatus = "all" } = {},
) {
  const list = Array.isArray(users) ? users : [];
  return list.filter((user) => {
    const matchesType = filterType === "all" || user?.role === filterType;
    const matchesStatus =
      filterStatus === "all" ||
      String(user?.status || "").toUpperCase() === filterStatus;
    if (!matchesType || !matchesStatus) return false;
    return matchesSearchQuery(
      [
        user?.displayName,
        user?.companyName,
        user?.email,
        user?.phone,
        user?.id,
        shortId(user?.id),
      ],
      searchQuery,
    );
  });
}

/** Filters withdrawal requests by bank holder, resolved account/company label, bank, account number, or ID. */
export function filterAdminWithdrawals(withdrawals, searchQuery = "", accountLabels = {}) {
  const list = Array.isArray(withdrawals) ? withdrawals : [];
  if (!String(searchQuery || "").trim()) return list;
  return list.filter((item) => {
    const resolvedAccountLabel = item?.accountId ? accountLabels[String(item.accountId)] : "";
    return matchesSearchQuery(
      [
        item?.accountHolderName,
        resolvedAccountLabel,
        item?.maskedBankAccountNumber,
        item?.bankName,
        item?.id,
        shortId(item?.id),
      ],
      searchQuery,
    );
  });
}

/** Filters business verification requests by company name, email, tax code, phone, representative, or ID. */
export function filterBusinessVerifications(rows, searchQuery = "") {
  const list = Array.isArray(rows) ? rows : [];
  if (!String(searchQuery || "").trim()) return list;
  return list.filter((row) =>
    matchesSearchQuery(
      [
        row?.companyName,
        row?.contactEmail,
        row?.contactPhone,
        row?.taxCode,
        row?.legalRepresentative,
        row?.ekycRepresentativeName,
        row?.id,
        shortId(row?.id),
      ],
      searchQuery,
    ),
  );
}

const FLEET_HEADINGS = {
  PENDING: "Hồ sơ chờ duyệt",
  VERIFIED: "Hồ sơ đã duyệt",
  REJECTED: "Hồ sơ bị từ chối",
  INACTIVE: "Hồ sơ vô hiệu hóa",
  ALL: "Tất cả hồ sơ",
};

/** Returns the dynamic Vietnamese section title matching the selected fleet verification status. */
export function getFleetReviewHeading(status) {
  return FLEET_HEADINGS[status] || "Tất cả hồ sơ";
}
