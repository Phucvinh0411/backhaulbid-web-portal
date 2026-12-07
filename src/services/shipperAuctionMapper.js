import { normalizeRequiredTemp } from "./mappers/auctionMapper.js";
import { getPageMeta, unwrapListData } from "./responseData.js";

const UNKNOWN = "Chưa cập nhật";
const PENDING_AWARD_STATUSES = new Set([
  "PENDING",
  "CREATING_CONTRACT",
  "CREATION_FAILED",
  "AWAITING_CARRIER_SIGNATURE",
  "AWAITING_SHIPPER_SIGNATURE",
]);
const PENDING_CONTRACT_STATUSES = new Set([
  "DRAFT",
  "PENDING_SIGNATURE",
  "WAITING_SIGNATURE",
]);
const FAILED_AWARD_STATUSES = new Set([
  "NO_CARRIER_SIGNED",
  "SHIPPER_SIGNATURE_EXPIRED",
  "NO_WINNER",
]);
const ENDED_CONTRACTS_OR_TRIPS_CANCELLED = new Set(["CANCELLED", "EXPIRED"]);
const SHIPPING_TRIP_STATUSES = new Set([
  "WAITING_PICKUP",
  "PICKED_UP",
  "IN_TRANSIT",
  "DELIVERED",
]);
const BID_ELIGIBLE_AUCTION_STATUSES = new Set([
  "OPEN",
  "ACTIVE",
  "IN_PROGRESS",
  "COMPLETED",
  "ENDED",
]);
const SAVINGS_ELIGIBLE_SHIPMENT_STATUSES = new Set([
  "awarded",
  "shipping",
  "completed",
]);

const parseDecimal = (value) => {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "object" && value.$numberDecimal) {
    return Number(value.$numberDecimal) || 0;
  }
  return Number(value) || 0;
};

const asText = (...values) => {
  const value = values.find(
    (item) => item !== undefined && item !== null && String(item).trim() !== "",
  );
  return value === undefined ? "" : String(value);
};

const formatQuantity = (value, unit) => {
  const number = parseDecimal(value);
  return number > 0 ? `${number} ${unit}` : UNKNOWN;
};

const getAddress = (location = {}, fallback = "") =>
  asText(location.address, location.detailAddress, fallback, location.province, UNKNOWN);

const getProvince = (location = {}, fallback = "") =>
  asText(location.province, fallback, UNKNOWN);

const getVehicleType = (auction) =>
  asText(auction.vehicleTypeRequired, auction.requiredVehicleType, auction.vehicleType);

const getParticipationFee = (auction) =>
  parseDecimal(auction.participationFeeAmount ?? auction.participationFee);

export const mapStatusToFrontend = (backendStatus) => {
  switch (backendStatus) {
    case "PENDING":
    case "UPCOMING":
      return "pending_bids";
    case "OPEN":
    case "ACTIVE":
    case "IN_PROGRESS":
      return "active_bids";
    case "AWARDED":
    case "SIGNED":
      return "awarded";
    case "WAITING_PICKUP":
    case "PICKED_UP":
    case "IN_TRANSIT":
    case "DELIVERED":
      return "shipping";
    case "COMPLETED":
    case "ENDED":
      return "completed";
    case "CANCELLED":
      return "cancelled";
    default:
      return "pending_bids";
  }
};

export const resolveShipmentStatus = (auction = {}, tripObj = null) => {
  const auctionStatus = String(auction.status || "").toUpperCase();
  const awardStatus = String(auction.awardStatus || "").toUpperCase();
  const tripStatus = String(tripObj?.status || "").toUpperCase();
  const contractStatus = String(
    tripObj?.contractStatus || auction.contractStatus || "",
  ).toUpperCase();

  if (
    auctionStatus === "CANCELLED" ||
    FAILED_AWARD_STATUSES.has(awardStatus) ||
    tripStatus === "CANCELLED" ||
    ENDED_CONTRACTS_OR_TRIPS_CANCELLED.has(contractStatus)
  ) {
    return "cancelled";
  }

  if (auctionStatus === "PENDING" || auctionStatus === "UPCOMING") {
    return "pending_bids";
  }
  if (
    auctionStatus === "OPEN" ||
    auctionStatus === "ACTIVE" ||
    auctionStatus === "IN_PROGRESS"
  ) {
    return "active_bids";
  }

  if (auctionStatus === "COMPLETED" || auctionStatus === "ENDED") {
    if (!auction.winningBidId && !tripObj) {
      return auction.auctionType === "SEALED" ? "awaiting_winner" : "ended_no_winner";
    }
    if (
      PENDING_AWARD_STATUSES.has(awardStatus) ||
      PENDING_CONTRACT_STATUSES.has(contractStatus)
    ) {
      return "awarded";
    }
    if (tripStatus === "COMPLETED") return "completed";
    if (SHIPPING_TRIP_STATUSES.has(tripStatus)) return "shipping";
    return awardStatus === "SIGNED" && !tripObj ? "completed" : "awarded";
  }

  return mapStatusToFrontend(tripStatus || auctionStatus);
};

