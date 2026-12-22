/* So sánh giá: tìm giá thấp nhất của sản phẩm tương tự trên Shopee (Shopee Affiliate Open API, productOfferV2).
   Dùng SHOPEE_APP_ID và SHOPEE_SECRET trong Vercel Environment Variables (giống api/aff.js). Không ghi khóa vào GitHub.
   Kết quả được CDN lưu tạm 6 giờ để không gọi Shopee quá nhiều. */
const crypto = require("crypto");
const API = "https://open-api.affiliate.shopee.vn/graphql";
const SITE = "https://www.pundeptrai.top";
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const send = (res, code, obj, cache) => { res.statusCode = code; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.setHeader("Cache-Control", cache || "no-store"); res.end(JSON.stringify(obj)); };
const bare = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ").trim();
const STOP = new Set(["chinh", "hang", "cao", "cap", "moi", "gia", "re", "sale", "freeship", "va", "cho", "cua", "voi", "loai", "bo", "set", "cai", "chiec"]);
const toks = s => bare(s).split(" ").filter(t => t.length > 1 && !STOP.has(t));
const hits = new Map();

module.exports = async (req, res) => {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return send(res, 405, { error: "method" }); }
  const APP = process.env.SHOPEE_APP_ID, SEC = process.env.SHOPEE_SECRET;
  if (!APP || !SEC) return send(res, 501, { error: "not_configured" });
  const org = req.headers && req.headers.origin;
  if (org && org !== SITE && org !== "https://pundeptrai.top" && !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(org)) return send(res, 403, { error: "origin" });
  const ip = String((req.headers && (req.headers["x-forwarded-for"] || "")) || "").split(",")[0].trim() || "?";
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (h.length >= 30) return send(res, 429, { error: "rate" });
  h.push(now); hits.set(ip, h);

  const q = String((req.query && req.query.q) || "").replace(/\s+/g, " ").trim().slice(0, 120);
  const mine = Math.round(+((req.query && req.query.p) || 0));
  const want = toks(q);
  if (want.length < 2) return send(res, 400, { error: "input" });
  const keyword = q.split(" ").slice(0, 9).join(" ");
  const query = "{productOfferV2(keyword:" + JSON.stringify(keyword) + ",sortType:1,page:1,limit:30){nodes{itemId shopId productName price priceMin shopName productLink offerLink ratingStar sales imageUrl}}}";
  const payload = JSON.stringify({ query });
  const ts = Math.floor(Date.now() / 1000);
  try {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "SHA256 Credential=" + APP + ", Timestamp=" + ts + ", Signature=" + sha(APP + ts + payload + SEC) }, body: payload });
    const j = await r.json();
    if (j.errors && j.errors.length) return send(res, 502, { error: "shopee", detail: String(j.errors[0].message || "").slice(0, 120) });
    const nodes = (j.data && j.data.productOfferV2 && j.data.productOfferV2.nodes) || [];
    /* chỉ lấy sản phẩm có tên khớp phần lớn từ khóa, giá hợp lý (không phải phụ kiện quá rẻ) và có bán thật */
    const ok = nodes.map(n => {
      const nt = new Set(toks(n.productName)), hit = want.filter(t => nt.has(t)).length;
      const price = Math.round(+(n.priceMin || n.price) || 0);
      return { n, score: hit / want.length, price };
    }).filter(x => x.price > 0 && x.score >= 0.7 && (!mine || x.price >= mine * 0.35) && (+x.n.sales || 0) >= 1);
    if (!ok.length) return send(res, 200, { found: false }, "public, s-maxage=21600, stale-while-revalidate=86400");
    ok.sort((a, b) => a.price - b.price);
    const b = ok[0].n, price = ok[0].price;
    const link = /^https:\/\/[a-z0-9.-]*(shopee\.vn|shope\.ee|shp\.ee)\//i.test(String(b.offerLink || "")) ? b.offerLink : b.productLink;
    return send(res, 200, { found: true, price, shop: String(b.shopName || "").slice(0, 60), name: String(b.productName || "").slice(0, 120), link: String(link || ""), count: ok.length }, "public, s-maxage=21600, stale-while-revalidate=86400");
  } catch (e) {
    return send(res, 500, { error: "server" });
  }
};
