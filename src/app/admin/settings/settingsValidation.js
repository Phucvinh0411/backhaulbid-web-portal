const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_TIMEZONES = new Set(["GMT+7", "GMT+8", "GMT+0"]);
const ALLOWED_GATEWAYS = new Set(["sepay", "vnpay", "momo", "bank"]);
const US_COMMA_GROUPED_NUMBER_PATTERN = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/;

function normalizeText(value) {
  return String(value ?? "").trim();
}

/** Normalizes US comma-grouped numeric setting strings (e.g. "50,000") for numeric inputs and validation. */
export function normalizeNumericSettingInput(value) {
  if (value == null) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  const raw = normalizeText(value);
  if (!raw) return "";
  if (US_COMMA_GROUPED_NUMBER_PATTERN.test(raw)) {
    return raw.replace(/,/g, "");
  }
  return raw;
}

function parseValidatedNumber(
  value,
  { integer = false, min = 0, allowZero = false, max = Infinity } = {},
) {
  const raw = normalizeNumericSettingInput(value);
  if (!raw) return { error: "required" };
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return { error: "invalid" };
  if (integer && !Number.isInteger(parsed)) return { error: "integer" };
  if (allowZero ? parsed < min : parsed <= min) return { error: "min" };
  if (parsed > max) return { error: "max" };
  return { value: parsed };
}

function validateNumberField(value, options, messages) {
  const result = parseValidatedNumber(value, options);
  if (!result.error) return { value: result.value, error: "" };
  return { value: null, error: messages[result.error] || messages.invalid };
}

/** Validates General Settings form inputs and returns sanitized payload + inline error map. */
export function validateGeneralSettings(values = {}) {
  const errors = {};
  const platformName = normalizeText(values.platformName);
  const systemEmail = normalizeText(values.systemEmail);
  const supportPhone = normalizeText(values.supportPhone);
  const timezone = normalizeText(values.timezone);
  const maintenanceMode = Boolean(values.maintenanceMode);

  if (!platformName) {
    errors.platformName = "Vui lòng nhập tên nền tảng.";
  } else if (platformName.length > 120) {
    errors.platformName = "Tên nền tảng tối đa 120 ký tự.";
  }

  if (!systemEmail) {
    errors.systemEmail = "Vui lòng nhập email hệ thống.";
  } else if (!EMAIL_PATTERN.test(systemEmail)) {
    errors.systemEmail = "Email hệ thống không đúng định dạng.";
  }

  const phoneDigits = supportPhone.replace(/\D/g, "");
  if (!supportPhone) {
    errors.supportPhone = "Vui lòng nhập hotline hỗ trợ.";
  } else if (/[^0-9+\s().-]/.test(supportPhone) || phoneDigits.length < 8 || phoneDigits.length > 15) {
    errors.supportPhone = "Hotline hỗ trợ phải gồm 8–15 chữ số hợp lệ.";
  }

  if (!ALLOWED_TIMEZONES.has(timezone)) {
    errors.timezone = "Vui lòng chọn múi giờ hệ thống.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      platformName,
      systemEmail,
      supportPhone,
      timezone,
      maintenanceMode,
    },
  };
}

/** Validates Auction Rules form inputs and returns sanitized payload + inline error map. */
export function validateAuctionSettings(values = {}) {
  const errors = {};
  const autoExtend = Boolean(values.autoExtend);

  const defaultAuctionTime = validateNumberField(
    values.defaultAuctionTime,
    { integer: true, min: 0, max: 43_200 },
    {
      required: "Vui lòng nhập thời gian đếm ngược mặc định.",
      invalid: "Thời gian đếm ngược phải là số nguyên lớn hơn 0 phút.",
      integer: "Thời gian đếm ngược phải là số nguyên lớn hơn 0 phút.",
      min: "Thời gian đếm ngược phải lớn hơn 0 phút.",
      max: "Thời gian đếm ngược tối đa 43.200 phút.",
    },
  );
  if (defaultAuctionTime.error) errors.defaultAuctionTime = defaultAuctionTime.error;

  const minBidIncrement = validateNumberField(
    values.minBidIncrement,
    { integer: true, min: 0, max: 1_000_000_000 },
    {
      required: "Vui lòng nhập bước giá tối thiểu.",
      invalid: "Bước giá tối thiểu phải là số nguyên lớn hơn 0 ₫.",
      integer: "Bước giá tối thiểu phải là số nguyên lớn hơn 0 ₫.",
      min: "Bước giá tối thiểu phải lớn hơn 0 ₫.",
      max: "Bước giá tối thiểu không vượt quá 1.000.000.000 ₫.",
    },
  );
  if (minBidIncrement.error) errors.minBidIncrement = minBidIncrement.error;

  const extendDuration = validateNumberField(
    values.extendDuration,
    { integer: true, allowZero: !autoExtend, min: 0, max: 1440 },
    {
      required: "Vui lòng nhập thời gian gia hạn cộng thêm.",
      invalid: "Thời gian gia hạn phải là số nguyên hợp lệ.",
      integer: "Thời gian gia hạn phải là số nguyên hợp lệ.",
      min: autoExtend
        ? "Thời gian gia hạn phải lớn hơn 0 phút khi bật tự động gia hạn."
        : "Thời gian gia hạn không được âm.",
      max: "Thời gian gia hạn tối đa 1.440 phút.",
    },
  );
  if (extendDuration.error) errors.extendDuration = extendDuration.error;

  const paymentDeadline = validateNumberField(
    values.paymentDeadline,
    { integer: true, min: 0, max: 720 },
    {
      required: "Vui lòng nhập thời hạn thanh toán.",
      invalid: "Thời hạn thanh toán phải là số nguyên lớn hơn 0 giờ.",
      integer: "Thời hạn thanh toán phải là số nguyên lớn hơn 0 giờ.",
      min: "Thời hạn thanh toán phải lớn hơn 0 giờ.",
      max: "Thời hạn thanh toán tối đa 720 giờ.",
    },
  );
  if (paymentDeadline.error) errors.paymentDeadline = paymentDeadline.error;

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      defaultAuctionTime: defaultAuctionTime.value,
      minBidIncrement: minBidIncrement.value != null ? String(minBidIncrement.value) : "",
      autoExtend,
      extendDuration: extendDuration.value,
      paymentDeadline: paymentDeadline.value,
    },
  };
}