export const summarizeAuctionBids = (auction = {}, bidResponse = null) => {
  if (!bidResponse) return null;
  const bids = unwrapListData(bidResponse);
  const meta = getPageMeta(bidResponse);
  const bidCount = Number(meta.totalItems ?? bids.length) || 0;
  const isOpenSealed =
    auction.auctionType === "SEALED" &&
    ["OPEN", "ACTIVE", "IN_PROGRESS"].includes(String(auction.status || "").toUpperCase());

  if (isOpenSealed) {
    return { bidCount, lowestBidAmount: 0, winningBidAmount: 0 };
  }

  const amounts = bids
    .map((bid) => parseDecimal(bid.bidAmount ?? bid.amount))
    .filter((value) => value > 0);
  const lowestBidAmount = amounts.length ? Math.min(...amounts) : 0;
  const winningBid = auction.winningBidId
    ? bids.find((bid) => String(bid.id || bid._id) === String(auction.winningBidId))
    : null;
  const winningBidAmount = winningBid
    ? parseDecimal(winningBid.bidAmount ?? winningBid.amount)
    : 0;

  return { bidCount, lowestBidAmount, winningBidAmount };
};

export const mapBackendToShipment = (auction = {}, context = {}) => {
  const tripObj = context.trip || auction.trip || null;
  const bidSummary = context.bidSummary || null;
  const pickupLocation = auction.pickupLocation || auction.route?.from || {};
  const deliveryLocation = auction.deliveryLocation || auction.route?.to || {};
  const title = asText(auction.title, auction.goodsName, auction.goodsInfo?.goodsName);
  const goodsType = asText(
    auction.goodsType,
    auction.goodsInfo?.goodsName,
    auction.cargoType,
    title,
    "Không xác định",
  );
  const fromProvince = getProvince(pickupLocation, auction.originProvince || auction.origin);
  const fromDetail = getAddress(pickupLocation, auction.originAddress || auction.origin);
  const toProvince = getProvince(deliveryLocation, auction.destinationProvince || auction.destination);
  const toDetail = getAddress(deliveryLocation, auction.destinationAddress || auction.destination);
  const maxPrice = parseDecimal(auction.maxPrice ?? auction.auctionConfig?.maxPrice);
  const frontendStatus = resolveShipmentStatus(auction, tripObj);
  const currentLowestBid =
    bidSummary?.lowestBidAmount ??
    parseDecimal(auction.currentLowestBid ?? auction.lowestBid);
  const winningBidAmount =
    parseDecimal(auction.winningBidAmount ?? auction.winningBid?.amount) ||
    bidSummary?.winningBidAmount ||
    0;
  const tripAgreedPrice = parseDecimal(tripObj?.agreedPrice);
  const isAwardedOrDone = SAVINGS_ELIGIBLE_SHIPMENT_STATUSES.has(frontendStatus);
  const finalPrice =
    parseDecimal(auction.finalPrice) ||
    winningBidAmount ||
    tripAgreedPrice ||
    (isAwardedOrDone ? currentLowestBid : 0);
  const bidCount =
    bidSummary?.bidCount ?? Number(auction.bidCount ?? auction.totalBids ?? 0);

  return {
    id: auction.id || auction._id || auction.auctionCode || "Chưa có mã",
    title,
    goodsType,
    weight: formatQuantity(auction.weight ?? auction.goodsInfo?.weight, "tấn"),
    volume: formatQuantity(auction.volume ?? auction.goodsInfo?.volume, "m³"),
    maxPrice,
    currentLowestBid,
    bidCount,
    finalPrice,
    dateCreated: auction.createdAt || auction.createdTime || auction.startTime || null,
    closeTime: auction.endTime || auction.auctionConfig?.endTime || null,
    status: frontendStatus,
    auctionType: auction.auctionType || auction.auctionConfig?.auctionType || "PUBLIC",
    carrier: asText(
      auction.winningCarrierName,
      auction.carrierName,
      auction.winningBid?.carrierName,
      auction.winningBidId,
    ),
    auctionCreator: asText(auction.shipperName, auction.shipperId),
    regStartTime: auction.registrationStartTime || auction.regStartTime || null,
    regEndTime: auction.registrationEndTime || auction.regEndTime || null,
    startTime: auction.startTime || null,
    endTime: auction.endTime || auction.auctionConfig?.endTime || null,
    priceStep: parseDecimal(auction.priceStep ?? auction.auctionConfig?.priceStep),
    maxBids: auction.maxBids ?? null,
    participationFee: getParticipationFee(auction),
    depositAmount: parseDecimal(auction.depositAmount),
    requiredVehicleType: getVehicleType(auction),
    requiredVehicleDims: auction.requiredVehicleDims || auction.vehicleDimensions || auction.vehicleSpecs || null,
    goodsCategory: asText(auction.goodsCategory, auction.goodsType),
    requiredTemp: normalizeRequiredTemp(auction.requiredTemp),
    goodsValue: parseDecimal(auction.goodsValue),
    description: asText(auction.description, auction.goodsDescription, auction.notes),
    goodsNotes: asText(auction.goodsNotes, auction.notes),
    earliestPickup: pickupLocation.earliestTime || auction.earliestPickup || null,
    latestPickup: pickupLocation.latestTime || auction.latestPickup || null,
    earliestDelivery: deliveryLocation.earliestTime || auction.earliestDelivery || null,
    latestDelivery: deliveryLocation.latestTime || auction.latestDelivery || null,
    driverName: asText(tripObj?.driverName, auction.driverName),
    driverPlate: asText(tripObj?.vehiclePlate, auction.vehiclePlate),
    tripStatus: tripObj?.status || null,
    tripId: tripObj?.id || auction.awardTripId || auction.tripId || null,
    awardStatus: auction.awardStatus || null,
    awardProgress: auction.awardProgress || null,
    creationFeeStatus: auction.creationFeeStatus || null,
    cancelReason: asText(auction.cancelReason, auction.cancellationReason),
    from: {
      name: asText(pickupLocation.name, pickupLocation.locationName, auction.originLocationName, fromProvince),
      address: fromDetail,
      detail: fromDetail,
      province: fromProvince,
    },
    to: {
      name: asText(deliveryLocation.name, deliveryLocation.locationName, auction.destinationLocationName, toProvince),
      address: toDetail,
      detail: toDetail,
      province: toProvince,
    },
    originalData: auction,
  };
};

