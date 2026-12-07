import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getStep1FieldErrors,
  getStep2FieldErrors,
  validateAuctionStep,
  validateAuctionStep1,
  validateAuctionStep2,
  validateCreateAuctionForm,
} from "../components/shipper/create-auction/createAuctionValidation.js";
import {
  clampReachableStep,
  clearWizardDraft,
  readWizardDraft,
  writeWizardDraft,
} from "../components/shipper/create-auction/wizardDraft.js";
import {
  formatRequiredTemp,
  mapAuction,
  normalizeRequiredTemp,
} from "./mappers/auctionMapper.js";
import { mapBackendToShipment } from "./shipperAuctionMapper.js";
import {
  getAuctionWeightTons,
  getVehicleCapacityTons,
  getVehicleRegistrationEligibility,
} from "../components/carrier/auction-detail/registrationValidation.js";
import {
  validateDriverStep1,
  validateDriverStep2,
  validateVehicleStep1,
  validateVehicleStep2,
} from "../components/carrier/fleetFormValidation.js";
import { getPaginationItemAriaLabel } from "../lib/format.js";

const VALID_STEP_1 = {
  goodsName: "Rau củ Đà Lạt cấp đông mát",
  goodsCategory: "Thực phẩm đông lạnh",
  weight: 8,
  requiredVehicleType: "REFRIGERATED_TRUCK",
  valueDocuments: [],
  requireCarrierCoverage: false,
};

const VALID_STEP_2 = {
  fromPlace: {
    locationName: "Kho Đà Lạt",
    province: "Lâm Đồng",
    address: "12 Hùng Vương, Đà Lạt",
  },
  toPlace: {
    locationName: "Chợ đầu mối Thủ Đức",
    province: "Hồ Chí Minh",
    address: "141 QL1A, Thủ Đức",
  },
  earliestPickup: "2026-12-10T08:00:00.000Z",
  latestPickup: "2026-12-10T12:00:00.000Z",
  earliestDelivery: "2026-12-11T06:00:00.000Z",
  latestDelivery: "2026-12-11T12:00:00.000Z",
};

const VALID_STEP_3 = {
  maxPrice: 12_000_000,
  priceStep: 200_000,
  isDepositRequired: true,
  depositAmount: 1_200_000,
  regStartTime: "2026-12-08T08:00:00.000Z",
  regEndTime: "2026-12-09T08:00:00.000Z",
  startTime: "2026-12-09T08:00:00.000Z",
  endTime: "2026-12-09T10:00:00.000Z",
};

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
}

describe("create-auction wizard validation & draft persistence", () => {
  it("blocks advancing from blank Step 1 and reports required cargo/vehicle field errors", () => {
    const empty = {};
    assert.match(validateAuctionStep(0, empty), /tên lô hàng/i);
    const errors = getStep1FieldErrors(empty);
    assert.ok(errors.goodsName);
    assert.ok(errors.goodsCategory);
    assert.ok(errors.weight);
    assert.ok(errors.requiredVehicleType);

    assert.equal(validateAuctionStep1(VALID_STEP_1), null);
    assert.equal(validateAuctionStep(0, VALID_STEP_1), null);
  });

  it("blocks advancing from blank Step 2 and enforces route and shipping window rules", () => {
    const step2MissingRoute = { ...VALID_STEP_1 };
    assert.match(validateAuctionStep(1, step2MissingRoute), /địa chỉ lấy hàng/i);
    const routeErrors = getStep2FieldErrors(step2MissingRoute);
    assert.ok(routeErrors.fromPlace);
    assert.ok(routeErrors.toPlace);
    assert.ok(routeErrors.earliestPickup);
    assert.ok(routeErrors.latestDelivery);

    assert.equal(validateAuctionStep2({ ...VALID_STEP_1, ...VALID_STEP_2 }), null);
    assert.equal(
      validateCreateAuctionForm(
        { ...VALID_STEP_1, ...VALID_STEP_2, ...VALID_STEP_3 },
        new Date("2026-12-08T07:00:00.000Z"),
      ),
      null,
    );
  });

  it("persists and restores reachable wizard draft step across remount/reload safely", () => {
    const storage = createMemoryStorage();
    assert.equal(clampReachableStep(2, {}), 0);
    assert.equal(clampReachableStep(2, VALID_STEP_1), 1);
    assert.equal(clampReachableStep(2, { ...VALID_STEP_1, ...VALID_STEP_2 }), 2);

    writeWizardDraft({ activeStep: 2, form: { ...VALID_STEP_1, ...VALID_STEP_2 } }, storage);
    const restored = readWizardDraft(storage);
    assert.equal(restored.activeStep, 2);
    assert.equal(restored.form.goodsName, VALID_STEP_1.goodsName);

    clearWizardDraft(storage);
    assert.equal(readWizardDraft(storage), null);
  });
});

