"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import ArrowBackIcon from "@mui/icons-material/ArrowBackOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForwardOutlined";
import CheckCircleIcon from "@mui/icons-material/CheckCircleOutlined";

import PageHeader from "@/components/common/PageHeader";
import { StickyActionBar } from "@/components/ui";
import { useGlobalNotification } from "@/components/common/NotificationPopup";
import { createAuction } from "@/services/biddingApi";
import { getApiErrorMessage } from "@/services/errorMessage";
import { INITIAL_FORM_STATE } from "./mockData";
import {
  getStep1FieldErrors,
  getStep2FieldErrors,
  mapFormToAuctionPayload,
  validateAuctionStep,
  validateCreateAuctionForm,
} from "./createAuctionValidation";
import {
  CREATE_AUCTION_PATH,
  clearWizardDraft,
  isPageReload,
  readWizardDraft,
  writeWizardDraft,
} from "./wizardDraft";
import StepNavigationHeader from "./StepNavigationHeader";
import SummarySidebar from "./SummarySidebar";
import AddressBookModal from "./AddressBookModal";
import Step1GoodsInfo from "./steps/Step1GoodsInfo";
import Step2RouteInfo from "./steps/Step2RouteInfo";
import Step3AuctionConfig from "./steps/Step3AuctionConfig";
import { uploadAuctionImages } from "./auctionImageUpload";
import { placeFromAddressBookEntry } from "./routePlace";
import useAccountVerification from "@/hooks/useAccountVerification";


/* Legacy inline mapping/validation retained temporarily while the tested pure
 * implementation below is used by the submission flow.
const mapFormToPayload = (form) => ({
  title: form.goodsName.trim(),
  goodsType: form.goodsCategory,
  weight: Number(form.weight),
  volume: form.volume ? Number(form.volume) : undefined,
  goodsValue: form.goodsValue ? Number(form.goodsValue).toString() : undefined,
  vehicleTypeRequired: form.requiredVehicleType,
  requiredTemp: form.requiredTemp?.trim() || undefined,
  vehicleSpecs: {
    length: form.vehicleLength ? Number(form.vehicleLength) : undefined,
    width: form.vehicleWidth ? Number(form.vehicleWidth) : undefined,
    height: form.vehicleHeight ? Number(form.vehicleHeight) : undefined,
  },
  pickupLocation: {
    locationName: form.fromLocationName?.trim() || "",
    province: form.fromProvince?.trim() || "",
    address: form.fromAddress?.trim() || "",
    contactName: form.fromContactName?.trim() || undefined,
    contactPhone: form.fromContactPhone?.trim() || undefined,
    earliestTime: form.earliestPickup
      ? new Date(form.earliestPickup).toISOString()
      : undefined,
    latestTime: form.latestPickup
      ? new Date(form.latestPickup).toISOString()
      : undefined,
  },
  deliveryLocation: {
    locationName: form.toLocationName?.trim() || "",
    province: form.toProvince?.trim() || "",
    address: form.toAddress?.trim() || "",
    contactName: form.toContactName?.trim() || undefined,
    contactPhone: form.toContactPhone?.trim() || undefined,
    earliestTime: form.earliestDelivery
      ? new Date(form.earliestDelivery).toISOString()
      : undefined,
    latestTime: form.latestDelivery
      ? new Date(form.latestDelivery).toISOString()
      : undefined,
  },
  auctionType: form.auctionType || "PUBLIC",
  maxPrice: Number(form.maxPrice).toString(),
  priceStep: Number(form.priceStep).toString(),
  participationFeeTier: getParticipationFeeQuote(form.maxPrice).tier,
  maxBids: form.maxBids ? Number(form.maxBids) : undefined,
  notes: form.description?.trim() || "",
  isDepositRequired: form.isDepositRequired !== false,
  depositAmount:
    form.isDepositRequired !== false && Number(form.depositAmount) > 0
      ? Number(form.depositAmount).toString()
      : undefined,
  registrationStartTime: form.regStartTime
    ? new Date(form.regStartTime).toISOString()
    : undefined,
  registrationEndTime: new Date(form.regEndTime).toISOString(),
  startTime: new Date(form.startTime).toISOString(),
  endTime: new Date(form.endTime).toISOString(),
  images: (form.images || []).filter((image) => /^https?:\/\//.test(image)),
});

const validateForm = (form) => {
  if (!form.goodsName?.trim()) return "Vui lòng nhập tên lô hàng.";
  if (!form.goodsCategory) return "Vui lòng chọn loại hàng hóa.";
  if (!form.weight || Number(form.weight) <= 0) {
    return "Trọng lượng phải lớn hơn 0.";
  }
  if (!form.requiredVehicleType) return "Vui lòng chọn loại xe yêu cầu.";
  if (!form.maxPrice || Number(form.maxPrice) <= 0) {
    return "Vui lòng nhập giá trần hợp lệ.";
  }
  if (!form.priceStep || Number(form.priceStep) <= 0) {
    return "Vui lòng nhập bước giá hợp lệ.";
  }
  if (!form.regEndTime || !form.startTime || !form.endTime) {
    return "Vui lòng chọn đầy đủ thời gian mở và đóng thầu.";
  }
  return null;
}; */

