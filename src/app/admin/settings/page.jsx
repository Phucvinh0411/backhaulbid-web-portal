"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import SaveIcon from "@mui/icons-material/Save";
import CircleIcon from "@mui/icons-material/Circle";
import DnsOutlinedIcon from "@mui/icons-material/DnsOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import { getAdminSettings, getGatewayHealth, saveAdminSettings } from "@/services/adminSettingsApi";

import {
  AdminPageHeader,
  AdminPageShell,
  AdminPrimaryButton,
  AdminSectionCard,
} from "@/components/admin/AdminUI";
import { useGlobalNotification } from "@/components/common/NotificationPopup";
import SettingRow from "@/app/admin/settings/SettingRow";
import { validateGeneralSettings } from "@/app/admin/settings/settingsValidation";

const INITIAL_VALUES = {
  platformName: "",
  systemEmail: "",
  supportPhone: "",
  timezone: "",
  maintenanceMode: false,
};

export default function AdminSettingsPage() {
  const notify = useGlobalNotification();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [serverHealth, setServerHealth] = useState(null);
  const isHttps = useSyncExternalStore(
    () => () => {},
    () => window.location.protocol === "https:",
    () => null,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getAdminSettings("general")
      .then((response) => {
        if (!active) return;
        const loaded = response.values || {};
        setValues({
          platformName: loaded.platformName ?? "",
          systemEmail: loaded.systemEmail ?? "",
          supportPhone: loaded.supportPhone ?? "",
          timezone: loaded.timezone ?? "",
          maintenanceMode: Boolean(loaded.maintenanceMode),
        });
      })
      .catch(() => active && notify.error("Không tải được cấu hình chung từ API."))
      .finally(() => active && setLoading(false));
    getGatewayHealth()
      .then((response) => active && setServerHealth(response?.status === "UP"))
      .catch(() => active && setServerHealth(false));
    return () => { active = false; };
  }, [notify]);

  const updateField = (field, nextValue) => {
    setValues((current) => ({ ...current, [field]: nextValue }));
    setErrors((current) => (current[field] ? { ...current, [field]: "" } : current));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const validation = validateGeneralSettings(values);
    if (!validation.isValid) {
      setErrors(validation.errors);
      notify.warning("Vui lòng kiểm tra lại các thông tin cấu hình chung.");
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await saveAdminSettings("general", validation.sanitized);
      setValues(validation.sanitized);
      notify.success("Đã lưu cấu hình chung.");
    } catch {
      notify.error("Không thể lưu cấu hình chung.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminPageShell>
      <form onSubmit={handleSave} noValidate>
        <AdminPageHeader
          title="Cài đặt hệ thống"
          subtitle="Quản lý các thông số cấu hình cơ bản, múi giờ và trạng thái bảo trì của nền tảng."
          breadcrumbs={[
            { label: "Tổng quan", path: "/admin" },
            { label: "Cài đặt" },
            { label: "Cấu hình chung" },
          ]}
          action={
            <AdminPrimaryButton type="submit" disabled={loading || saving} startIcon={<SaveIcon />}>
              Lưu thay đổi
            </AdminPrimaryButton>
          }
        />

        <Grid container spacing={3} sx={{ mt: 2 }}>
          {/* Cấu hình chung Form */}
          <Grid item xs={12} lg={8}>
            <AdminSectionCard title="Cấu hình hệ thống" subtitle="Các cài đặt cốt lõi toàn nền tảng">
              <Box sx={{ p: { xs: 2.5, md: 3.5 } }}>
                <SettingRow label="Tên nền tảng" helper="Hiển thị trên tiêu đề và email gửi đi">
                  <TextField
                    name="platformName"
                    required
                    value={values.platformName}
                    onChange={(event) => updateField("platformName", event.target.value)}
                    error={Boolean(errors.platformName)}
                    helperText={errors.platformName}
                    inputProps={{ maxLength: 120 }}
                    fullWidth
                    size="small"
                    disabled={loading}
                  />
                </SettingRow>
                
                <Divider sx={{ my: 1 }} />
                
                <SettingRow label="Email hệ thống" helper="Địa chỉ email dùng gửi thông báo tự động">
                  <TextField
                    name="systemEmail"
                    type="email"
                    required
                    value={values.systemEmail}
                    onChange={(event) => updateField("systemEmail", event.target.value)}
                    error={Boolean(errors.systemEmail)}
                    helperText={errors.systemEmail}
                    fullWidth
                    size="small"
                    disabled={loading}
                  />
                </SettingRow>
                
                <Divider sx={{ my: 1 }} />
                
                <SettingRow label="Hotline hỗ trợ" helper="Tổng đài chăm sóc khách hàng 24/7">
                  <TextField
                    name="supportPhone"
                    type="tel"
                    required
                    value={values.supportPhone}
                    onChange={(event) => updateField("supportPhone", event.target.value)}
                    error={Boolean(errors.supportPhone)}
                    helperText={errors.supportPhone}
                    fullWidth
                    size="small"
                    disabled={loading}
                  />
                </SettingRow>
                
                <Divider sx={{ my: 1 }} />

                <SettingRow label="Múi giờ hệ thống" helper="Thời gian áp dụng cho các phiên đấu giá">
                  <TextField
                    name="timezone"
                    required
                    value={values.timezone}
                    onChange={(event) => updateField("timezone", event.target.value)}
                    error={Boolean(errors.timezone)}
                    helperText={errors.timezone}
                    select
                    fullWidth
                    size="small"
                    disabled={loading}
                  >
                    <MenuItem value="GMT+7">Hà Nội, Băng Cốc, Jakarta (GMT+7)</MenuItem>
                    <MenuItem value="GMT+8">Singapore, Bắc Kinh, Manila (GMT+8)</MenuItem>
                    <MenuItem value="GMT+0">Giờ chuẩn quốc tế (GMT+0)</MenuItem>
                  </TextField>
                </SettingRow>

                <Divider sx={{ my: 1 }} />

                <SettingRow label="Chế độ bảo trì" helper="Chặn truy cập từ phía người dùng để nâng cấp">
                  <FormControlLabel
                    control={
                      <Switch
                        checked={values.maintenanceMode}
                        onChange={(e) => updateField("maintenanceMode", e.target.checked)}
                        inputProps={{ "aria-label": "Bật hoặc tắt chế độ bảo trì" }}
                        color="error"
                        disabled={loading}
                      />
                    }
                    label={values.maintenanceMode ? "Đang bật (Chỉ admin truy cập)" : "Đang tắt (Hoạt động bình thường)"}
                    sx={{ "& .MuiFormControlLabel-label": { fontSize: "0.85rem", fontWeight: 600, color: values.maintenanceMode ? "error.main" : "text.secondary" } }}
                  />
                </SettingRow>
              </Box>
            </AdminSectionCard>
          </Grid>

          {/* Trạng thái máy chủ / Server status info */}
          <Grid item xs={12} lg={4}>
            <AdminSectionCard title="Trạng thái máy chủ" subtitle="Giám sát kết nối và tình trạng vận hành">
              <Box sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 3.5 }}>
                
                {/* Status indicator */}
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 2, bgcolor: "rgba(16, 185, 129, 0.06)", border: "1px solid rgba(16, 185, 129, 0.15)", borderRadius: 3 }}>
                  <CircleIcon color={serverHealth ? "success" : "disabled"} sx={{ fontSize: 14, animation: serverHealth ? "pulse 2s infinite" : "none" }} />
                  <Box>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "emerald.700", lineHeight: 1.2 }}>
                      {serverHealth === null ? "Đang kiểm tra hệ thống" : serverHealth ? "Hệ thống đang hoạt động" : "Không kết nối được máy chủ"}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      Trạng thái được cập nhật trực tiếp từ cổng kết nối hệ thống
                    </Typography>
                  </Box>
                </Box>

                {/* Service probe status */}
                <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                    <DnsOutlinedIcon sx={{ color: "text.secondary", fontSize: 20 }} />
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                        Kết nối dịch vụ nền tảng
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {serverHealth === null ? "Đang kiểm tra..." : serverHealth ? "Hệ thống sẵn sàng hoạt động" : "Không kết nối"}
                      </Typography>
                    </Box>
                  </Box>

                  <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                    <ShieldOutlinedIcon sx={{ color: "text.secondary", fontSize: 20 }} />
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                        Chứng chỉ SSL / Giao thức
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600, color: "success.main" }}>
                        {isHttps === null
                          ? "Đang kiểm tra..."
                          : isHttps
                            ? "HTTPS / TLS đang kích hoạt"
                            : "HTTP nội bộ"}
                      </Typography>
                    </Box>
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
