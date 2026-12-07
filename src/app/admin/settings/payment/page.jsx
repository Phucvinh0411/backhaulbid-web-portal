"use client";

import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";
import MenuItem from "@mui/material/MenuItem";
import SaveIcon from "@mui/icons-material/Save";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import GavelOutlinedIcon from "@mui/icons-material/GavelOutlined";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";

import {
  AdminPageHeader,
  AdminPageShell,
  AdminPrimaryButton,
  AdminSectionCard,
} from "@/components/admin/AdminUI";
import { getAdminSettings, saveAdminSettings } from "@/services/adminSettingsApi";
import { walletApi } from "@/services/walletApi";
import { useGlobalNotification } from "@/components/common/NotificationPopup";
import { formatMoney } from "@/lib/format";
import SettingRow from "@/app/admin/settings/SettingRow";
import { validatePaymentSettings } from "@/app/admin/settings/settingsValidation";

const INITIAL_VALUES = {
  commissionRate: "",
  minDepositShipper: "",
  minDepositCarrier: "",
  paymentGateway: "",
  maxWithdrawLimit: "",
};

export default function PaymentSettingsPage() {
  const notify = useGlobalNotification();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [walletSummary, setWalletSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getAdminSettings("payment")
      .then((response) => {
        if (!active) return;
        const loaded = response.values || {};
        setValues({
          commissionRate: loaded.commissionRate != null ? String(loaded.commissionRate) : "",
          minDepositShipper: loaded.minDepositShipper != null ? String(loaded.minDepositShipper) : "",
          minDepositCarrier: loaded.minDepositCarrier != null ? String(loaded.minDepositCarrier) : "",
          paymentGateway: loaded.paymentGateway ?? "",
          maxWithdrawLimit: loaded.maxWithdrawLimit != null ? String(loaded.maxWithdrawLimit) : "",
        });
      })
      .catch(() => active && notify.error("Không tải được cấu hình thanh toán từ API."))
      .finally(() => active && setLoading(false));
    walletApi.getAdminSummary()
      .then((response) => active && setWalletSummary(response))
      .catch(() => active && setWalletSummary(null));
    return () => { active = false; };
  }, [notify]);

  const updateField = (field, nextValue) => {
    setValues((current) => ({ ...current, [field]: nextValue }));
    setErrors((current) => (current[field] ? { ...current, [field]: "" } : current));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const validation = validatePaymentSettings(values);
    if (!validation.isValid) {
      setErrors(validation.errors);
      notify.warning("Vui lòng kiểm tra lại các thông số cấu hình thanh toán.");
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await saveAdminSettings("payment", validation.sanitized);
      setValues({
        commissionRate: String(validation.sanitized.commissionRate),
        minDepositShipper: String(validation.sanitized.minDepositShipper),
        minDepositCarrier: String(validation.sanitized.minDepositCarrier),
        paymentGateway: validation.sanitized.paymentGateway,
        maxWithdrawLimit: String(validation.sanitized.maxWithdrawLimit),
      });
      notify.success("Đã lưu cấu hình thanh toán.");
    } catch {
      notify.error("Không thể lưu cấu hình thanh toán.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminPageShell>
      <form onSubmit={handleSave} noValidate>
        <AdminPageHeader
          title="Thanh toán & ký quỹ"
          subtitle="Quản lý tỷ lệ hoa hồng nền tảng, mức ký quỹ tối thiểu và cấu hình rút nạp dòng tiền."
          breadcrumbs={[
            { label: "Tổng quan", path: "/admin" },
            { label: "Cài đặt", path: "/admin/settings" },
            { label: "Thanh toán & ký quỹ" },
          ]}
          action={
            <AdminPrimaryButton type="submit" disabled={loading || saving} startIcon={<SaveIcon />}>
              Lưu thay đổi
            </AdminPrimaryButton>
          }
        />

        <Grid container spacing={3} sx={{ mt: 2 }}>
          {/* Cấu hình tài chính Form */}
          <Grid item xs={12} lg={8}>
            <AdminSectionCard title="Cấu hình tài chính" subtitle="Cài đặt hoa hồng, ký quỹ toàn hệ thống">
              <Box sx={{ p: { xs: 2.5, md: 3.5 } }}>
                <SettingRow label="Hoa hồng nền tảng" helper="Khấu trừ trực tiếp trên tổng giá trị giao dịch (%)">
                  <TextField
                    name="commissionRate"
                    type="number"
                    required
                    value={values.commissionRate}
                    onChange={(event) => updateField("commissionRate", event.target.value)}
                    error={Boolean(errors.commissionRate)}
                    helperText={errors.commissionRate}
                    inputProps={{ min: 0, max: 100, step: "0.1" }}
                    InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                    fullWidth
                    size="small"
                    disabled={loading}
                  />
                </SettingRow>
                
                <Divider sx={{ my: 1 }} />
                
                <SettingRow label="Ký quỹ tối thiểu (Chủ hàng)" helper="Hạn mức giữ tiền để đảm bảo khả năng thanh toán">
                  <TextField
                    name="minDepositShipper"
                    type="number"
                    required
                    value={values.minDepositShipper}
                    onChange={(event) => updateField("minDepositShipper", event.target.value)}
                    error={Boolean(errors.minDepositShipper)}
                    helperText={errors.minDepositShipper}
                    inputProps={{ min: 1, step: 1000 }}
                    fullWidth
                    size="small"
                    InputProps={{ endAdornment: <InputAdornment position="end">₫</InputAdornment> }}
                    disabled={loading}
                  />
                </SettingRow>
                
                <Divider sx={{ my: 1 }} />
                
                <SettingRow label="Ký quỹ tối thiểu (Nhà xe)" helper="Đảm bảo trách nhiệm thực hiện chuyến vận chuyển đã trúng thầu">
                  <TextField
                    name="minDepositCarrier"
                    type="number"
                    required
                    value={values.minDepositCarrier}
                    onChange={(event) => updateField("minDepositCarrier", event.target.value)}
                    error={Boolean(errors.minDepositCarrier)}
                    helperText={errors.minDepositCarrier}
                    inputProps={{ min: 1, step: 1000 }}
                    fullWidth
                    size="small"
                    InputProps={{ endAdornment: <InputAdornment position="end">₫</InputAdornment> }}
                    disabled={loading}
                  />
                </SettingRow>
                
                <Divider sx={{ my: 1 }} />

                <SettingRow label="Cổng thanh toán mặc định" helper="Phương thức nạp/rút tiền hệ thống">
                  <TextField
                    name="paymentGateway"
                    required
                    value={values.paymentGateway}
                    onChange={(event) => updateField("paymentGateway", event.target.value)}
                    error={Boolean(errors.paymentGateway)}
                    helperText={errors.paymentGateway}
                    select
                    fullWidth
                    size="small"
                    disabled={loading}
                  >
                    <MenuItem value="sepay">Cổng thanh toán SePay</MenuItem>
                    <MenuItem value="vnpay">Cổng thanh toán VNPay</MenuItem>
                    <MenuItem value="momo">Ví điện tử MoMo</MenuItem>
                    <MenuItem value="bank">Chuyển khoản Ngân hàng tự động</MenuItem>
                  </TextField>
                </SettingRow>

                <Divider sx={{ my: 1 }} />

                <SettingRow label="Hạn mức rút tiền tối đa" helper="Hạn mức tối đa trong một giao dịch rút (₫)">
                  <TextField
                    name="maxWithdrawLimit"
                    type="number"
                    required
                    value={values.maxWithdrawLimit}
                    onChange={(event) => updateField("maxWithdrawLimit", event.target.value)}
                    error={Boolean(errors.maxWithdrawLimit)}
                    helperText={errors.maxWithdrawLimit}
                    inputProps={{ min: 1, step: 1000 }}
                    fullWidth
                    size="small"
                    InputProps={{ endAdornment: <InputAdornment position="end">₫</InputAdornment> }}
                    disabled={loading}
                  />
                </SettingRow>
              </Box>
            </AdminSectionCard>
          </Grid>

          {/* Dòng tiền ký quỹ Visualized */}
          <Grid item xs={12} lg={4}>
            <AdminSectionCard title="Tổng quan Ví tổng" subtitle="Hạn mức và luồng tiền hiện tại của hệ thống">
              <Box sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 3.5 }}>
                
                {/* Balance 1 */}
                <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                  <Box sx={{ width: 42, height: 42, borderRadius: 2.5, bgcolor: "rgba(27, 73, 101, 0.06)", display: "grid", placeItems: "center", color: "primary.main" }}>
                    <AccountBalanceWalletOutlinedIcon />
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ color: "text.secondary", display: "block", lineHeight: 1.2 }}>
                      Tổng số dư ký quỹ đảm bảo
                    </Typography>
                    <Typography variant="h6" className="tabular" sx={{ fontWeight: 700, color: "text.primary" }}>
                      {formatMoney(walletSummary?.deposits, "Chưa có dữ liệu")}
                    </Typography>
                  </Box>
                </Box>

                {/* Balance 2 */}
                <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                  <Box sx={{ width: 42, height: 42, borderRadius: 2.5, bgcolor: "rgba(46, 125, 50, 0.06)", display: "grid", placeItems: "center", color: "success.main" }}>
                    <GavelOutlinedIcon />
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ color: "text.secondary", display: "block", lineHeight: 1.2 }}>
                      Doanh thu hoa hồng tạm giữ
                    </Typography>
                    <Typography variant="h6" className="tabular" sx={{ fontWeight: 700, color: "success.main" }}>
                      {formatMoney(walletSummary?.auctionFees, "Chưa có dữ liệu")}
                    </Typography>
                  </Box>
                </Box>

                <Divider />

                {/* Info Note about Deposit Escrow */}
                <Box sx={{ p: 2, bgcolor: "rgba(248, 250, 252, 0.8)", border: "1px solid", borderColor: "divider", borderRadius: 3 }}>
                  <Box sx={{ display: "flex", gap: 1, mb: 1, alignItems: "center" }}>
                    <SwapHorizIcon sx={{ color: "text.secondary", fontSize: 18 }} />
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.8rem", color: "text.primary" }}>
                      Nguyên lý tài khoản đảm bảo
                    </Typography>
                  </Box>
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block", lineHeight: 1.4 }}>
                    Khi khớp lệnh thành công, số tiền thầu sẽ được tạm đóng băng ở tài khoản trung gian của nền tảng và chỉ giải ngân cho nhà xe khi chuyến hàng được xác nhận hoàn thành, đảm bảo an toàn tuyệt đối.
                  </Typography>
                </Box>

              </Box>
            </AdminSectionCard>
          </Grid>
        </Grid>
      </form>
    </AdminPageShell>
  );
}
