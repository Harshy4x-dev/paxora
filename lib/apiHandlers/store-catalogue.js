const { getFirestore } = require("../../api/_lib/firebase-admin");

module.exports = async function handler(req, res) {
  // Publishing changes must appear immediately in the public catalogue.
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Vercel-CDN-Cache-Control", "no-store");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const snapshot = await getFirestore()
      .collection("storeProducts")
      .where("status", "==", "published")
      .get();

    const products = snapshot.docs.map(doc => {
      const product = doc.data();
      return {
        id: doc.id,
        title: String(product.title || ""),
        category: String(product.category || ""),
        description: String(product.description || ""),
        priceNGN: Number(product.priceNGN || 0),
        priceUSD: product.priceUSD == null ? null : Number(product.priceUSD),
        hasPrivateFile: product.hasPrivateFile === true
      };
    });

    return res.status(200).json({ products });
  } catch (error) {
    console.error("Store catalogue API:", error.message);
    return res.status(500).json({
      error: "Store catalogue is temporarily unavailable."
    });
  }
};