export const computeShipperHistoryKpis = (shipments = []) => {
  const total = shipments.length;
  const active = shipments.filter((s) => s.status === "active_bids").length;
  const completed = shipments.filter((s) => s.status === "completed").length;
  const totalSavings = shipments.reduce((sum, s) => {
    if (!SAVINGS_ELIGIBLE_SHIPMENT_STATUSES.has(s.status)) return sum;
    const lockedPrice = Number(s.finalPrice) || 0;
    const ceiling = Number(s.maxPrice) || 0;
    return lockedPrice > 0 && ceiling > lockedPrice ? sum + (ceiling - lockedPrice) : sum;
  }, 0);
  return { total, active, completed, totalSavings };
};

const pickLinkedTrip = (auction, tripsById, tripsByAuctionId) => {
  if (auction.awardTripId && tripsById.has(String(auction.awardTripId))) {
    return tripsById.get(String(auction.awardTripId));
  }
  const candidates = tripsByAuctionId.get(String(auction.id)) || [];
  if (!candidates.length) return null;
  return candidates.find((trip) => trip.status !== "CANCELLED") || candidates[0];
};

const fetchBidsWithConcurrency = async (auctions, listBids, concurrency = 6) => {
  const summaries = new Map();
  const targets = auctions.filter((auction) =>
    BID_ELIGIBLE_AUCTION_STATUSES.has(String(auction.status || "").toUpperCase()),
  );
  for (let index = 0; index < targets.length; index += concurrency) {
    const batch = targets.slice(index, index + concurrency);
    const results = await Promise.all(
      batch.map(async (auction) => {
        const res = await listBids(auction.id, { page: 1, pageSize: 100, sortOrder: "asc" }).catch(() => null);
        return [String(auction.id), summarizeAuctionBids(auction, res)];
      }),
    );
    for (const [id, summary] of results) {
      if (summary) summaries.set(id, summary);
    }
  }
  return summaries;
};