let activeCreateAuctionRouteInstance = false;

export default function CreateAuctionScreen() {
  const notify = useGlobalNotification();
  const creationIdempotencyKeyRef = useRef(null);
  const submittingRef = useRef(false);
  const mountInitializedRef = useRef(false);
  const draftHydratedRef = useRef(false);
  const pendingRestoreRef = useRef(null);
  const [activeStep, setActiveStep] = useState(0);
  const [form, setForm] = useState(INITIAL_FORM_STATE);
  const [stepError, setStepError] = useState("");
  const [stepAttempted, setStepAttempted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const verification = useAccountVerification(true);
  const verificationLocked = !verification.loading && !verification.fullyVerified;
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [addressTarget, setAddressTarget] = useState("FROM");
  const [imageUploading, setImageUploading] = useState(false);

  useEffect(() => {
    if (!mountInitializedRef.current) {
      mountInitializedRef.current = true;
      if (isPageReload() || activeCreateAuctionRouteInstance) {
        const draft = readWizardDraft();
        if (draft) {
          pendingRestoreRef.current = draft;
          setForm(draft.form);
          setActiveStep(draft.activeStep);
        }
      } else {
        clearWizardDraft();
      }
    }
    activeCreateAuctionRouteInstance = true;
    draftHydratedRef.current = true;
    return () => {
      window.setTimeout(() => {
        if (window.location.pathname !== CREATE_AUCTION_PATH) {
          activeCreateAuctionRouteInstance = false;
          clearWizardDraft();
        }
      }, 0);
    };
  }, []);

  useEffect(() => {
    if (!draftHydratedRef.current) return;
    if (pendingRestoreRef.current) {
      const pending = pendingRestoreRef.current;
      if (form !== pending.form || activeStep !== pending.activeStep) {
        return;
      }
      pendingRestoreRef.current = null;
    }
    writeWizardDraft({ activeStep, form });
  }, [activeStep, form]);

  // Address, province and pin live in one Place object, so they can never drift apart and need no manual resets.
  const updateForm = useCallback((field, value) => {
    setStepError("");
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const handleOpenAddressBook = (target) => {
    setAddressTarget(target);
    setAddressModalOpen(true);
  };

  const handleSelectAddress = (address) => {
    const prefix = addressTarget === "FROM" ? "from" : "to";
    setStepError("");
    setForm((prev) => ({
      ...prev,
      [`${prefix}Place`]: placeFromAddressBookEntry(address),
      [`${prefix}ContactName`]: address.contactName,
      [`${prefix}ContactPhone`]: address.contactPhone,
    }));
    setAddressModalOpen(false);
  };

  const handleImagesSelected = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;

    setImageUploading(true);
    try {
      const uploadedUrls = await uploadAuctionImages(files);
      updateForm("images", [...(form.images || []), ...uploadedUrls]);
      showToast(`Đã tải lên ${uploadedUrls.length} ảnh hàng hóa.`, "success");
    } catch (error) {
      showToast(
        getApiErrorMessage(
          error,
          "Không thể tải ảnh hàng hóa. Vui lòng thử lại.",
        ),
      );
    } finally {
      setImageUploading(false);
    }
  };

  const handleRemoveImage = (imageUrl) => {
    updateForm(
      "images",
      (form.images || []).filter((image) => image !== imageUrl),
    );
  };

  const showToast = (message, severity = "error") => {
    const notifyMethod = notify[severity] || notify.error;
    notifyMethod(message, {
      title: severity === "success" ? "Thành công" : "Thông báo",
    });
  };

  const stepFieldErrors = useMemo(() => {
    if (!stepAttempted) return {};
    if (activeStep === 0) return getStep1FieldErrors(form);
    if (activeStep === 1) return getStep2FieldErrors(form);
    return {};
  }, [activeStep, form, stepAttempted]);

  const handleNext = () => {
    if (verificationLocked) return;
    const stepValidationError = validateAuctionStep(activeStep, form);
    if (stepValidationError) {
      setStepAttempted(true);
      setStepError(stepValidationError);
      showToast(stepValidationError, "warning");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (activeStep < 2) {
      setStepError("");
      setStepAttempted(false);
      setActiveStep((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleBack = () => {
    if (activeStep > 0) {
      setStepError("");
      setStepAttempted(false);
      setActiveStep((prev) => prev - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSubmit = async () => {
    if (verificationLocked) {
      showToast("Tài khoản cần hoàn tất xác thực eKYC và xác thực doanh nghiệp trước khi tạo phiên đấu giá.", "warning");
      return;
    }
    if (submittingRef.current) return;
    const validationError = validateCreateAuctionForm(form);
    if (validationError) {
      setStepAttempted(true);
      setStepError(validationError);
      showToast(validationError, "warning");
      return;
    }

    if (!creationIdempotencyKeyRef.current) {
      creationIdempotencyKeyRef.current =
        globalThis.crypto?.randomUUID?.() ||
        `auction-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const res = await createAuction(mapFormToAuctionPayload(form), {
        skipGlobalNotification: true,
        headers: {
          "X-Idempotency-Key": creationIdempotencyKeyRef.current,
        },
      });

      const newAuctionId = res?.id;
      if (!newAuctionId) {
        throw new Error("The auction service did not return an auction ID.");
      }

      activeCreateAuctionRouteInstance = false;
      clearWizardDraft();
      showToast(
        "Tạo phiên đấu giá thành công! Đang chuyển hướng...",
        "success",
      );
      window.setTimeout(() => {
        window.location.href = "/shipper/bidding/sessions";
      }, 1500);
    } catch (error) {
      const message = getApiErrorMessage(
        error,
        "Không thể tạo phiên đấu giá. Vui lòng kiểm tra lại dữ liệu.",
      );
      showToast(message);
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Box className="w-full min-h-screen pb-12">
      <PageHeader
        title="Tạo phiên đấu giá vận tải mới"
        subtitle="Thiết lập thông tin lô hàng, hành trình và cấu hình phiên đấu giá."
        breadcrumbs={[
          { label: "Trang chủ", path: "/shipper/dashboard" },
          { label: "Đấu giá vận tải", path: "/shipper/bidding/sessions" },
          { label: "Tạo phiên mới" },
        ]}
      />

      <Box sx={verificationLocked ? { opacity: 0.55, pointerEvents: "none" } : undefined} aria-disabled={verificationLocked || undefined}>
        <StepNavigationHeader
          activeStep={activeStep}
          setActiveStep={
            verificationLocked
              ? () => {}
              : (nextStep) => {
                  setStepError("");
                  setStepAttempted(false);
                  setActiveStep(nextStep);
                }
          }
        />

        <Grid container spacing={3} alignItems="flex-start">
          <Grid item xs={12} md={7} lg={8}>
            {stepError && (
              <Alert
                severity="warning"
                role="alert"
                onClose={() => setStepError("")}
                sx={{ mb: 2 }}
              >
                {stepError}
              </Alert>
            )}
            {activeStep === 0 && (
              <Step1GoodsInfo
                form={form}
                updateForm={updateForm}
                imageUploading={imageUploading}
                onImagesSelected={handleImagesSelected}
                onRemoveImage={handleRemoveImage}
                fieldErrors={stepFieldErrors}
              />
            )}
            {activeStep === 1 && (
              <Step2RouteInfo
                form={form}
                updateForm={updateForm}
                onOpenAddressBook={handleOpenAddressBook}
                fieldErrors={stepFieldErrors}
              />
            )}
            {activeStep === 2 && (
              <Step3AuctionConfig form={form} updateForm={updateForm} />
            )}


          </Grid>

          <Grid item xs={12} md={5} lg={4}>
            <SummarySidebar form={form} />
          </Grid>
        </Grid>
      </Box>
      <Box sx={{ mt: 3 }}><StickyActionBar hint={verificationLocked ? "Hoàn tất xác thực tài khoản để tạo phiên đấu giá." : activeStep === 2 ? "Kiểm tra thông tin và mức phí trước khi tạo phiên." : `Bước ${activeStep + 1} / 3`}>
            <Button
              variant="outlined"
              size="large"
              onClick={handleBack}
              disabled={verificationLocked || activeStep === 0 || isSubmitting}
              startIcon={<ArrowBackIcon />}
              sx={{
                "&.MuiButton-root": {
                  flex: { xs: "0 0 auto", md: "initial" },
                  px: { xs: 1.75, sm: 3 },
                  fontSize: { xs: "0.875rem", sm: "1rem" },
                  whiteSpace: "nowrap",
                },
              }}
            >
              Quay lại
            </Button>

            {activeStep < 2 ? (
              <Button
                variant="contained"
                size="large"
                disabled={verificationLocked || isSubmitting || imageUploading}
                onClick={handleNext}
                endIcon={<ArrowForwardIcon />}
                sx={{
                  "&.MuiButton-root": {
                    flex: { xs: "1 1 0%", md: "initial" },
                    minWidth: 0,
                    px: { xs: 1.75, sm: 3 },
                    fontSize: { xs: "0.875rem", sm: "1rem" },
                    whiteSpace: "nowrap",
                  },
                }}
              >
                Tiếp theo
              </Button>
            ) : (
              <Button
                variant="contained"
                size="large"
                color="success"
                onClick={handleSubmit}
                disabled={isSubmitting || imageUploading || verificationLocked}
                startIcon={<CheckCircleIcon />}
                sx={{
                  "&.MuiButton-root": {
                    flex: { xs: "1 1 0%", md: "initial" },
                    minWidth: 0,
                    px: { xs: 1.75, sm: 3 },
                    fontSize: { xs: "0.875rem", sm: "1rem" },
                    whiteSpace: "nowrap",
                  },
                }}
              >
                {isSubmitting ? "Đang khởi tạo..." : "Xác nhận và xuất phiên"}
              </Button>
            )}
          </StickyActionBar></Box>

      <AddressBookModal
        open={addressModalOpen}
        onClose={() => setAddressModalOpen(false)}
        onSelectAddress={handleSelectAddress}
        targetType={addressTarget}
      />
    </Box>
  );
}