/** Validates Payment & Escrow Settings form inputs and returns sanitized payload + inline error map. */
export function validatePaymentSettings(values = {}) {
  const errors = {};
  const paymentGateway = normalizeText(values.paymentGateway);

  const commissionRate = validateNumberField(
    values.commissionRate,
    { integer: false, allowZero: true, min: 0, max: 100 },
    {
      required: "Vui lòng nhập tỷ lệ hoa hồng nền tảng.",
      invalid: "Tỷ lệ hoa hồng phải là số trong khoảng 0% đến 100%.",
      min: "Tỷ lệ hoa hồng phải nằm trong khoảng 0% đến 100%.",
      max: "Tỷ lệ hoa hồng phải nằm trong khoảng 0% đến 100%.",
    },
  );
  if (commissionRate.error) errors.commissionRate = commissionRate.error;

  const minDepositShipper = validateNumberField(
    values.minDepositShipper,
    { integer: true, min: 0, max: 10_000_000_000 },
    {
      required: "Vui lòng nhập mức ký quỹ tối thiểu của chủ hàng.",
      invalid: "Mức ký quỹ tối thiểu phải là số nguyên lớn hơn 0 ₫.",
      integer: "Mức ký quỹ tối thiểu phải là số nguyên lớn hơn 0 ₫.",
      min: "Mức ký quỹ tối thiểu phải lớn hơn 0 ₫.",
      max: "Mức ký quỹ tối thiểu không vượt quá 10.000.000.000 ₫.",
    },
  );
  if (minDepositShipper.error) errors.minDepositShipper = minDepositShipper.error;

  const minDepositCarrier = validateNumberField(
    values.minDepositCarrier,
    { integer: true, min: 0, max: 10_000_000_000 },
    {
      required: "Vui lòng nhập mức ký quỹ tối thiểu của nhà xe.",
      invalid: "Mức ký quỹ tối thiểu phải là số nguyên lớn hơn 0 ₫.",
      integer: "Mức ký quỹ tối thiểu phải là số nguyên lớn hơn 0 ₫.",
      min: "Mức ký quỹ tối thiểu phải lớn hơn 0 ₫.",
      max: "Mức ký quỹ tối thiểu không vượt quá 10.000.000.000 ₫.",
    },
  );
  if (minDepositCarrier.error) errors.minDepositCarrier = minDepositCarrier.error;

  if (!ALLOWED_GATEWAYS.has(paymentGateway)) {
    errors.paymentGateway = "Vui lòng chọn cổng thanh toán mặc định.";
  }

  const maxWithdrawLimit = validateNumberField(
    values.maxWithdrawLimit,
    { integer: true, min: 0, max: 100_000_000_000 },
    {
      required: "Vui lòng nhập hạn mức rút tiền tối đa.",
      invalid: "Hạn mức rút tiền tối đa phải là số nguyên lớn hơn 0 ₫.",
      integer: "Hạn mức rút tiền tối đa phải là số nguyên lớn hơn 0 ₫.",
      min: "Hạn mức rút tiền tối đa phải lớn hơn 0 ₫.",
      max: "Hạn mức rút tiền tối đa không vượt quá 100.000.000.000 ₫.",
    },
  );
  if (maxWithdrawLimit.error) errors.maxWithdrawLimit = maxWithdrawLimit.error;

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      commissionRate: commissionRate.value,
      minDepositShipper: minDepositShipper.value != null ? String(minDepositShipper.value) : "",
      minDepositCarrier: minDepositCarrier.value != null ? String(minDepositCarrier.value) : "",
      paymentGateway,
      maxWithdrawLimit: maxWithdrawLimit.value != null ? String(maxWithdrawLimit.value) : "",
    },
  };
}