/** Loads all paginated shipper auctions joined with trips and bid aggregates for the history table. */
export async function loadShipperAuctionHistoryData({ listAuctions, listTrips, listBids }) {
  const auctions = [];
  const PAGE_SIZE = 100;
  const MAX_PAGES = 10;

  const [firstPageDone, tripsResponse] = await Promise.all([
    listAuctions({ page: 1, pageSize: PAGE_SIZE }),
    typeof listTrips === "function" ? listTrips({ page: 1, pageSize: PAGE_SIZE }).catch(() => []) : Promise.resolve([]),
  ]);

  auctions.push(...unwrapListData(firstPageDone));
  const meta = getPageMeta(firstPageDone);
  const totalPages = Math.min(Math.max(Number(meta.totalPages) || 1, 1), MAX_PAGES);
  if (totalPages > 1) {
    const restPages = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, i) => listAuctions({ page: i + 2, pageSize: PAGE_SIZE })),
    );
    for (const pageRes of restPages) {
      auctions.push(...unwrapListData(pageRes));
    }
  }

  const trips = unwrapListData(tripsResponse);
  const tripsById = new Map();
  const tripsByAuctionId = new Map();
  for (const trip of trips) {
    if (trip?.id) tripsById.set(String(trip.id), trip);
    if (trip?.auctionId) {
      const key = String(trip.auctionId);
      const existing = tripsByAuctionId.get(key) || [];
      existing.push(trip);
      tripsByAuctionId.set(key, existing);
    }
  }

  const bidSummaries =
    typeof listBids === "function"
      ? await fetchBidsWithConcurrency(auctions, listBids)
      : new Map();

  return auctions.map((auction) =>
    mapBackendToShipment(auction, {
      trip: pickLinkedTrip(auction, tripsById, tripsByAuctionId),
      bidSummary: bidSummaries.get(String(auction.id)) || null,
    }),
  );
}

export const mapBackendToBid = (bid = {}, index = 0, bids = []) => {
  const amount = parseDecimal(bid.bidAmount ?? bid.amount);
  const lowest = bids.length
    ? Math.min(...bids.map((item) => parseDecimal(item.bidAmount ?? item.amount)).filter((value) => value > 0))
    : amount;

  return {
    ...bid,
    id: bid.id || bid._id || `bid-${index + 1}`,
    carrierId: bid.carrierId || bid.carrierCode || "",
    carrierCode: bid.carrierCode || bid.carrierId || "",
    carrierName: bid.carrierName || bid.carrierId || "Nhà xe chưa cập nhật tên",
    bidAmount: amount,
    time: bid.bidTime || bid.createdAt || null,
    isLowest: amount > 0 && amount === lowest,
  };
};

export const formatAuctionCurrency = (value) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

export const formatAuctionDateTime = (value) => {
  if (!value) return UNKNOWN;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return UNKNOWN;
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
};

export const formatAuctionTimeRange = (start, end) => {
  if (!start && !end) return UNKNOWN;
  if (!start) return `Đến ${formatAuctionDateTime(end)}`;
  if (!end) return `Từ ${formatAuctionDateTime(start)}`;
  return `${formatAuctionDateTime(start)} - ${formatAuctionDateTime(end)}`;
};

export const calculateTripProgress = (status) => {
  switch (status) {
    case "WAITING_PICKUP":
      return 10;
    case "PICKED_UP":
      return 35;
    case "IN_TRANSIT":
      return 65;
    case "DELIVERED":
      return 90;
    case "COMPLETED":
      return 100;
    default:
      return 0;
  }
};
