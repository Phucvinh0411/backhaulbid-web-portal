"use client";

import { useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { ActionButton } from "@/components/common";
import { ResponsiveDialog } from "@/components/ui";
import NfcEkycModal from "./NfcEkycModal";
import { apiService } from "@/services/apiService";
import { getRepresentativeVerificationStatus } from "@/services/representativeVerificationApi";
import { ALREADY_VERIFIED_EKYC_MESSAGE, isRepresentativeVerified } from "./ekycPrecheck";

const NFC_CAPABILITIES_PATH = "/api/v1/representative-verifications/sessions/capabilities";

/**
 * Asks the identity service whether the QR + NFC identity flow is enabled. Resolves true only when the server
 * says `enabled: true`; a missing or malformed answer counts as disabled. Network or server errors are thrown
 * so the caller can show "unavailable" instead of "disabled".
 */
async function fetchNfcCapability() {
  const capabilities = await apiService.get(NFC_CAPABILITIES_PATH);
  return capabilities?.enabled === true;
}

/**
 * Identity verification entry point for the representative. When the server enables NFC it renders the NFC
 * flow (NfcEkycModal). When NFC is disabled or its status cannot be read it shows that state; it never falls
 * back to the retired VNPT flow, which has been removed.
 *
 * @param {object} props
 * @param {boolean} [props.open=true] Whether the modal is shown; nothing renders when false.
 * @param {() => void} [props.onClose] Called when the user leaves the flow.
 * @param {(result: unknown) => void} [props.onComplete] Called after the NFC flow finishes successfully.
 */
export default function EkycModal({ open = true, onClose, onComplete }) {
  const [capability, setCapability] = useState("checking");
  const [verifiedName, setVerifiedName] = useState("");

  useEffect(
    /** Checks current verification status before resolving NFC availability to avoid 409 session errors. */
    function loadNfcCapability() {
      if (!open) return undefined;
      let mounted = true;

      /** Resolves whether the account is already verified or NFC capability is available. */
      async function resolveCapability() {
        setCapability("checking");
        setVerifiedName("");
        try {
          const verification = await getRepresentativeVerificationStatus({ skipGlobalNotification: true });
          if (!mounted) return;
          if (isRepresentativeVerified(verification)) {
            setVerifiedName(verification?.fullName || "");
            setCapability("already-verified");
            return;
          }
          const enabled = await fetchNfcCapability();
          if (mounted) setCapability(enabled ? "enabled" : "disabled");
        } catch {
          if (mounted) setCapability("unavailable");
        }
      }

      void resolveCapability();

      /** Stops this effect from updating component state after it is removed. */
      return function cancelCapabilityCheck() {
        mounted = false;
      };
    },
    [open],
  );

  if (!open) return null;
  if (capability === "enabled") {
    return <NfcEkycModal open={open} onClose={onClose} onComplete={onComplete} />;
  }

  const message = capability === "checking"
    ? "Đang kiểm tra trạng thái xác thực eKYC…"
    : capability === "already-verified"
      ? ALREADY_VERIFIED_EKYC_MESSAGE
      : capability === "disabled"
        ? "Xác thực NFC hiện chưa được bật trên máy chủ."
        : "Không thể kết nối để kiểm tra xác thực NFC. Hãy thử tải lại trang.";

  const severity = capability === "checking" || capability === "already-verified" ? "info" : "error";

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      title="Xác thực người đại diện bằng NFC"
      titleId="ekyc-capability-dialog-title"
      maxWidth="sm"
      actions={
        <ActionButton variant="secondary" onClick={onClose}>
          Đóng
        </ActionButton>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
        <Alert severity={severity} role={capability === "already-verified" ? "status" : undefined}>
          {message}
        </Alert>
        {capability === "already-verified" && verifiedName && (
          <Typography variant="body2" color="text.secondary">
            Người đại diện đã xác thực: <strong>{verifiedName}</strong>
          </Typography>
        )}
      </Box>
    </ResponsiveDialog>
  );
}
