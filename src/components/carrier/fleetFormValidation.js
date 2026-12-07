const PHONE_PATTERN = /^[0-9+\s.-]{8,20}$/;

const buildResult = (fieldErrors, combinedMessage) => {
  const keys = Object.keys(fieldErrors);
  if (keys.length === 0) {
    return { valid: true, errorMessage: "", fieldErrors: {} };
  }
  return {
    valid: false,
    errorMessage: keys.length > 1 && combinedMessage ? combinedMessage : fieldErrors[keys[0]],
    fieldErrors,
  };
};

export function validateVehicleStep1(form = {}) {
  const fieldErrors = {};
  if (!String(form.licensePlate ?? "").trim()) {
    fieldErrors.licensePlate = "Vui lòng nhập biển số xe.";
  }
  const rawPayload = String(form.payloadCapacity ?? "").trim();
  const payloadValue = Number(form.payloadCapacity);
  if (!rawPayload) {
    fieldErrors.payloadCapacity = "Vui lòng nhập tải trọng xe (tấn).";
  } else if (!Number.isFinite(payloadValue) || payloadValue <= 0) {
    fieldErrors.payloadCapacity = "Tải trọng xe phải lớn hơn 0 tấn.";
  }
  if (!String(form.vehicleType ?? "").trim()) {
    fieldErrors.vehicleType = "Vui lòng chọn loại xe.";
  }
  return buildResult(
    fieldErrors,
    "Vui lòng nhập đầy đủ biển số xe, tải trọng hợp lệ và loại xe trước khi tiếp tục.",
  );
}

export function validateVehicleStep2(documents = {}) {
  const fieldErrors = {};
  if (!documents?.registration) {
    fieldErrors.registration = "Vui lòng tải lên cà vẹt / đăng ký xe.";
  }
  if (!documents?.inspection) {
    fieldErrors.inspection = "Vui lòng tải lên giấy đăng kiểm.";
  }
  return buildResult(
    fieldErrors,
    "Vui lòng tải lên đầy đủ cà vẹt/đăng ký xe và giấy đăng kiểm trước khi tiếp tục.",
  );
}

export function validateDriverStep1(form = {}) {
  const fieldErrors = {};
  if (!String(form.fullName ?? "").trim()) {
    fieldErrors.fullName = "Vui lòng nhập họ và tên tài xế.";
  }
  const phone = String(form.phone ?? "").trim();
  if (!phone) {
    fieldErrors.phone = "Vui lòng nhập số điện thoại.";
  } else if (!PHONE_PATTERN.test(phone)) {
    fieldErrors.phone = "Số điện thoại không hợp lệ (8–20 chữ số).";
  }
  if (!String(form.licenseNumber ?? "").trim()) {
    fieldErrors.licenseNumber = "Vui lòng nhập số giấy phép lái xe.";
  }
  return buildResult(
    fieldErrors,
    "Vui lòng nhập đầy đủ họ tên, số điện thoại và số GPLX hợp lệ trước khi tiếp tục.",
  );
}

export function validateDriverStep2(licenseImage) {
  const fieldErrors = {};
  if (!licenseImage) {
    fieldErrors.licenseImage = "Vui lòng tải lên ảnh hoặc PDF giấy phép lái xe (GPLX).";
  }
  return buildResult(fieldErrors);
}
