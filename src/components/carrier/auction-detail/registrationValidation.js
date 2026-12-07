const tonsFormatter = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export function parseNumericTons(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const normalized = String(value).replace(/,/g, ".");
  const match = normalized.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatTonsValue(value) {
  return Number.isFinite(value) ? tonsFormatter.format(value) : "0";
}

export function getAuctionWeightTons(auction) {
  const weight = parseNumericTons(auction?.weight);
  return weight !== null && weight > 0 ? weight : null;
}

export function getVehicleCapacityTons(vehicle) {
  if (!vehicle || typeof vehicle !== "object") return null;
  const mappedTons = Number(vehicle.capacityTons);
  if (Number.isFinite(mappedTons) && mappedTons > 0) return mappedTons;

  const rawCap = parseNumericTons(vehicle.payloadCapacity);
  if (rawCap !== null) {
    return rawCap >= 500 ? Number((rawCap / 1000).toFixed(2)) : rawCap;
  }

  return parseNumericTons(vehicle.capacity);
}

export function isVehicleVerified(vehicle) {
  return (vehicle?.status || vehicle?.verification) === "VERIFIED";
}

export function getVehicleRegistrationEligibility(vehicle, auction) {
  const verified = isVehicleVerified(vehicle);
  const auctionWeight = getAuctionWeightTons(auction);
  const vehicleTons = getVehicleCapacityTons(vehicle);
  const hasCapacityMismatch = Boolean(
    auctionWeight !== null &&
      vehicleTons !== null &&
      vehicleTons < auctionWeight,
  );
  const eligible = verified && !hasCapacityMismatch;

  let reason = null;
  if (!verified) {
    reason = "Phương tiện chưa được xác minh.";
  } else if (hasCapacityMismatch) {
    reason = `Tải trọng xe (${formatTonsValue(vehicleTons)} tấn) nhỏ hơn khối lượng hàng (${formatTonsValue(auctionWeight)} tấn).`;
  }

  return {
    verified,
    hasCapacityMismatch,
    eligible,
    vehicleTons,
    auctionWeight,
    reason,
  };
}
