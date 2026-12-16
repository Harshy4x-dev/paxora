const COUPONS = {
  SUNNET20: {
    discountType: "percentage",
    discountValue: 15,
    appliesTo: "all",
    active: true
  }
};

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      valid: false,
      message: "Method not allowed."
    });
  }

  try {
    const code = String(req.body?.code || "")
      .trim()
      .toUpperCase();

    if (!code) {
      return res.status(400).json({
        valid: false,
        message: "Please enter a coupon code."
      });
    }

    const coupon = COUPONS[code];

    if (!coupon || !coupon.active) {
      return res.status(200).json({
        valid: false,
        message: "This coupon code is invalid or inactive."
      });
    }

    return res.status(200).json({
      valid: true,
      code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      appliesTo: coupon.appliesTo,
      message: "Coupon successfully validated. You qualify for 15% off your PAXORA service."
    });

  } catch (error) {
    console.error("PAXORA coupon validation error:", error);

    return res.status(500).json({
      valid: false,
      message: "We couldn't validate your coupon right now. Please try again."
    });
  }
};
