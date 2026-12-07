"use client";

import { useEffect, useMemo, useState } from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import TableSortLabel from "@mui/material/TableSortLabel";
import Typography from "@mui/material/Typography";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import {
  AdminDialog,
  AdminLoadingState,
  AdminTableContainer,
  AdminPageHeader,
  AdminPageShell,
  AdminPrimaryButton,
  AdminSearchField,
  AdminSecondaryButton,
  AdminSectionCard,
  AdminSelectField,
  AdminStatusChip,
  AdminToolbar,
} from "@/components/admin/AdminUI";
import { identityApi } from "@/services/identityApi";
import { getApiErrorMessage } from "@/services/errorMessage";
import { getPaginationItemAriaLabel, shortId } from "@/lib/format";
import { useGlobalNotification } from "@/components/common/NotificationPopup";
import { filterAdminUsers } from "@/app/admin/adminHelpers";

const typeOptions = [
  { value: "all", label: "Tất cả" },
  { value: "CARRIER", label: "Chủ xe" },
  { value: "SHIPPER", label: "Chủ hàng" },
  { value: "DRIVER", label: "Tài xế" },
  { value: "ADMIN", label: "Admin" },
];

const statusOptions = [
  { value: "all", label: "Tất cả" },
  { value: "ACTIVE", label: "Hoạt động" },
  { value: "INACTIVE", label: "Ngừng hoạt động" },
  { value: "BLOCKED", label: "Đã khóa" },
];

const typeLabels = Object.fromEntries(
  typeOptions.map((item) => [item.value, item.label]),
);

const verificationLabels = {
  PENDING: "Chờ duyệt",
  VERIFIED: "Đã xác minh",
  REJECTED: "Từ chối",
  EXPIRED: "Hết hạn",
  NOT_SUBMITTED: "Chưa nộp",
};

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString("vi-VN") : "Chưa cập nhật";

function StatusChip({ user }) {
  const status = String(user?.status || "").toUpperCase();
  const designs = {
    ACTIVE: ["Hoạt động", "success"],
    INACTIVE: ["Ngừng hoạt động", "warning"],
    BLOCKED: ["Đã khóa", "danger"],
  };
  const [label, tone] = designs[status] || [status || "Chưa rõ", "neutral"];
  return <AdminStatusChip label={label} tone={tone} />;
}

