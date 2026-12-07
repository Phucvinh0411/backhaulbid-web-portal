"use client";

import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputAdornment from "@mui/material/InputAdornment";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";
import SaveIcon from "@mui/icons-material/Save";

import {
  AdminPageHeader,
  AdminPageShell,
  AdminPrimaryButton,
  AdminSectionCard,
} from "@/components/admin/AdminUI";
import { getAdminSettings, saveAdminSettings } from "@/services/adminSettingsApi";
import { useGlobalNotification } from "@/components/common/NotificationPopup";
import { formatMoney } from "@/lib/format";
import SettingRow from "@/app/admin/settings/SettingRow";
import {
  normalizeNumericSettingInput,
  validateAuctionSettings,
} from "@/app/admin/settings/settingsValidation";

const INITIAL_VALUES = {
  defaultAuctionTime: "",
  minBidIncrement: "",
  autoExtend: false,
  extendDuration: "",
  paymentDeadline: "",
};

export default function AuctionSettingsPage() {
  const notify = useGlobalNotification();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getAdminSettings("auction")
      .then((response) => {
        if (!active) return;
        const loaded = response.values || {};
        setValues({
          defaultAuctionTime: normalizeNumericSettingInput(loaded.defaultAuctionTime),
          minBidIncrement: normalizeNumericSettingInput(loaded.minBidIncrement),
          autoExtend: loaded.autoExtend === true,
          extendDuration: normalizeNumericSettingInput(loaded.extendDuration),
          paymentDeadline: normalizeNumericSettingInput(loaded.paymentDeadline),
        });
      })
      .catch(() => active && notify.error("Không tải được luật đấu giá từ API."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [notify]);

  const updateField = (field, nextValue) => {
    setValues((current) => ({ ...current, [field]: nextValue }));
    setErrors((current) => (current[field] ? { ...current, [field]: "" } : current));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const validation = validateAuctionSettings(values);
    if (!validation.isValid) {
      setErrors(validation.errors);
      notify.warning("Vui lòng kiểm tra lại các thông số luật đấu giá.");
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await saveAdminSettings("auction", validation.sanitized);
      setValues({
        defaultAuctionTime: String(validation.sanitized.defaultAuctionTime),
        minBidIncrement: String(validation.sanitized.minBidIncrement),
        autoExtend: validation.sanitized.autoExtend,
        extendDuration: String(validation.sanitized.extendDuration),
        paymentDeadline: String(validation.sanitized.paymentDeadline),
      });
      notify.success("Đã lưu luật đấu giá.");
    } catch {
      notify.error("Không thể lưu luật đấu giá.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminPageShell>
      <form onSubmit={handleSave} noValidate>
        <AdminPageHeader
          title="Luật đấu giá"
          subtitle="Thiết lập thời gian mặc định, bước giá tối thiểu và quy tắc gia hạn cho các phiên đấu giá ngược."
          breadcrumbs={[
            { label: "Tổng quan", path: "/admin" },
            { label: "Cài đặt", path: "/admin/settings" },
            { label: "Luật đấu giá" },
          ]}
          action={
            <AdminPrimaryButton type="submit" disabled={loading || saving} startIcon={<SaveIcon />}>
              Lưu thay đổi
            </AdminPrimaryButton>
          }
        />

        <Grid container spacing={3} sx={{ mt: 2 }}>
          {/* Cấu hình luật Form */}
          <Grid item xs={12} lg={8}>
            <AdminSectionCard title="Cấu hình quy tắc" subtitle="Thiết lập cơ chế tính giá và thời gian của phiên thầu">
              <Box sx={{ p: { xs: 2.5, md: 3.5 } }}>
                <SettingRow label="Thời gian đếm ngược mặc định" helper="Áp dụng khi tạo phiên mới (Đơn vị: phút)">
                  <TextField
                    name="defaultAuctionTime"
                    type="number"
                    required
                    value={values.defaultAuctionTime}
                    onChange={(event) => updateField("defaultAuctionTime", event.target.value)}
                    error={Boolean(errors.defaultAuctionTime)}
                    helperText={errors.defaultAuctionTime}
                    inputProps={{ min: 1, max: 43200, step: 1 }}
                    fullWidth
                    size="small"
                    disabled={loading}
                  />
                </SettingRow>
                
                <Divider sx={{ my: 1 }} />
                
                <SettingRow label="Bước giá tối thiểu" helper="Khoảng cách tối thiểu giữa 2 lần đặt giá">
                  <TextField
                    name="minBidIncrement"
                    type="number"
                    required
                    value={values.minBidIncrement}
                    onChange={(event) => updateField("minBidIncrement", event.target.value)}
                    error={Boolean(errors.minBidIncrement)}
                    helperText={errors.minBidIncrement}
                    inputProps={{ min: 1, step: 1000 }}
                    fullWidth
                    size="small"
                    InputProps={{ endAdornment: <InputAdornment position="end">₫</InputAdornment> }}
                    disabled={loading}
                  />
                </SettingRow>
                
                <Divider sx={{ my: 1 }} />
                
                <SettingRow label="Gia hạn tự động" helper="Cộng thêm thời gian nếu có lượt đặt giá cuối phiên">
                  <FormControlLabel
                    control={
                      <Switch
                        name="autoExtend"
                        checked={Boolean(values.autoExtend)}
                        onChange={(event) => updateField("autoExtend", event.target.checked)}
                        inputProps={{ "aria-label": "Kích hoạt tự động gia hạn" }}
                        color="primary"
                        disabled={loading}
                      />
                    }
                    label="Kích hoạt tự động gia hạn"
                    sx={{ "& .MuiFormControlLabel-label": { fontSize: "0.85rem", fontWeight: 600 } }}
                  />
                </SettingRow>

                <Divider sx={{ my: 1 }} />

                <SettingRow label="Thời gian gia hạn cộng thêm" helper="Thời gian cộng thêm khi kích hoạt gia hạn (phút)">
                  <TextField
                    name="extendDuration"
                    type="number"
                    required={Boolean(values.autoExtend)}
                    value={values.extendDuration}
                    onChange={(event) => updateField("extendDuration", event.target.value)}
                    error={Boolean(errors.extendDuration)}
                    helperText={errors.extendDuration}
                    inputProps={{ min: values.autoExtend ? 1 : 0, max: 1440, step: 1 }}
                    fullWidth
                    size="small"
                    disabled={loading}
                  />
                </SettingRow>

                <Divider sx={{ my: 1 }} />

                <SettingRow label="Thời hạn thanh toán" helper="Thời gian tối đa để chủ hàng thanh toán sau khi chốt thầu (giờ)">
                  <TextField
                    name="paymentDeadline"
                    type="number"
                    required
                    value={values.paymentDeadline}
                    onChange={(event) => updateField("paymentDeadline", event.target.value)}
                    error={Boolean(errors.paymentDeadline)}
                    helperText={errors.paymentDeadline}
                    inputProps={{ min: 1, max: 720, step: 1 }}
                    fullWidth
                    size="small"
                    disabled={loading}
                  />
                </SettingRow>
              </Box>
            </AdminSectionCard>
          </Grid>

          {/* Quy trình đấu giá ngược Visualized */}
          <Grid item xs={12} lg={4}>
            <AdminSectionCard title="Cơ chế Đấu giá ngược" subtitle="Trực quan hóa luồng vận hành của luật thầu">
              <Box sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 3 }}>
                
                {/* Step 1 */}
                <Box sx={{ display: "flex", gap: 2 }}>
                  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <Box sx={{ width: 28, height: 28, borderRadius: "50%", bgcolor: "primary.main", color: "white", display: "grid", placeItems: "center", fontSize: "0.75rem", fontWeight: 700 }}>
                      1
                    </Box>
                    <Box sx={{ w: 2, flex: 1, borderLeft: "2px dashed", borderColor: "divider", my: 0.5 }} />
                  </Box>
                  <Box sx={{ pb: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "text.primary" }}>
                      Tạo & Khởi chạy phiên
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      {`Chủ hàng đưa ra mức giá trần. Phiên đếm ngược từ ${Number(normalizeNumericSettingInput(values.defaultAuctionTime)) || 30} phút bắt đầu.`}
                    </Typography>
                  </Box>
                </Box>

                {/* Step 2 */}
                <Box sx={{ display: "flex", gap: 2 }}>
                  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <Box sx={{ width: 28, height: 28, borderRadius: "50%", bgcolor: "primary.main", color: "white", display: "grid", placeItems: "center", fontSize: "0.75rem", fontWeight: 700 }}>
                      2
                    </Box>
                    <Box sx={{ w: 2, flex: 1, borderLeft: "2px dashed", borderColor: "divider", my: 0.5 }} />
                  </Box>
                  <Box sx={{ pb: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "text.primary" }}>
                      Đấu giá công khai
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      {`Nhà xe đặt giá thấp dần. Giá sau phải thấp hơn giá trước ít nhất ${formatMoney(Number(normalizeNumericSettingInput(values.minBidIncrement)) || 50000)}.`}
                    </Typography>
                  </Box>
                </Box>

                {/* Step 3 */}
                <Box sx={{ display: "flex", gap: 2 }}>
                  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <Box sx={{ width: 28, height: 28, borderRadius: "50%", bgcolor: "primary.main", color: "white", display: "grid", placeItems: "center", fontSize: "0.75rem", fontWeight: 700 }}>
                      3
                    </Box>
                    <Box sx={{ w: 2, flex: 1, borderLeft: "2px dashed", borderColor: "divider", my: 0.5 }} />
                  </Box>
                  <Box sx={{ pb: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "text.primary" }}>
                      Gia hạn cuối phiên
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      {`Nếu có lượt đặt giá trong 5 phút cuối, phiên tự động cộng thêm ${Number(normalizeNumericSettingInput(values.extendDuration)) || 5} phút đếm ngược.`}
                    </Typography>
                  </Box>
                </Box>

                {/* Step 4 */}
                <Box sx={{ display: "flex", gap: 2 }}>
                  <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <Box sx={{ width: 28, height: 28, borderRadius: "50%", bgcolor: "success.main", color: "white", display: "grid", placeItems: "center", fontSize: "0.75rem", fontWeight: 700 }}>
                      ✓
                    </Box>
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "success.main" }}>
                      Khớp lệnh & Thanh toán
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      {`Nhà xe có giá thấp nhất trúng thầu. Chủ hàng thanh toán trong vòng ${Number(normalizeNumericSettingInput(values.paymentDeadline)) || 24} giờ.`}
                    </Typography>
                  </Box>
                </Box>

              </Box>
            </AdminSectionCard>
          </Grid>
        </Grid>
      </form>
    </AdminPageShell>
  );
}
