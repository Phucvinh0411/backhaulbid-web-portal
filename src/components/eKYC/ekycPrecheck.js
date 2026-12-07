export const ALREADY_VERIFIED_EKYC_MESSAGE = "Tài khoản đã hoàn tất xác thực eKYC trước đó.";

/** Returns true when representative verification status is already VERIFIED. */
export function isRepresentativeVerified(verification) {
  return String(verification?.status || "").trim().toUpperCase() === "VERIFIED";
}

/** Evaluates whether the web portal should start a new NFC pairing session. */
export function evaluateEkycSessionPrecheck({ verification, nfcEnabled }) {
  if (isRepresentativeVerified(verification)) {
    return {
      shouldCreateSession: false,
      alreadyVerified: true,
      message: ALREADY_VERIFIED_EKYC_MESSAGE,
    };
  }
  if (!nfcEnabled) {
    return {
      shouldCreateSession: false,
      alreadyVerified: false,
      message: "Xác thực NFC hiện chưa được bật trên máy chủ.",
    };
  }
  return {
    shouldCreateSession: true,
    alreadyVerified: false,
    message: "",
  };
}