export default function AdminUsersPage() {
  const notify = useGlobalNotification();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [order, setOrder] = useState("asc");
  const [orderBy, setOrderBy] = useState("displayName");

  useEffect(() => {
    let active = true;
    identityApi
      .listAdminAccounts()
      .then((items) => {
        if (active) setUsers(Array.isArray(items) ? items : []);
      })
      .catch((error) => {
        if (active) {
          notify.error(
            getApiErrorMessage(
              error,
              "Không thể tải danh sách người dùng. Vui lòng thử lại.",
            ),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [notify]);

  const filteredUsers = useMemo(
    () => filterAdminUsers(users, { searchQuery, filterType, filterStatus }),
    [filterStatus, filterType, searchQuery, users],
  );

  const sortedUsers = useMemo(() => {
    return [...filteredUsers].sort((a, b) => {
      const comparison = String(a[orderBy] || "").localeCompare(
        String(b[orderBy] || ""),
        "vi",
      );
      return order === "desc" ? -comparison : comparison;
    });
  }, [filteredUsers, order, orderBy]);

  const paginatedUsers = sortedUsers.slice(
    page * rowsPerPage,
    page * rowsPerPage + rowsPerPage,
  );

  const handleRequestSort = (property) => {
    const isAsc = orderBy === property && order === "asc";
    setOrder(isAsc ? "desc" : "asc");
    setOrderBy(property);
  };

  const openUserDialog = (user) => {
    setSelectedUser(user);
    setOpenDialog(true);
  };

  const handleStatusChange = async (status) => {
    if (!selectedUser) return;
    setActionLoading(true);
    try {
      const updated = await identityApi.updateAdminAccountStatus(
        selectedUser.id,
        status,
      );
      setUsers((current) =>
        current.map((user) => (user.id === updated.id ? updated : user)),
      );
      setSelectedUser(updated);
      notify.success("Đã cập nhật trạng thái tài khoản.");
    } catch (error) {
      notify.error(
        getApiErrorMessage(
          error,
          "Không thể cập nhật trạng thái tài khoản. Vui lòng thử lại.",
        ),
      );
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <AdminPageShell>
        <AdminLoadingState label="Đang tải người dùng..." />
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Quản lý người dùng & eKYC"
        subtitle="Theo dõi và quản lý tài khoản chủ hàng, chủ xe và tài xế trên hệ thống."
        breadcrumbs={[
          { label: "Tổng quan", path: "/admin" },
          { label: "Người dùng" },
        ]}
      />
      <AdminSectionCard sx={{ flex: 1 }}>
        <AdminToolbar
          title="Danh sách người dùng"
          subtitle={`${filteredUsers.length} hồ sơ phù hợp`}
        >
          <AdminSearchField
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              setPage(0);
            }}
            placeholder="Tìm tên, email, mã hồ sơ..."
          />
          <AdminSelectField
            name="roleFilter"
            ariaLabel="Lọc vai trò"
            value={filterType}
            onChange={(event) => {
              setFilterType(event.target.value);
              setPage(0);
            }}
            options={typeOptions}
          />
          <AdminSelectField
            name="statusFilter"
            ariaLabel="Lọc trạng thái"
            value={filterStatus}
            onChange={(event) => {
              setFilterStatus(event.target.value);
              setPage(0);
            }}
            options={statusOptions}
            minWidth={175}
          />
        </AdminToolbar>
        <AdminTableContainer minWidth={960}>
          <Table aria-label="Danh sách người dùng">
            <TableHead sx={{ bgcolor: "rgba(27, 73, 101, 0.04)" }}>
              <TableRow>
                {[
                  { id: "displayName", label: "Người dùng" },
                  { id: "email", label: "Liên hệ" },
                  { id: "role", label: "Vai trò" },
                  { id: "registeredAt", label: "Ngày đăng ký" },
                  { id: "status", label: "Trạng thái" },
                ].map((column) => (
                  <TableCell
                    key={column.id}
                    sx={{ fontWeight: 600, color: "text.secondary" }}
                  >
                    <TableSortLabel
                      active={orderBy === column.id}
                      direction={orderBy === column.id ? order : "asc"}
                      onClick={() => handleRequestSort(column.id)}
                    >
                      {column.label}
                    </TableSortLabel>
                  </TableCell>
                ))}
                <TableCell
                  align="right"
                  sx={{ fontWeight: 600, color: "text.secondary" }}
                >
                  Hành động
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paginatedUsers.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell>
                    <Box
                      sx={{ display: "flex", alignItems: "center", gap: 1.5 }}
                    >
                      <Avatar
                        sx={{
                          bgcolor: "primary.main",
                          width: 38,
                          height: 38,
                          fontWeight: 700,
                        }}
                      >
                        {row.displayName?.[0] || "?"}
                      </Avatar>
                      <Box>
                        <Typography
                          variant="body2"
                          sx={{ color: "primary.main", fontWeight: 700 }}
                        >
                          {row.displayName}
                        </Typography>
                        <Typography
                          variant="caption"
                          title={row.id}
                          sx={{ color: "text.secondary", fontWeight: 600, fontFamily: "monospace" }}
                        >
                          #{shortId(row.id)}
                        </Typography>
                      </Box>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {row.email || "Chưa có email"}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: "text.secondary" }}
                    >
                      {row.phone}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <AdminStatusChip
                      label={typeLabels[row.role] || row.role}
                      tone="neutral"
                    />
                  </TableCell>
                  <TableCell sx={{ color: "text.secondary" }}>
                    {formatDate(row.registeredAt)}
                  </TableCell>
                  <TableCell>
                    <StatusChip user={row} />
                    {row.verificationStatus && (
                      <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 0.5 }}>
                        Xác minh: {verificationLabels[row.verificationStatus] || row.verificationStatus}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <IconButton
                      size="small"
                      onClick={() => openUserDialog(row)}
                      aria-label={`Xem ${row.displayName}`}
                    >
                      <VisibilityOutlinedIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
              {paginatedUsers.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    align="center"
                    sx={{ py: 6, color: "text.secondary" }}
                  >
                    Không có hồ sơ phù hợp.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </AdminTableContainer>
        <TablePagination
          rowsPerPageOptions={[5, 10, 25]}
          component="div"
          count={filteredUsers.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={(_, nextPage) => setPage(nextPage)}
          onRowsPerPageChange={(event) => {
            setRowsPerPage(parseInt(event.target.value, 10));
            setPage(0);
          }}
          labelRowsPerPage="Số dòng mỗi trang:"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} trên tổng ${count}`}
          getItemAriaLabel={getPaginationItemAriaLabel}
          SelectProps={{ inputProps: { id: "admin-users-rows-per-page", name: "rowsPerPage", "aria-label": "Số dòng mỗi trang" } }}
        />
      </AdminSectionCard>

      <AdminDialog
        open={openDialog}
        onClose={() => setOpenDialog(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle
          sx={{ borderBottom: "1px solid", borderColor: "divider", py: 2 }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <Avatar
              sx={{
                bgcolor: "rgba(27, 73, 101, 0.08)",
                color: "primary.main",
                fontWeight: 700,
              }}
            >
              {selectedUser?.displayName?.[0] || "?"}
            </Avatar>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                Chi tiết tài khoản
              </Typography>
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                {selectedUser?.displayName}
              </Typography>
            </Box>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ pt: 3 }}>
          {selectedUser && (
            <Grid container spacing={3}>
              <Grid item xs={12} md={6}>
                <Typography
                  variant="subtitle2"
                  sx={{ color: "text.secondary", fontWeight: 700, mb: 1.5 }}
                >
                  Thông tin tài khoản
                </Typography>
                <Box
                  sx={{
                    p: 2,
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: "10px",
                  }}
                >
                  {[
                    ["Tên hiển thị", selectedUser.displayName],
                    ["Email", selectedUser.email || "Chưa có"],
                    ["Số điện thoại", selectedUser.phone],
                    [
                      "Vai trò",
                      typeLabels[selectedUser.role] || selectedUser.role,
                    ],
                    ["Ngày đăng ký", formatDate(selectedUser.registeredAt)],
                  ].map(([label, value]) => (
                    <Box
                      key={label}
                      sx={{
                        py: 1,
                        borderBottom: "1px solid",
                        borderColor: "divider",
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{ color: "text.secondary", fontWeight: 600 }}
                      >
                        {label}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {value}
                      </Typography>
                    </Box>
                  ))}
                  <Box sx={{ pt: 1.25 }}>
                    <Typography
                      variant="caption"
                      sx={{
                        color: "text.secondary",
                        fontWeight: 600,
                        display: "block",
                        mb: 0.75,
                      }}
                    >
                      Trạng thái tài khoản
                    </Typography>
                    <StatusChip user={selectedUser} />
                  </Box>
                </Box>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography
                  variant="subtitle2"
                  sx={{ color: "text.secondary", fontWeight: 700, mb: 1.5 }}
                >
                  Dữ liệu xác minh
                </Typography>
                <Box
                  sx={{
                    p: 2,
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: "10px",
                  }}
                >
                  <Typography variant="body2">
                    Trạng thái eKYC/doanh nghiệp:{" "}
                    <strong>
                      {verificationLabels[selectedUser.verificationStatus] || selectedUser.verificationStatus || "Chưa có dữ liệu"}
                    </strong>
                  </Typography>
                  <Typography variant="body2" sx={{ mt: 1 }}>
                    Doanh nghiệp:{" "}
                    <strong>
                      {selectedUser.companyName || "Cá nhân hoặc chưa khai báo"}
                    </strong>
                  </Typography>
                </Box>
              </Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions
          sx={{ p: 2, borderTop: "1px solid", borderColor: "divider" }}
        >
          <AdminSecondaryButton onClick={() => setOpenDialog(false)}>
            Đóng
          </AdminSecondaryButton>
          {selectedUser && selectedUser.status !== "ACTIVE" && (
            <AdminPrimaryButton
              disabled={actionLoading}
              onClick={() => handleStatusChange("ACTIVE")}
            >
              {actionLoading ? "Đang cập nhật..." : "Kích hoạt tài khoản"}
            </AdminPrimaryButton>
          )}
          {selectedUser && selectedUser.status === "ACTIVE" && (
            <AdminPrimaryButton
              disabled={actionLoading}
              onClick={() => handleStatusChange("BLOCKED")}
              sx={{
                bgcolor: "error.main",
                "&:hover": { bgcolor: "error.dark" },
              }}
            >
              {actionLoading ? "Đang cập nhật..." : "Khóa tài khoản"}
            </AdminPrimaryButton>
          )}
        </DialogActions>
      </AdminDialog>
    </AdminPageShell>
  );
}
