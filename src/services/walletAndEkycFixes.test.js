import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { getApiErrorMessage } from "./errorMessage.js";
import {
  formatTransactionDescription,
  formatTransactionReference,
  formatTransactionTypeLabel,
} from "./walletFormatters.js";
import {
  formatWalletInput,
  parseWalletAmountInput,
  validateWalletAction,
} from "../components/wallet/walletValidation.js";
import {
  ALREADY_VERIFIED_EKYC_MESSAGE,
  evaluateEkycSessionPrecheck,
  isRepresentativeVerified,
} from "../components/eKYC/ekycPrecheck.js";
import { shouldAutoLookupTaxCode } from "../components/businessVerification/businessVerificationApi.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readSource(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("wallet, eKYC, business lookup, and profile QA fixes", () => {
  it("localizes WALLET_422 insufficient available balance cleanly into Vietnamese", () => {
    const errWithCode = {
      response: {
        status: 422,
        data: {
          error: {
            code: "WALLET_422",
            message: "Insufficient available balance",
            details: { status: 422 },
          },
        },
      },
    };
    const msg = getApiErrorMessage(errWithCode);
    assert.match(msg, /số dư khả dụng/i);
    assert.doesNotMatch(msg, /Insufficient|balance|Thông tin thanh toán chưa hợp lệ/i);

    const errWithoutCode = {
      response: {
        status: 422,
        data: { message: "Insufficient available balance" },
      },
    };
    assert.match(getApiErrorMessage(errWithoutCode), /số dư khả dụng/i);

    const amountMismatch = {
      response: {
        status: 422,
        data: {
          error: {
            code: "WALLET_422",
            message: "Payment amount does not match order",
          },
        },
      },
    };
    assert.match(getApiErrorMessage(amountMismatch), /không khớp với đơn nạp/i);
  });

  it("localizes raw English wallet transaction descriptions and reference codes", () => {
    const tripId = "5039d763-26a7-4d93-9b76-28b2f0176269";
    assert.equal(
      formatTransactionDescription({
        type: "UNFREEZE",
        referenceCode: `late-release:${tripId}`,
        description: `Release remaining trip deposit #${tripId}`,
      }),
      "Hoàn tiền đặt cọc chuyến #5039D763",
    );
    assert.equal(
      formatTransactionDescription({
        type: "UNFREEZE",
        description: `Release remaining trip deposit ${tripId}`,
      }),
      "Hoàn tiền đặt cọc chuyến #5039D763",
    );
    assert.equal(
      formatTransactionDescription({
        type: "UNFREEZE",
        description: "Release remaining trip deposit #T01",
      }),
      "Hoàn tiền đặt cọc chuyến #T01",
    );
    assert.equal(
      formatTransactionDescription({
        type: "DEPOSIT",
        description: "SePay top-up BBTOPUP_1787302826_f83108bc",
      }),
      "Nạp tiền vào ví qua SePay (BBTOPUP_1787302826_f83108bc)",
    );
    assert.equal(
      formatTransactionDescription({
        type: "FREEZE",
        description:
          "AUCTION_DEPOSIT for auction 0c9ee1ca-502c-4aa1-8516-e06113987010, registration 9f1a180b-0818-4f6b-b2a5-5e1cdbeb8698",
      }),
      "Tạm giữ tiền đặt cọc phiên đấu giá #0C9EE1CA",
    );
    assert.equal(
      formatTransactionDescription({
        type: "AUCTION_FEE",
        description:
          "AUCTION_PARTICIPATION_FEE for auction 0c9ee1ca-502c-4aa1-8516-e06113987010, registration 9f1a180b-0818-4f6b-b2a5-5e1cdbeb8698",
      }),
      "Phí tham gia phiên đấu giá #0C9EE1CA",
    );
    assert.equal(
      formatTransactionDescription({
        type: "REFUND",
        description:
          "AUCTION_PARTICIPATION_FEE_REFUND for auction 0c9ee1ca-502c-4aa1-8516-e06113987010, registration 9f1a180b-0818-4f6b-b2a5-5e1cdbeb8698",
      }),
      "Hoàn phí tham gia phiên đấu giá #0C9EE1CA",
    );
    assert.equal(
      formatTransactionDescription({
        type: "FREEZE",
        status: "FAILED",
        description: "Insufficient available balance",
      }),
      "Giao dịch thất bại do số dư khả dụng không đủ",
    );

    assert.equal(formatTransactionReference(`trip:${tripId}:deposit:release`), "Chuyến #5039D763");
    assert.equal(formatTransactionReference(`late-release:${tripId}`), "Chuyến #5039D763");
    assert.equal(formatTransactionReference(`late:${tripId}:tier:2`), "Chuyến #5039D763 (bậc 2)");
    assert.equal(
      formatTransactionReference("9f1a180b-0818-4f6b-b2a5-5e1cdbeb8698:deposit:award-loser"),
      "Đặt cọc #9F1A180B",
    );
    assert.equal(
      formatTransactionTypeLabel({
        type: "TRANSFER",
        referenceCode: `late:${tripId}:tier:1`,
        description: `Bồi thường giao hàng trễ bậc 1 chuyến ${tripId}`,
      }),
      "Bồi thường giao hàng",
    );
  });

  it("validates wallet SePay top-up minimum/integer and withdrawal balance/bank fields before submit", () => {
    assert.equal(parseWalletAmountInput("1000", ""), "1000");
    assert.equal(parseWalletAmountInput("10.000", ""), "10000");
    assert.equal(parseWalletAmountInput("1.0000", "1000"), "10000");
    assert.equal(parseWalletAmountInput("10.00", "10000"), "1000");
    assert.equal(parseWalletAmountInput("10.000.5", "10000"), "10.000.5");
    assert.equal(parseWalletAmountInput("10000.5", ""), "10000.5");
    assert.equal(parseWalletAmountInput("10000,5", ""), "10000.5");
    assert.equal(formatWalletInput("10000"), "10.000");
    assert.equal(formatWalletInput("10000.5"), "10000.5");

    const belowMinDeposit = validateWalletAction({
      actionType: "deposit",
      amountRaw: "1000",
    });
    assert.equal(belowMinDeposit.valid, false);
    assert.equal(belowMinDeposit.field, "amount");
    assert.match(belowMinDeposit.message, /10\.000/);

    const decimalDeposit = validateWalletAction({
      actionType: "deposit",
      amountRaw: "10000.5",
    });
    assert.equal(decimalDeposit.valid, false);
    assert.equal(decimalDeposit.field, "amount");
    assert.match(decimalDeposit.message, /số nguyên/i);

    assert.equal(
      validateWalletAction({ actionType: "deposit", amountRaw: "10000" }).valid,
      true,
    );

    const overBalanceWithdraw = validateWalletAction({
      actionType: "withdraw",
      amountRaw: "600000",
      availableBalance: 500000,
      bankName: "Vietcombank",
      bankAccountNumber: "0123456789",
      accountHolderName: "NGUYEN VAN A",
    });
    assert.equal(overBalanceWithdraw.valid, false);
    assert.equal(overBalanceWithdraw.field, "amount");
    assert.match(overBalanceWithdraw.message, /vượt quá số dư khả dụng/i);

    const badBankAccount = validateWalletAction({
      actionType: "withdraw",
      amountRaw: "200000",
      availableBalance: 500000,
      bankName: "Vietcombank",
      bankAccountNumber: "123",
      accountHolderName: "NGUYEN VAN A",
    });
    assert.equal(badBankAccount.valid, false);
    assert.equal(badBankAccount.field, "bankAccountNumber");

    assert.equal(
      validateWalletAction({
        actionType: "withdraw",
        amountRaw: "200000",
        availableBalance: 500000,
        bankName: "Vietcombank",
        bankAccountNumber: "0123456789",
        accountHolderName: "NGUYEN VAN A",
      }).valid,
      true,
    );
  });

  it("skips creating eKYC sessions when representative identity is already VERIFIED", () => {
    assert.equal(isRepresentativeVerified({ status: "VERIFIED" }), true);
    assert.equal(isRepresentativeVerified({ status: "verified" }), true);
    assert.equal(isRepresentativeVerified({ status: "PENDING" }), false);
    assert.equal(isRepresentativeVerified({ status: "NOT_SUBMITTED" }), false);

    const verifiedPlan = evaluateEkycSessionPrecheck({
      verification: { status: "VERIFIED" },
      nfcEnabled: true,
    });
    assert.equal(verifiedPlan.shouldCreateSession, false);
    assert.equal(verifiedPlan.alreadyVerified, true);
    assert.equal(verifiedPlan.message, ALREADY_VERIFIED_EKYC_MESSAGE);

    assert.equal(
      evaluateEkycSessionPrecheck({
        verification: { status: "NOT_SUBMITTED" },
        nfcEnabled: true,
      }).shouldCreateSession,
      true,
    );
    assert.equal(
      evaluateEkycSessionPrecheck({
        verification: { status: "PENDING" },
        nfcEnabled: true,
      }).shouldCreateSession,
      true,
    );
    assert.equal(
      evaluateEkycSessionPrecheck({
        verification: { status: "NOT_SUBMITTED" },
        nfcEnabled: false,
      }).shouldCreateSession,
      false,
    );
  });

  it("skips business tax-code auto-lookup when already verified, approved, pending, or pre-filled", () => {
    for (const status of ["LOADING", "VERIFIED", "APPROVED", "PENDING", "PENDING_ADMIN_REVIEW"]) {
      assert.equal(
        shouldAutoLookupTaxCode({
          status,
          taxCode: "0312345678",
          lookup: null,
        }),
        false,
      );
    }

    assert.equal(
      shouldAutoLookupTaxCode({
        status: "REJECTED",
        taxCode: "0312345678",
        lookup: { valid: true, taxCode: "0312345678" },
      }),
      false,
    );
    assert.equal(
      shouldAutoLookupTaxCode({
        status: "REJECTED",
        taxCode: "0312345679",
        lookup: null,
      }),
      true,
    );
    assert.equal(
      shouldAutoLookupTaxCode({
        status: "NOT_SUBMITTED",
        taxCode: "0312345678",
        lookup: null,
      }),
      true,
    );
    assert.equal(
      shouldAutoLookupTaxCode({
        status: "NOT_SUBMITTED",
        taxCode: "03123",
        lookup: null,
      }),
      false,
    );
  });

  it("wires role-aware Admin profile label, password username input, wallet inline errors, and eKYC/settings prechecks", () => {
    const profileSource = readSource("components/profile/ProfileScreen.jsx");
    assert.match(profileSource, /Email tài khoản quản trị/);
    assert.match(profileSource, /autoComplete="username"/);

    const walletSource = readSource("components/wallet/WalletScreen.jsx");
    assert.match(walletSource, /validateWalletAction/);
    assert.match(walletSource, /severity="error"/);

    const ekycModalSource = readSource("components/eKYC/EkycModal.jsx");
    assert.match(ekycModalSource, /getRepresentativeVerificationStatus/);
    assert.match(ekycModalSource, /isRepresentativeVerified/);

    const nfcModalSource = readSource("components/eKYC/NfcEkycModal.jsx");
    assert.match(nfcModalSource, /getRepresentativeVerificationStatus/);
    assert.match(nfcModalSource, /isRepresentativeVerified/);

    const businessPanelSource = readSource("components/businessVerification/BusinessVerificationPanel.jsx");
    assert.match(businessPanelSource, /shouldAutoLookupTaxCode/);
  });
});
