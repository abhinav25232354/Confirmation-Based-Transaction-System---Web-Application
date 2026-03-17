function parseAmount(value, fallbackMessage) {
  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed) || !Number.isFinite(parsed)) {
    throw new Error(fallbackMessage);
  }
  return Number(parsed.toFixed(2));
}

function formatAmount(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}

module.exports = { parseAmount, formatAmount };
