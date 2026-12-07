import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildGpsSegments,
  canManageTripDriver,
  computeLocationHistoryDistance,
  extractRecordedGpsPoints,
  getFreshnessMeta,
  isHistoricalTripStatus,
  isTripDelaySuppressed,
  routeProgress,
  routeStatusText,
} from "./trackingPresentation.js";
import { blurActiveModalElement } from "./modalFocus.js";

test("computes distance traveled from 18 sparse GPS history points when route geometry is missing/PENDING", () => {
  const startTime = Date.parse("2026-11-05T06:00:00.000Z");
  // 18 points spaced 1 hour apart (exceeds buildGpsSegments 5-minute contiguous threshold)
  const locations = Array.from({ length: 18 }, (_, index) => ({
    id: `pt-${index}`,
    latitude: 10.76 + index * 0.05,
    longitude: 106.66 + index * 0.04,
    source: index % 4 === 3 ? "CHECK_IN" : "GPS",
    accuracyMeters: 12,
    capturedAt: new Date(startTime + index * 3600_000).toISOString(),
  }));

  const segments = buildGpsSegments(locations);
  assert.equal(segments.length, 0);

  const recordedPoints = extractRecordedGpsPoints(locations);
  assert.ok(recordedPoints.length >= 13);

  const historyMeters = computeLocationHistoryDistance(locations);
  assert.ok(historyMeters > 100_000, `Expected >100km from sparse GPS points, got ${historyMeters}`);

  const latest = { latitude: locations.at(-1).latitude, longitude: locations.at(-1).longitude };
  const progress = routeProgress([], latest, segments, null, locations);
  assert.equal(progress.traveledMeters, historyMeters);
  assert.ok(progress.traveledMeters > 0);
});

test("extractRecordedGpsPoints and computeLocationHistoryDistance ignore low-accuracy points and prefer GPS over manual checkpoints", () => {
  const locations = [
    { id: "g1", latitude: 10.76, longitude: 106.66, source: "GPS", accuracyMeters: 15, capturedAt: "2026-11-05T06:00:00Z" },
    { id: "bad", latitude: 11.5, longitude: 107.5, source: "GPS", accuracyMeters: 250, capturedAt: "2026-11-05T06:30:00Z" },
    { id: "m1", latitude: 10.77, longitude: 106.67, source: "MANUAL", capturedAt: "2026-11-05T06:45:00Z" },
    { id: "g2", latitude: 10.80, longitude: 106.70, source: "GPS", accuracyMeters: 10, capturedAt: "2026-11-05T07:00:00Z" },
  ];

  const points = extractRecordedGpsPoints(locations);
  assert.equal(points.length, 2);
  const meters = computeLocationHistoryDistance(locations);
  assert.ok(meters > 5000 && meters < 8000);
});

test("routeStatusText never stays stuck on loading copy for DELIVERED, COMPLETED, or CANCELLED trips", () => {
  for (const tripStatus of ["DELIVERED", "COMPLETED", "CANCELLED"]) {
    const withTrace = routeStatusText("PENDING", "PENDING", { tripStatus, hasGpsTrace: true });
    assert.doesNotMatch(withTrace, /Đang lấy tuyến đường bộ/i);
    assert.doesNotMatch(withTrace, /chỉ hiện hai điểm A và B/i);

    const withoutTrace = routeStatusText("PENDING", null, { tripStatus, hasGpsTrace: false });
    assert.doesNotMatch(withoutTrace, /Đang lấy tuyến đường bộ/i);
  }

  const activePending = routeStatusText("PENDING", "PENDING", { tripStatus: "IN_TRANSIT", hasGpsTrace: false });
  assert.match(activePending, /Đang lấy tuyến đường bộ/i);
});

test("historical trip status normalizes live freshness to STOPPED and identifies historical views", () => {
  assert.equal(isHistoricalTripStatus("DELIVERED"), true);
  assert.equal(isHistoricalTripStatus("COMPLETED"), true);
  assert.equal(isHistoricalTripStatus("CANCELLED"), true);
  assert.equal(isHistoricalTripStatus("IN_TRANSIT"), false);
  assert.equal(isHistoricalTripStatus("WAITING_PICKUP"), false);

  assert.equal(getFreshnessMeta("FRESH", "DELIVERED").label, "Đã dừng chia sẻ");
  assert.equal(getFreshnessMeta("STALE", "COMPLETED").label, "Đã dừng chia sẻ");
  assert.equal(getFreshnessMeta("LOST", "CANCELLED").label, "Đã dừng chia sẻ");
  assert.equal(getFreshnessMeta("NONE", "DELIVERED").label, "Chưa có vị trí xe");
  assert.equal(getFreshnessMeta("FRESH", "IN_TRANSIT").label, "Đang phát trực tiếp");
});

