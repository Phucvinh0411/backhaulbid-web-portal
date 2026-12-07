export const MIN_WALLET_AMOUNT = 10_000;

const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

/** Formats integer digit strings with Vietnamese thousand separators while preserving decimal input for validation. */
export function formatWalletInput(value) {
  const raw = String(value ?? "");
  if (!raw) return "";
  if (/^\d+$/.test(raw)) {
    return new Intl.NumberFormat("vi-VN").format(Number(raw));
  }
  return raw;
}

/** Parses input while distinguishing Vietnamese thousand dots from user-entered decimal separators. */
export function parseWalletAmountInput(rawInput, previousValue = "") {
  const raw = String(rawInput ?? "").trim().replace(/\s+/g, "");
  if (!raw) return "";

  if (raw.includes(",")) {
    return raw.replace(/,/g, ".").replace(/[^\d.]/g, "");
  }

  if (raw.includes(".")) {
    const prevFormatted = formatWalletInput(previousValue);
    const rawDotCount = (raw.match(/\./g) || []).length;
    const prevDotCount = (prevFormatted.match(/\./g) || []).length;
    const isGroupedInteger = /^\d{1,3}(\.\d{3})+$/.test(raw);
    if (isGroupedInteger || (prevDotCount > 0 && rawDotCount <= prevDotCount && /^\d+$/.test(String(previousValue ?? "")))) {
      return raw.replace(/\D/g, "");
    }
    return raw.replace(/[^\d.]/g, "");
  }

  return raw.replace(/\D/g, "");
}

/** Validates wallet top-up and withdrawal requests before calling the API. */
export function validateWalletAction({
  actionType,
  amountRaw,
  availableBalance,
  bankName,
  bankAccountNumber,
  accountHolderName,
}) {
  const isDeposit = actionType === "deposit";
  const actionLabel = isDeposit ? "Số tiền nạp" : "Số tiền rút";
  const trimmedAmount = String(amountRaw ?? "").trim();

  if (!trimmedAmount) {
    return {
      valid: false,
      field: "amount",
      message: `Vui lòng nhập ${actionLabel.toLowerCase()}.`,
    };
  }

  const amount = Number(trimmedAmount);
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) {
    return {
      valid: false,
      field: "amount",
      message: `${actionLabel} phải là số nguyên VND hợp lệ (không chứa phần thập phân).`,
    };
  }

  if (amount < MIN_WALLET_AMOUNT) {
    return {
      valid: false,
      field: "amount",
      message: `${actionLabel} phải là số nguyên từ 10.000 ₫ trở lên.`,
    };
  }

  if (!isDeposit) {
    const avail = Number(availableBalance);
    if (Number.isFinite(avail) && amount > avail) {
      return {
        valid: false,
        field: "amount",
        message: `Số tiền rút vượt quá số dư khả dụng (${vndFormatter.format(avail)}).`,
      };
    }
    if (!String(bankName ?? "").trim()) {
      return {
        valid: false,
        field: "bankName",
        message: "Vui lòng nhập tên ngân hàng nhận.",
      };
    }
    if (!/^[0-9]{6,30}$/.test(String(bankAccountNumber ?? "").trim())) {
      return {
        valid: false,
        field: "bankAccountNumber",
        message: "Số tài khoản ngân hàng phải gồm từ 6 đến 30 chữ số.",
      };
    }
    if (!String(accountHolderName ?? "").trim()) {
      return {
        valid: false,
        field: "accountHolderName",
        message: "Vui lòng nhập tên chủ tài khoản.",
      };
    }
  }

  return { valid: true, amount };
}