describe("cold-chain requiredTemp preservation and formatting", () => {
  it("preserves range strings without duplicating °C and handles zero/blank cleanly", () => {
    assert.equal(normalizeRequiredTemp("2 – 6°C"), "2 – 6°C");
    assert.equal(normalizeRequiredTemp("  -18  "), "-18");
    assert.equal(normalizeRequiredTemp(0), 0);
    assert.equal(normalizeRequiredTemp("   "), null);
    assert.equal(normalizeRequiredTemp(null), null);

    assert.equal(formatRequiredTemp("2 – 6°C"), "2 – 6°C");
    assert.equal(formatRequiredTemp("-18"), "-18 °C");
    assert.equal(formatRequiredTemp(0), "0 °C");
    assert.equal(formatRequiredTemp(""), "Không yêu cầu");
    assert.equal(formatRequiredTemp(null), "Không yêu cầu");

    const mapped = mapAuction({
      id: "B0650B17",
      title: "Rau củ Đà Lạt cấp đông mát",
      requiredTemp: "2 – 6°C",
      maxPrice: "10000000",
    });
    assert.equal(mapped.requiredTemp, "2 – 6°C");

    const shipperMapped = mapBackendToShipment({
      id: "B0650B17",
      title: "Rau củ Đà Lạt cấp đông mát",
      requiredTemp: "2 – 6°C",
    });
    assert.equal(shipperMapped.requiredTemp, "2 – 6°C");
  });
});

describe("carrier auction registration vehicle payload capacity validation", () => {
  it("disallows verified vehicles whose payloadCapacity is below auction cargo weight", () => {
    const auction = { id: "auc-1", weight: 10 };
    assert.equal(getAuctionWeightTons(auction), 10);

    const smallVehicleTons = { id: "v-small", status: "VERIFIED", payloadCapacity: 5, capacityTons: 5 };
    const smallResult = getVehicleRegistrationEligibility(smallVehicleTons, auction);
    assert.equal(smallResult.verified, true);
    assert.equal(smallResult.hasCapacityMismatch, true);
    assert.equal(smallResult.eligible, false);
    assert.match(smallResult.reason, /5 tấn.*10 tấn/);

    const smallVehicleKg = { id: "v-kg", status: "VERIFIED", payloadCapacity: 8000 };
    assert.equal(getVehicleCapacityTons(smallVehicleKg), 8);
    assert.equal(getVehicleRegistrationEligibility(smallVehicleKg, auction).hasCapacityMismatch, true);

    const validVehicleKg = { id: "v-ok", status: "VERIFIED", payloadCapacity: 15000 };
    const okResult = getVehicleRegistrationEligibility(validVehicleKg, auction);
    assert.equal(okResult.hasCapacityMismatch, false);
    assert.equal(okResult.eligible, true);
    assert.equal(okResult.reason, null);
  });
});

describe("carrier vehicle & driver creation step validation", () => {
  it("returns visible Vietnamese errors when required vehicle or driver fields are missing", () => {
    const vStep1Fail = validateVehicleStep1({ licensePlate: "   ", payloadCapacity: "", vehicleType: "" });
    assert.equal(vStep1Fail.valid, false);
    assert.ok(vStep1Fail.fieldErrors.licensePlate);
    assert.ok(vStep1Fail.fieldErrors.payloadCapacity);
    assert.ok(vStep1Fail.fieldErrors.vehicleType);
    assert.match(vStep1Fail.errorMessage, /biển số|tải trọng/i);

    assert.equal(
      validateVehicleStep1({ licensePlate: "29H-123.45", payloadCapacity: "10", vehicleType: "TRUCK_HEAVY" }).valid,
      true,
    );

    const vStep2Fail = validateVehicleStep2({ registration: null, inspection: null });
    assert.equal(vStep2Fail.valid, false);
    assert.ok(vStep2Fail.fieldErrors.registration);
    assert.ok(vStep2Fail.fieldErrors.inspection);

    const dStep1Fail = validateDriverStep1({ fullName: "", phone: "123", licenseNumber: "" });
    assert.equal(dStep1Fail.valid, false);
    assert.ok(dStep1Fail.fieldErrors.fullName);
    assert.ok(dStep1Fail.fieldErrors.phone);
    assert.ok(dStep1Fail.fieldErrors.licenseNumber);

    assert.equal(
      validateDriverStep1({ fullName: "Nguyễn Văn A", phone: "0901234567", licenseNumber: "790123456789" }).valid,
      true,
    );

    const dStep2Fail = validateDriverStep2(null);
    assert.equal(dStep2Fail.valid, false);
    assert.ok(dStep2Fail.fieldErrors.licenseImage);
  });
});

describe("Vietnamese pagination item aria labels", () => {
  it("localizes both Pagination page buttons and navigation controls", () => {
    assert.equal(getPaginationItemAriaLabel("page", 1, true), "Trang 1");
    assert.equal(getPaginationItemAriaLabel("page", 2, false), "Đi tới trang 2");
    assert.equal(getPaginationItemAriaLabel("first"), "Trang đầu");
    assert.equal(getPaginationItemAriaLabel("previous"), "Trang trước");
    assert.equal(getPaginationItemAriaLabel("next"), "Trang tiếp theo");
    assert.equal(getPaginationItemAriaLabel("last"), "Trang cuối");
  });
});