test("isTripDelaySuppressed hides overdue timer and delay settlement notices on CANCELLED or EXPIRED contract trips", () => {
  assert.equal(
    isTripDelaySuppressed({ status: "CANCELLED", lateMinutes: 19616, contractStatus: "EXPIRED" }),
    true,
  );
  assert.equal(
    isTripDelaySuppressed({ status: "CANCELLED", lateMinutes: 120, contractStatus: "SIGNED" }),
    true,
  );
  assert.equal(
    isTripDelaySuppressed({ status: "WAITING_PICKUP", lateMinutes: 50, contractStatus: "EXPIRED" }),
    true,
  );
  assert.equal(
    isTripDelaySuppressed({ status: "IN_TRANSIT", lateMinutes: 45, contractStatus: "SIGNED" }),
    false,
  );
  assert.equal(
    isTripDelaySuppressed({ status: "DELIVERED", lateMinutes: 30, contractStatus: "SIGNED" }),
    false,
  );
});

test("canManageTripDriver restricts driver assign, change, and code reissue strictly to pre-pickup WAITING_PICKUP trips", () => {
  assert.equal(canManageTripDriver({ status: "WAITING_PICKUP", contractStatus: "SIGNED", driverId: "drv-1" }), true);
  assert.equal(canManageTripDriver({ status: "WAITING_PICKUP", contractStatus: null }), true);
  assert.equal(canManageTripDriver({ status: "WAITING_PICKUP", contractStatus: "PENDING_SIGNATURE", driverId: "drv-1" }), false);
  assert.equal(canManageTripDriver({ status: "PICKED_UP", contractStatus: "SIGNED", driverId: "drv-1" }), false);
  assert.equal(canManageTripDriver({ status: "IN_TRANSIT", contractStatus: "SIGNED", driverId: "drv-1" }), false);
  assert.equal(canManageTripDriver({ status: "DELIVERED", contractStatus: "SIGNED", driverId: "drv-1" }), false);
  assert.equal(canManageTripDriver({ status: "COMPLETED", contractStatus: "SIGNED", driverId: "drv-1" }), false);
  assert.equal(canManageTripDriver({ status: "CANCELLED", contractStatus: "SIGNED", driverId: "drv-1" }), false);
});

test("blurActiveModalElement blurs focused descendant inside dialog/drawer before aria-hidden applies", () => {
  let blurred = 0;
  const originalDocument = globalThis.document;
  try {
    globalThis.document = {
      body: {},
      activeElement: {
        closest: (selector) => (selector.includes('[role="dialog"]') ? {} : null),
        blur: () => {
          blurred += 1;
        },
      },
    };
    blurActiveModalElement();
    assert.equal(blurred, 1);

    globalThis.document.activeElement = {
      closest: () => null,
      blur: () => {
        blurred += 1;
      },
    };
    blurActiveModalElement();
    assert.equal(blurred, 1);
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});

test("ViewModeToggle, TripReviewDialog, and TripActions ProofDialog contain localized Vietnamese accessibility & upload labels", () => {
  const root = process.cwd();
  const viewModeToggle = fs.readFileSync(path.join(root, "src/components/common/ViewModeToggle.jsx"), "utf8");
  assert.match(viewModeToggle, /aria-label="Chế độ thẻ"/);
  assert.match(viewModeToggle, /aria-label="Chế độ bảng"/);
  assert.doesNotMatch(viewModeToggle, /card view|table view/i);

  const reviewDialog = fs.readFileSync(path.join(root, "src/components/tracking/TripReviewDialog.jsx"), "utf8");
  assert.match(reviewDialog, /emptyLabelText="Chưa chọn sao"/);
  assert.match(reviewDialog, /getLabelText=\{getRatingLabelText\}/);

  const tripActions = fs.readFileSync(path.join(root, "src/components/tracking/TripActions.jsx"), "utf8");
  assert.doesNotMatch(tripActions, /dynamic\(\(\) => import\("\.\/AssignDriverDialog"\)/);
  assert.match(tripActions, /Chưa chọn ảnh nào/);
});

test("ResponsiveDialog, ConfirmDialog, and DetailDrawer disable restore focus and blur modal focus on close", () => {
  const root = process.cwd();
  for (const relPath of [
    "src/components/ui/ResponsiveDialog.jsx",
    "src/components/ui/ConfirmDialog.jsx",
    "src/components/common/DetailDrawer.jsx",
  ]) {
    const content = fs.readFileSync(path.join(root, relPath), "utf8");
    assert.match(content, /disableRestoreFocus/, `${relPath} must set disableRestoreFocus`);
    assert.match(content, /blurActiveModalElement/, `${relPath} must call blurActiveModalElement`);
    assert.match(content, /useModalFocusGuard/, `${relPath} must invoke useModalFocusGuard`);
  }
});
