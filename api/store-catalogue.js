const { getFirestore } = require("./_lib/firebase-admin");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }
  try {
    const snapshot = await getFirestore().collection("storeProducts").where("status", "==", "published").get();
    const products = snapshot.docs.map(doc => {
      const p = doc.data();
      return {
        id: doc.id,
        title: String(p.title || ""),
        category: String(p.category || ""),
        description: String(p.description || ""),
        priceNGN: Number(p.priceNGN || 0),
        priceUSD: p.priceUSD == null ? null : Number(p.priceUSD),
        hasPrivateFile: p.hasPrivateFile === true
      };
    });
    return res.status(200).json({ products });
  } catch (error) {
    console.error("Store catalogue API:", error.message);
    return res.status(500).json({ error: "Store catalogue is temporarily unavailable." });
  }
};