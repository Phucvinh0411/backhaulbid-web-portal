import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildAccountLabelMap,
  fetchAllPages,
  filterAdminUsers,
  filterAdminWithdrawals,
  filterBusinessVerifications,
  getFleetReviewHeading,
} from "./adminHelpers.js";
import {
  normalizeNumericSettingInput,
  validateAuctionSettings,
  validateGeneralSettings,
  validatePaymentSettings,
} from "./settings/settingsValidation.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = path.resolve(__dirname, "../..");

describe("admin queue filters, cross-page fetching, and settings validations", () => {
  it("filters admin users independently by role, account status (ACTIVE/INACTIVE/BLOCKED), and search query", () => {
    const users = [
      { id: "u1", displayName: "Công ty Phúc An", email: "phucan@example.com", phone: "0901", role: "CARRIER", status: "ACTIVE", verificationStatus: "VERIFIED" },
      { id: "u2", displayName: "Nguyễn Văn B", email: "b@example.com", phone: "0902", role: "SHIPPER", status: "INACTIVE", verificationStatus: "PENDING" },
      { id: "u3", displayName: "Tài xế C", email: "c@example.com", phone: "0903", role: "DRIVER", status: "BLOCKED", verificationStatus: "VERIFIED" },
      { id: "u4", displayName: "Quản trị D", email: "admin@example.com", phone: "0904", role: "ADMIN", status: "ACTIVE" },
    ];

    assert.deepEqual(
      filterAdminUsers(users, { filterType: "CARRIER" }).map((u) => u.id),
      ["u1"],
    );
    assert.deepEqual(
      filterAdminUsers(users, { filterStatus: "ACTIVE" }).map((u) => u.id),
      ["u1", "u4"],
    );
    assert.deepEqual(
      filterAdminUsers(users, { filterStatus: "INACTIVE" }).map((u) => u.id),
      ["u2"],
    );
    assert.deepEqual(
      filterAdminUsers(users, { filterStatus: "BLOCKED" }).map((u) => u.id),
      ["u3"],
    );
    assert.deepEqual(
      filterAdminUsers(users, { filterType: "DRIVER", filterStatus: "BLOCKED", searchQuery: "0903" }).map((u) => u.id),
      ["u3"],
    );
    assert.deepEqual(
      filterAdminUsers(users, { filterType: "SHIPPER", filterStatus: "BLOCKED" }),
      [],
    );
  });

  it("collects all pages across 1-based and 0-based APIs and searches withdrawals by accountHolderName and resolved accountLabels", async () => {
    const pages1Based = {
      1: { data: [{ id: "w1", accountId: "acc-1", accountHolderName: "CONG TY PHUC AN", bankName: "ACB", maskedBankAccountNumber: "****1111" }], page: 1, totalItems: 2, totalPages: 2 },
      2: { data: [{ id: "w2", accountId: "acc-2", accountHolderName: "TRAN VAN B", bankName: "VCB", maskedBankAccountNumber: "****2222" }], page: 2, totalItems: 2, totalPages: 2 },
    };
    const collected1 = await fetchAllPages({
      firstPage: 1,
      pageSize: 100,
      fetchPage: async (page) => pages1Based[page],
      extractItems: (res) => res.data,
      extractMeta: (res) => res,
    });
    assert.equal(collected1.totalItems, 2);
    assert.equal(collected1.items.length, 2);

    const pages0Based = {
      0: { items: [{ id: "bv-1", companyName: "Công ty Phúc An", contactEmail: "pa@test.vn", taxCode: "0312345678" }], totalItems: 2, totalPages: 2 },
      1: { items: [{ id: "bv-2", companyName: "Vận tải Minh Long", contactEmail: "ml@test.vn", taxCode: "0109876543" }], totalItems: 2, totalPages: 2 },
    };
    const collected0 = await fetchAllPages({
      firstPage: 0,
      pageSize: 100,
      fetchPage: async (page) => pages0Based[page],
      extractItems: (res) => res.items,
      extractMeta: (res) => res,
    });
    assert.equal(collected0.items.length, 2);

    const accountLabels = buildAccountLabelMap([
      { id: "acc-1", displayName: "Nguyễn Văn A", companyName: "Công ty Phúc An" },
      { id: "acc-2", displayName: "Trần Văn B", companyName: "Vận tải Sao Mai" },
    ]);
    assert.equal(accountLabels["acc-1"], "Nguyễn Văn A · Công ty Phúc An");

    assert.deepEqual(
      filterAdminWithdrawals(collected1.items, "PHÚC AN", accountLabels).map((w) => w.id),
      ["w1"],
    );
    assert.deepEqual(
      filterAdminWithdrawals(collected1.items, "Sao Mai", accountLabels).map((w) => w.id),
      ["w2"],
    );
  });

  it("filters business verifications by company name, email, and tax code", () => {
    const rows = [
      { id: "b1", companyName: "Công ty Vận tải Hoàng Hà", contactEmail: "hoangha@logistics.vn", taxCode: "0301122334" },
      { id: "b2", companyName: "Công ty Phúc An", contactEmail: "contact@phucan.vn", taxCode: "0109988776" },
    ];
    assert.deepEqual(filterBusinessVerifications(rows, "hoangha@logistics.vn").map((r) => r.id), ["b1"]);
    assert.deepEqual(filterBusinessVerifications(rows, "0109988776").map((r) => r.id), ["b2"]);
    assert.deepEqual(filterBusinessVerifications(rows, "PHÚC AN").map((r) => r.id), ["b2"]);
  });

  it("maps fleet verification statuses to dynamic Vietnamese headings", () => {
    assert.equal(getFleetReviewHeading("PENDING"), "Hồ sơ chờ duyệt");
    assert.equal(getFleetReviewHeading("VERIFIED"), "Hồ sơ đã duyệt");
    assert.equal(getFleetReviewHeading("REJECTED"), "Hồ sơ bị từ chối");
    assert.equal(getFleetReviewHeading("ALL"), "Tất cả hồ sơ");
  });

  it("validates general, auction, and payment admin settings forms cleanly", () => {
    const validGeneral = validateGeneralSettings({
      platformName: "BackHaulBid",
      systemEmail: "noreply@backhaulbid.vn",
      supportPhone: "1900 8899",
      timezone: "GMT+7",
      maintenanceMode: false,
    });
    assert.equal(validGeneral.isValid, true);

    const invalidGeneral = validateGeneralSettings({
      platformName: "",
      systemEmail: "not-an-email",
      supportPhone: "123",
      timezone: "",
    });
    assert.equal(invalidGeneral.isValid, false);
    assert.ok(invalidGeneral.errors.platformName);
    assert.ok(invalidGeneral.errors.systemEmail);
    assert.ok(invalidGeneral.errors.supportPhone);
    assert.ok(invalidGeneral.errors.timezone);

    const validAuction = validateAuctionSettings({
      defaultAuctionTime: "30",
      minBidIncrement: "50000",
      autoExtend: true,
      extendDuration: "5",
      paymentDeadline: "24",
    });
    assert.equal(validAuction.isValid, true);
    assert.equal(validAuction.sanitized.defaultAuctionTime, 30);

    const invalidAuction = validateAuctionSettings({
      defaultAuctionTime: "0",
      minBidIncrement: "-100",
      autoExtend: true,
      extendDuration: "0",
      paymentDeadline: "1.5",
    });
    assert.equal(invalidAuction.isValid, false);
    assert.ok(invalidAuction.errors.defaultAuctionTime);
    assert.ok(invalidAuction.errors.minBidIncrement);
    assert.ok(invalidAuction.errors.extendDuration);
    assert.ok(invalidAuction.errors.paymentDeadline);

    const validPayment = validatePaymentSettings({
      commissionRate: "5",
      minDepositShipper: "1000000",
      minDepositCarrier: "500000",
      paymentGateway: "vnpay",
      maxWithdrawLimit: "50000000",
    });
    assert.equal(validPayment.isValid, true);

    const invalidPayment = validatePaymentSettings({
      commissionRate: "120",
      minDepositShipper: "0",
      minDepositCarrier: "-500",
      paymentGateway: "",
      maxWithdrawLimit: "",
    });
    assert.equal(invalidPayment.isValid, false);
    assert.ok(invalidPayment.errors.commissionRate);
    assert.ok(invalidPayment.errors.minDepositShipper);
    assert.ok(invalidPayment.errors.minDepositCarrier);
    assert.ok(invalidPayment.errors.paymentGateway);
    assert.ok(invalidPayment.errors.maxWithdrawLimit);
  });

  it("normalizes US comma-grouped numeric setting strings while still rejecting decimals and zero/non-numeric inputs", () => {
    assert.equal(normalizeNumericSettingInput(null), "");
    assert.equal(normalizeNumericSettingInput(undefined), "");
    assert.equal(normalizeNumericSettingInput(50000), "50000");
    assert.equal(normalizeNumericSettingInput(NaN), "");
    assert.equal(normalizeNumericSettingInput(" 50,000 "), "50000");
    assert.equal(normalizeNumericSettingInput("1,000,000"), "1000000");
    assert.equal(normalizeNumericSettingInput("500,000"), "500000");
    assert.equal(normalizeNumericSettingInput("50,000,000"), "50000000");
    assert.equal(normalizeNumericSettingInput("50.5"), "50.5");
    assert.equal(normalizeNumericSettingInput("50,5"), "50,5");
    assert.equal(normalizeNumericSettingInput("abc"), "abc");

    const commaAuction = validateAuctionSettings({
      defaultAuctionTime: "30",
      minBidIncrement: "50,000",
      autoExtend: true,
      extendDuration: "5",
      paymentDeadline: "24",
    });
    assert.equal(commaAuction.isValid, true);
    assert.equal(commaAuction.sanitized.minBidIncrement, "50000");

    const decimalOrZeroAuction = validateAuctionSettings({
      defaultAuctionTime: "0",
      minBidIncrement: "50.5",
      autoExtend: true,
      extendDuration: "5",
      paymentDeadline: "24",
    });
    assert.equal(decimalOrZeroAuction.isValid, false);
    assert.ok(decimalOrZeroAuction.errors.defaultAuctionTime);
    assert.ok(decimalOrZeroAuction.errors.minBidIncrement);

    const commaPayment = validatePaymentSettings({
      commissionRate: "5",
      minDepositShipper: "1,000,000",
      minDepositCarrier: "500,000",
      paymentGateway: "vnpay",
      maxWithdrawLimit: "50,000,000",
    });
    assert.equal(commaPayment.isValid, true);
    assert.equal(commaPayment.sanitized.minDepositShipper, "1000000");
    assert.equal(commaPayment.sanitized.minDepositCarrier, "500000");
    assert.equal(commaPayment.sanitized.maxWithdrawLimit, "50000000");

    const invalidDecimalOrCommaPayment = validatePaymentSettings({
      commissionRate: "5",
      minDepositShipper: "50.5",
      minDepositCarrier: "50,5",
      paymentGateway: "vnpay",
      maxWithdrawLimit: "0",
    });
    assert.equal(invalidDecimalOrCommaPayment.isValid, false);
    assert.ok(invalidDecimalOrCommaPayment.errors.minDepositShipper);
    assert.ok(invalidDecimalOrCommaPayment.errors.minDepositCarrier);
    assert.ok(invalidDecimalOrCommaPayment.errors.maxWithdrawLimit);
  });

  it("removes technical/informal English phrases and keeps accessible labels across edited admin & stats screens", () => {
    const filesToCheck = [
      "app/admin/page.jsx",
      "app/admin/users/page.jsx",
      "app/admin/settings/page.jsx",
      "app/admin/settings/auction/page.jsx",
      "app/admin/settings/payment/page.jsx",
      "app/admin/settings/notification/page.jsx",
      "components/statistics/StatisticsScreen.jsx",
    ];
    for (const relPath of filesToCheck) {
      const content = fs.readFileSync(path.join(SRC_ROOT, relPath), "utf8");
      assert.doesNotMatch(content, /identity service/i, `${relPath} should not expose 'identity service'`);
      assert.doesNotMatch(content, /actuator|API gateway/i, `${relPath} should not expose actuator/API gateway`);
      assert.doesNotMatch(content, /Wallet sandbox/i, `${relPath} should not expose 'Wallet sandbox'`);
      assert.doesNotMatch(content, /bùng chuyến/i, `${relPath} should not use informal 'bùng chuyến'`);
      assert.doesNotMatch(content, /50,000 VND/, `${relPath} should not use '50,000 VND'`);
      assert.doesNotMatch(content, /winning bid/i, `${relPath} should not expose 'winning bid'`);
      assert.doesNotMatch(content, /fleet service/i, `${relPath} should not expose 'fleet service'`);
      assert.doesNotMatch(content, /Snapshot/, `${relPath} should not expose 'Snapshot'`);
      assert.doesNotMatch(content, /Phân rã/, `${relPath} should not use 'Phân rã'`);
    }

    const notificationSrc = fs.readFileSync(
      path.join(SRC_ROOT, "app/admin/settings/notification/page.jsx"),
      "utf8",
    );
    assert.equal((notificationSrc.match(/aria-label/g) || []).length >= 3, true);

    const usersSrc = fs.readFileSync(path.join(SRC_ROOT, "app/admin/users/page.jsx"), "utf8");
    assert.match(usersSrc, /ariaLabel="Lọc vai trò"/);
    assert.match(usersSrc, /ariaLabel="Lọc trạng thái"/);
    assert.match(usersSrc, /title="Quản lý người dùng"/);
    assert.doesNotMatch(usersSrc, /Quản lý người dùng & eKYC/);
  });
});
