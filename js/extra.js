/* Trang dành cho khách: "Đặt hàng theo ảnh" và "Hoàn tiền Shopee". Dùng cùng cấu hình js/config.js */
(function () {
  "use strict";
  var C = window.CFG || {};
  var origin = function (u) { try { return new URL(u).origin; } catch (e) { return ""; } };
  var URLB = origin(C.supabaseUrl || ""), KEY = C.supabaseKey || "", ON = !!(URLB && KEY);
  var page = document.body && document.body.dataset ? document.body.dataset.page : "";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var vnd = function (n) { return new Intl.NumberFormat("vi-VN").format(n) + "₫"; };
  var ZALO = "https://zalo.me/0989740300";
  var ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  function rand(n) {
    var b = new Uint32Array(n), s = "", i;
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(b);
    else for (i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 4294967296);
    for (i = 0; i < n; i++) s += ALPHA[b[i] % ALPHA.length];
    return s;
  }
  function msg(el, html, bad) { if (!el) return; el.hidden = false; el.className = "xmsg" + (bad ? " bad" : ""); el.innerHTML = html; }
  function hook(o) {
    if (!C.orderHook) return;
    try { fetch(C.orderHook, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(o) }); } catch (e) {}
  }
  function api(path, opt) {
    var h = { apikey: KEY };
    if (opt.json) h["Content-Type"] = "application/json";
    for (var k in (opt.headers || {})) h[k] = opt.headers[k];
    return fetch(URLB + path, { method: "POST", headers: h, body: opt.json ? JSON.stringify(opt.json) : opt.body });
  }
  function realShrink(f, max, q) {
    return new Promise(function (ok, no) {
      var r = new FileReader();
      r.onload = function () {
        var i = new Image();
        i.onload = function () {
          var k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k));
          c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
          c.toBlob(function (b) { b ? ok(b) : no(new Error("shrink")); }, "image/jpeg", q);
        };
        i.onerror = function () { no(new Error("img")); };
        i.src = r.result;
      };
      r.onerror = function () { no(new Error("read")); };
      r.readAsDataURL(f);
    });
  }
  var shrink = function (f, m, q) { return (window.__testShrink || realShrink)(f, m, q); };
  function fail(stage, r) {
    return r.text().then(function (t) {
      var d = "";
      try { var j = JSON.parse(t); d = j.message || j.error || j.hint || ""; } catch (e) { d = t || ""; }
      var e = new Error(stage + " " + r.status + (d ? " " + String(d).replace(/\s+/g, " ").slice(0, 90) : ""));
      throw e;
    }, function () { throw new Error(stage + " " + r.status); });
  }
  function why(err) { return ' <small style="font-weight:500;opacity:.8">(Mã lỗi: ' + esc(String(err && err.message || err).slice(0, 140)) + ")</small>"; }
  var field = function (f, k, n) { return String(f.get(k) == null ? "" : f.get(k)).trim().slice(0, n); };

  /* ===== Đặt hàng theo ảnh ===== */
  function initPhoto() {
    var files = [], inp = $("pimg"), prev = $("pprev"), form = $("pf"), out = $("pm"), btn = $("pb");
    function render() {
      prev.innerHTML = files.map(function (f, i) {
        return '<div><img src="' + f.url + '" alt="Ảnh ' + (i + 1) + '"><button type="button" data-rm="' + i + '" aria-label="Xóa ảnh ' + (i + 1) + '">×</button></div>';
      }).join("");
    }
    prev.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-rm]") : null;
      if (!b) return;
      var i = +b.dataset.rm;
      try { URL.revokeObjectURL(files[i].url); } catch (x) {}
      files.splice(i, 1); render();
    });
    inp.addEventListener("change", async function () {
      var list = Array.prototype.slice.call(inp.files || []), over = false;
      for (var k = 0; k < list.length; k++) {
        if (files.length >= 3) { over = true; break; }
        try { var b = await shrink(list[k], 1280, 0.82); files.push({ blob: b, url: URL.createObjectURL(b) }); }
        catch (e) { msg(out, "Không đọc được một ảnh, bạn thử ảnh khác nhé.", true); }
      }
      inp.value = ""; render();
      if (over) msg(out, "Chỉ nhận tối đa 3 ảnh mỗi yêu cầu.", true);
    });
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var f = new FormData(form);
      if (f.get("website")) return;
      var name = field(f, "name", 80), phone = field(f, "phone", 15), addr = field(f, "addr", 200), note = field(f, "note", 500), link = field(f, "link", 480);
      var qty = Math.max(1, Math.min(999, parseInt(f.get("qty"), 10) || 1));
      if (!files.length) return msg(out, "Vui lòng chọn ít nhất 1 ảnh sản phẩm.", true);
      if (!/^0\d{9}$/.test(phone)) return msg(out, "Số điện thoại cần đủ 10 chữ số, bắt đầu bằng 0.", true);
      if (link && !/^https?:\/\/\S+$/i.test(link)) return msg(out, "Link tham khảo chưa đúng (cần bắt đầu bằng http hoặc https).", true);
      if (!ON) return msg(out, 'Tính năng này cần kết nối cơ sở dữ liệu. Bạn vui lòng gửi ảnh qua <a href="' + ZALO + '" target="_blank" rel="noopener">Zalo</a> nhé.', true);
      btn.disabled = true; btn.textContent = "Đang gửi…"; msg(out, "Đang tải ảnh lên, vui lòng chờ…");
      try {
        var paths = [], i;
        for (i = 0; i < files.length; i++) {
          var p = "rq/" + Date.now() + "-" + rand(10) + ".jpg";
          var r = await api("/storage/v1/object/requests/" + p, { headers: { "Content-Type": "image/jpeg" }, body: files[i].blob });
          if (!r.ok) await fail("upload", r);
          paths.push(p);
        }
        var row = { name: name, phone: phone, addr: addr, note: note, qty: qty, link: link, images: paths }, code = "", done = false;
        for (var t = 0; t < 3 && !done; t++) {
          code = "AN" + rand(6);
          var r2 = await api("/rest/v1/photo_orders", { json: Object.assign({ code: code }, row), headers: { Prefer: "return=minimal" } });
          if (r2.ok) done = true; else if (r2.status !== 409) await fail("insert", r2);
        }
        if (!done) throw new Error("code");
        hook({ id: code, name: name, phone: phone, addr: addr, note: "Đặt theo ảnh. " + note, total: 0, items: ["[Đặt theo ảnh] " + note + " × " + qty + " (" + paths.length + " ảnh, xem trong trang quản trị)"] });
        form.reset(); files.forEach(function (x) { try { URL.revokeObjectURL(x.url); } catch (z) {} }); files = []; render();
        msg(out, "🎉 Đã gửi yêu cầu! Mã của bạn: <b>" + code + "</b>. Tiệm Tạp Hóa sẽ liên hệ báo giá qua điện thoại hoặc Zalo. Bạn chỉ chốt đơn khi đồng ý giá.");
      } catch (err) {
        msg(out, 'Chưa gửi được yêu cầu. Bạn thử lại hoặc nhắn ảnh qua <a href="' + ZALO + '" target="_blank" rel="noopener">Zalo</a> nhé.' + why(err), true);
      } finally { btn.disabled = false; btn.textContent = "Gửi yêu cầu"; }
    });
  }

  /* ===== Hoàn tiền Shopee ===== */
  function isShopee(u) {
    try {
      var x = new URL(u); if (x.protocol !== "https:") return false;
      var h = x.hostname.toLowerCase();
      return h === "shopee.vn" || /\.shopee\.vn$/.test(h) || h === "shp.ee" || /\.shp\.ee$/.test(h);
    } catch (e) { return false; }
  }
  /* Lấy mã cửa hàng và mã sản phẩm từ link Shopee; trả về link gọn, bỏ phần theo dõi của người khác */
  function productUrl(link) {
    try {
      var u = new URL(link);
      if (!/(^|\.)shopee\.vn$/i.test(u.hostname)) return "";
      var m = u.pathname.match(/-i\.(\d{1,12})\.(\d{1,15})(?:\/|$)/) || u.pathname.match(/\/product\/(\d{1,12})\/(\d{1,15})(?:\/|$)/) || u.pathname.match(/^\/[a-z]{3,12}\/(\d{1,12})\/(\d{1,15})\/?$/i);
      return m ? "https://shopee.vn/product/" + m[1] + "/" + m[2] : "";
    } catch (e) { return ""; }
  }
  function affLink(link, code) {
    var t = C.shopeeDeeplink || "";
    if (/^https:\/\//.test(t) && t.indexOf("{url}") >= 0) return t.split("{url}").join(encodeURIComponent(link)).split("{sub}").join(encodeURIComponent(code));
    var id = String(C.shopeeAffiliateId || "").trim(), p = productUrl(link); /* dùng mã tiếp thị liên kết của cửa hàng */
    if (!/^\d{5,20}$/.test(id) || !p) return "";
    return "https://s.shopee.vn/an_redir?origin_link=" + encodeURIComponent(p) + "&affiliate_id=" + id + "&sub_id=" + encodeURIComponent(code);
  }
  var AUTO = !!(C.shopeeAuto || /^\d{5,20}$/.test(String(C.shopeeAffiliateId || "").trim()));
  function autoLink(code, phone) { /* hỏi máy chủ link tiếp thị của khách (máy chủ giữ khóa Shopee) */
    return fetch("/api/aff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code, phone: phone }) })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && j.link ? j.link : ""; }, function () { return ""; });
  }
  var LABEL = { "Mới": "Đã tiếp nhận yêu cầu", "Đã gửi link": "Đã có link mua hàng", "Khách báo đã mua": "Đã nhận thông tin đơn hàng, chờ Shopee đối soát", "Chờ đối soát": "Đang chờ Shopee đối soát hoa hồng", "Đã có hoa hồng": "Shopee đã xác nhận, chờ chuyển tiền cho bạn", "Đã hoàn tiền": "Đã hoàn tiền", "Không đủ điều kiện": "Không đủ điều kiện hoàn tiền" };
  function openBtn(url) { return '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener sponsored nofollow">Mở Shopee để mua</a>'; }

  function initCashback() {
    var pct = +C.cashbackPercent || 50;
    Array.prototype.forEach.call(document.querySelectorAll("[data-pct]"), function (e) { e.textContent = pct; });
    var f1 = $("cf1"), f2 = $("cf2"), f3 = $("cf3");
    f1.addEventListener("submit", async function (e) {
      e.preventDefault();
      var out = $("cm1"), f = new FormData(f1);
      if (f.get("website")) return;
      var name = field(f, "name", 80), phone = field(f, "phone", 15), link = field(f, "link", 580);
      if (!/^0\d{9}$/.test(phone)) return msg(out, "Số điện thoại cần đủ 10 chữ số, bắt đầu bằng 0.", true);
      if (!isShopee(link)) return msg(out, "Link chưa đúng. Hãy dán link sản phẩm lấy từ ứng dụng hoặc trang shopee.vn (bắt đầu bằng https://).", true);
      if (!ON) return msg(out, 'Tính năng này cần kết nối cơ sở dữ liệu. Bạn vui lòng nhắn link qua <a href="' + ZALO + '" target="_blank" rel="noopener">Zalo</a> nhé.', true);
      var b = f1.querySelector("button"); b.disabled = true;
      try {
        var code = "", done = false;
        for (var t = 0; t < 3 && !done; t++) {
          code = "HT" + rand(6);
          var r = await api("/rest/v1/cashback", { json: { code: code, name: name, phone: phone, shopee_link: link }, headers: { Prefer: "return=minimal" } });
          if (r.ok) done = true; else if (r.status !== 409) await fail("insert", r);
        }
        if (!done) throw new Error("code");
        hook({ id: code, name: name, phone: phone, addr: "(Hoàn tiền Shopee)", note: "Yêu cầu hoàn tiền Shopee", total: 0, items: ["[Hoàn tiền Shopee] " + link] });
        var aff = affLink(link, code);
        if (!aff && AUTO) { msg(out, "✅ Đã tạo yêu cầu. <b>Mã của bạn: " + code + "</b>. Đang tạo link mua hàng cho bạn…"); aff = await autoLink(code, phone); }
        msg(out, "✅ Đã tạo yêu cầu. <b>Mã của bạn: " + code + "</b> (hãy lưu lại cùng số điện thoại để tra cứu).<br>" +
          (aff ? "Bấm nút dưới đây để mở Shopee và mua hàng <b>ngay trong lần bấm này</b>:<br><br>" + openBtn(aff)
               : "Chúng tôi sẽ gửi <b>link mua hàng riêng</b> cho bạn qua điện thoại hoặc Zalo. Bạn cũng có thể tra cứu bằng mã ở mục 3 bên dưới."));
        f1.reset();
      } catch (err) { msg(out, 'Chưa tạo được yêu cầu, bạn thử lại hoặc nhắn qua <a href="' + ZALO + '" target="_blank" rel="noopener">Zalo</a> nhé.' + why(err), true); }
      finally { b.disabled = false; }
    });
    f2.addEventListener("submit", async function (e) {
      e.preventDefault();
      var out = $("cm2"), f = new FormData(f2);
      if (f.get("website")) return;
      var code = field(f, "code", 20).toUpperCase(), phone = field(f, "phone", 15);
      if (!ON) return msg(out, "Tính năng này cần kết nối cơ sở dữ liệu.", true);
      var b = f2.querySelector("button"); b.disabled = true;
      try {
        var r = await api("/rest/v1/rpc/cashback_claim", { json: { p_code: code, p_phone: phone, p_order_id: field(f, "order", 60), p_bank_name: field(f, "bank", 60), p_bank_no: field(f, "acc", 30), p_bank_owner: field(f, "owner", 80) } });
        var ok = r.ok ? await r.json() : false;
        if (ok === true) { msg(out, "✅ Đã nhận thông tin đơn hàng và tài khoản nhận tiền. Chúng tôi sẽ hoàn tiền sau khi Shopee xác nhận hoa hồng. Bạn có thể tra cứu tiến độ ở mục 3."); f2.reset(); }
        else msg(out, "Không tìm thấy yêu cầu khớp với mã và số điện thoại này, hoặc yêu cầu đã được xử lý. Bạn kiểm tra lại giúp nhé.", true);
      } catch (err) { msg(out, "Chưa gửi được, bạn thử lại sau nhé.", true); }
      finally { b.disabled = false; }
    });
    f3.addEventListener("submit", async function (e) {
      e.preventDefault();
      var out = $("cm3"), f = new FormData(f3);
      if (f.get("website")) return;
      if (!ON) return msg(out, "Tính năng này cần kết nối cơ sở dữ liệu.", true);
      var b = f3.querySelector("button"); b.disabled = true;
      try {
        var r = await api("/rest/v1/rpc/cashback_lookup", { json: { p_code: field(f, "code", 20).toUpperCase(), p_phone: field(f, "phone", 15) } });
        var rows = r.ok ? await r.json() : [];
        if (!rows.length) return msg(out, "Không tìm thấy yêu cầu khớp mã và số điện thoại. Bạn kiểm tra lại giúp nhé.", true);
        var x = rows[0], link = x.aff_link || affLink(x.shopee_link, x.code);
        if (!link && AUTO && (x.status === "Mới" || x.status === "Đã gửi link")) link = await autoLink(x.code, field(f, "phone", 15));
        var h = "<b>Mã " + esc(x.code) + "</b><br>Tình trạng: <b>" + esc(LABEL[x.status] || x.status) + "</b>";
        if (x.order_id) h += "<br>Mã đơn Shopee: " + esc(x.order_id);
        if (x.cashback > 0) h += "<br>Số tiền hoàn cho bạn: <b>" + vnd(x.cashback) + "</b> (" + x.percent + "% hoa hồng)";
        if (x.paid_at) h += "<br>Đã chuyển ngày " + new Date(x.paid_at).toLocaleDateString("vi-VN");
        if (link && (x.status === "Mới" || x.status === "Đã gửi link")) h += "<br><br>" + openBtn(link);
        msg(out, h);
      } catch (err) { msg(out, "Chưa tra cứu được, bạn thử lại sau nhé.", true); }
      finally { b.disabled = false; }
    });
  }

  /* ===== Mua hộ ===== */
  var EL = { 'Mới': "Đã nhận yêu cầu, đang chờ chúng tôi xác nhận", 'Đã báo giá': "Đã báo giá, chờ bạn đồng ý", 'Khách đồng ý': "Bạn đã đồng ý, sắp đi mua", 'Đang đi mua': "Đang đi mua hàng", 'Đã mua': "Đã mua xong, chuẩn bị giao", 'Đang giao': "Đang giao tới người nhận", 'Hoàn thành': "Hoàn thành", 'Đã hủy': "Đã hủy" };
  function errandCfg() {
    var m = C.muaHo || {}, n = function (v, d) { v = +v; return isFinite(v) && v >= 0 ? v : d; };
    return { base: n(m.baseFee, 15000), baseKm: n(m.baseKm, 3), perKm: n(m.perKm, 3000), svc: n(m.serviceFee, 20000), svcPct: n(m.servicePercent, 3), cap: n(m.maxGoods, 2000000) };
  }
  function errandFee(goods, km, c) {
    var ship = c.base + Math.max(0, Math.ceil(km - c.baseKm)) * c.perKm;
    var svc = Math.max(c.svc, Math.round(goods * c.svcPct / 100 / 1000) * 1000);
    return { ship: ship, svc: svc, total: goods + ship + svc };
  }
  function initErrand() {
    var c = errandCfg(), f1 = $("ef1"), f2 = $("ef2"), box = $("eitems"), MAX = 10;
    var set = function (k, t) { var e = document.querySelector('[data-e="' + k + '"]'); if (e) e.textContent = t; };
    set("base", vnd(c.base)); set("basekm", c.baseKm); set("perkm", vnd(c.perKm)); set("svc", vnd(c.svc)); set("svcp", c.svcPct); set("cap", vnd(c.cap));
    function addRow(pre) {
      if (box.children.length >= MAX) return;
      var d = document.createElement("div"); d.className = "cbx"; d.setAttribute("data-row", "1");
      d.innerHTML = '<label>Tên món cần mua<input data-k="n" required maxlength="100" placeholder="Ví dụ: Sữa tươi Vinamilk 1 lít"></label>' +
        '<div class="row2"><label>Số lượng<input data-k="q" type="number" min="1" max="99" value="1" inputmode="numeric"></label>' +
        '<label>Giá ước tính 1 món (₫)<input data-k="p" type="number" min="0" max="2000000" step="1000" inputmode="numeric" value="0"></label></div>' +
        '<label>Ghi chú (nhãn hiệu, kích cỡ, link sản phẩm...)<input data-k="t" maxlength="150"></label>' +
        '<button class="btn sec sm" type="button" data-del="1">Xóa món này</button>';
      box.appendChild(d);
      if (pre) { d.querySelector('[data-k="n"]').value = pre.n || ""; d.querySelector('[data-k="p"]').value = pre.p || 0; if (pre.t) d.querySelector('[data-k="t"]').value = pre.t; }
      upd();
    }
    function pick(m) {
      var first = box.children[0], n0 = first && first.querySelector('[data-k="n"]');
      if (box.children.length === 1 && n0 && !String(n0.value).trim()) { n0.value = m.name; first.querySelector('[data-k="p"]').value = m.price; }
      else if (box.children.length >= MAX) return window.alert("Tối đa " + MAX + " món mỗi đơn.");
      else addRow({ n: m.name, p: m.price });
      if (m.place && !String(f1.elements.place.value || "").trim()) f1.elements.place.value = m.place;
      upd();
    }
    async function loadMenu() {
      if (!ON) return;
      try {
        var r = await fetch(URLB + "/rest/v1/errand_menu?select=id,place,name,price,note&active=eq.true&order=place.asc,name.asc&limit=200", { headers: { apikey: KEY } });
        var list = r.ok ? await r.json() : [];
        if (!Array.isArray(list) || !list.length) return;
        var g = {}, h = "";
        list.forEach(function (m) { (g[m.place || "Khác"] = g[m.place || "Khác"] || []).push(m); });
        Object.keys(g).forEach(function (k) {
          h += '<p style="margin:10px 0 4px"><b>' + esc(k) + "</b></p>";
          g[k].forEach(function (m) { h += '<div class="cbx" style="grid-template-columns:1fr auto;align-items:center"><div>' + esc(m.name) + " · <b>" + vnd(m.price) + "</b>" + (m.note ? "<br><small>" + esc(m.note) + "</small>" : "") + '</div><button type="button" class="btn sm" data-m="' + (+m.id) + '">Chọn</button></div>'; });
        });
        $("emenul").innerHTML = h; $("emenu").style.display = "";
        $("emenul").addEventListener("click", function (e) {
          var id = e.target && e.target.getAttribute && e.target.getAttribute("data-m");
          if (!id) return;
          var m = list.filter(function (x) { return String(x.id) === id; })[0];
          if (m) pick(m);
        });
      } catch (err) {}
    }
    function rows() {
      return Array.prototype.map.call(box.querySelectorAll("[data-row]"), function (r) {
        var g = function (k) { var e = r.querySelector('[data-k="' + k + '"]'); return e ? e.value : ""; };
        return { n: String(g("n")).trim().slice(0, 100), q: Math.min(99, Math.max(1, parseInt(g("q"), 10) || 1)), p: Math.min(2000000, Math.max(0, parseInt(g("p"), 10) || 0)), t: String(g("t")).trim().slice(0, 150) };
      });
    }
    function calc() {
      var goods = rows().reduce(function (s, r) { return s + r.q * r.p; }, 0), km = Math.max(0, parseFloat(f1.elements.km.value) || 0);
      return { goods: goods, km: km, fee: errandFee(goods, km, c) };
    }
    function upd() {
      var x = calc();
      $("eest").innerHTML = "Ước tính: tiền hàng <b>" + vnd(x.goods) + "</b> + phí chạy <b>" + vnd(x.fee.ship) + "</b> (" + x.km + " km) + phí mua hộ <b>" + vnd(x.fee.svc) + "</b> = <b>" + vnd(x.fee.total) + "</b>. Giá chính thức được báo lại sau khi xác nhận món và theo hóa đơn thực tế." + (x.goods > c.cap ? '<br><b style="color:#b8101f">Giá trị hàng vượt mức tối đa ' + vnd(c.cap) + ' mỗi đơn, bạn hãy tách thành nhiều đơn.</b>' : "");
      var a = encodeURIComponent(String(f1.elements.place.value || "")), b = encodeURIComponent(String(f1.elements.addr.value || ""));
      $("emap").href = "https://www.google.com/maps/dir/?api=1&origin=" + a + "&destination=" + b + "&travelmode=driving";
    }
    box.addEventListener("click", function (e) {
      var t = e.target;
      if (t && t.getAttribute && t.getAttribute("data-del")) { if (box.children.length > 1) { box.removeChild(t.parentNode); upd(); } }
    });
    f1.addEventListener("input", upd);
    $("eadd").addEventListener("click", addRow);
    addRow(); loadMenu();
    f1.addEventListener("submit", async function (e) {
      e.preventDefault();
      var out = $("em1"), f = new FormData(f1);
      if (f.get("website")) return;
      var name = field(f, "name", 80), phone = field(f, "phone", 15), rphone = field(f, "rphone", 15), place = field(f, "place", 200), addr = field(f, "addr", 250);
      var items = rows().filter(function (r) { return r.n; }), x = calc();
      if (!/^0\d{9}$/.test(phone) || !/^0\d{9}$/.test(rphone)) return msg(out, "Số điện thoại cần đủ 10 chữ số, bắt đầu bằng 0.", true);
      if (!items.length) return msg(out, "Bạn hãy nhập ít nhất một món cần mua.", true);
      if (x.goods > c.cap) return msg(out, "Giá trị hàng vượt mức tối đa " + vnd(c.cap) + " mỗi đơn, bạn hãy tách thành nhiều đơn.", true);
      if (!(x.km >= 0.5 && x.km <= 60)) return msg(out, "Quãng đường cần từ 0,5 đến 60 km.", true);
      if (!ON) return msg(out, 'Tính năng này cần kết nối cơ sở dữ liệu. Bạn vui lòng nhắn danh sách qua <a href="' + ZALO + '" target="_blank" rel="noopener">Zalo</a> nhé.', true);
      var b = f1.querySelector("button[class='btn']") || f1.querySelector(".btn:last-of-type"); b.disabled = true;
      try {
        var code = "", done = false;
        for (var t = 0; t < 3 && !done; t++) {
          code = "MH" + rand(6);
          var r = await api("/rest/v1/errands", { json: { code: code, name: name, phone: phone, recv_name: field(f, "rname", 80), recv_phone: rphone, buy_place: place, deliver_addr: addr, items: items, est_goods: x.goods, distance_km: Math.round(x.km * 10) / 10, est_total: x.fee.total, when_pref: field(f, "when", 60), payment: field(f, "pay", 40), note: field(f, "note", 500) }, headers: { Prefer: "return=minimal" } });
          if (r.ok) done = true; else if (r.status !== 409) await fail("insert", r);
        }
        if (!done) throw new Error("code");
        hook({ id: code, name: name, phone: phone, addr: addr + " (Mua hộ, nhận: " + rphone + ")", note: "Mua hộ tại " + place + " · " + x.km + " km · " + field(f, "note", 200), total: x.fee.total, items: items.map(function (i) { return "[Mua hộ] " + i.n + " x" + i.q + (i.p ? " (~" + vnd(i.p) + ")" : ""); }) });
        msg(out, "✅ Đã gửi yêu cầu. <b>Mã của bạn: " + code + "</b> (hãy lưu lại cùng số điện thoại để tra cứu). Chúng tôi sẽ liên hệ xác nhận món và báo giá chính thức sớm nhất. Ước tính tạm tính: <b>" + vnd(x.fee.total) + "</b>.");
        f1.reset(); box.innerHTML = ""; addRow();
      } catch (err) { msg(out, 'Chưa gửi được yêu cầu, bạn thử lại hoặc nhắn qua <a href="' + ZALO + '" target="_blank" rel="noopener">Zalo</a> nhé.' + why(err), true); }
      finally { b.disabled = false; }
    });
    var last = null;
    async function look(code, phone, out) {
      var r = await api("/rest/v1/rpc/errand_lookup", { json: { p_code: code, p_phone: phone } });
      var rows2 = r.ok ? await r.json() : [];
      if (!rows2.length) return msg(out, "Không tìm thấy yêu cầu khớp mã và số điện thoại. Bạn kiểm tra lại giúp nhé.", true);
      var q = rows2[0], h = "<b>Mã " + esc(q.code) + "</b><br>Tình trạng: <b>" + esc(EL[q.status] || q.status) + "</b><br>Nơi mua: " + esc(q.buy_place) + "<br>Giao tới: " + esc(q.deliver_addr) + " (nhận: " + esc(q.recv_name || "") + " " + esc(q.recv_phone) + ")";
      h += "<br>Món: " + (Array.isArray(q.items) ? q.items.map(function (i) { return esc(i.n) + " x" + (+i.q || 1); }).join(", ") : "");
      var tot = (+q.quote_goods || 0) + (+q.quote_service || 0) + (+q.quote_ship || 0);
      if (tot > 0) h += "<br><br>Báo giá: tiền hàng " + vnd(q.quote_goods) + " + phí mua hộ " + vnd(q.quote_service) + " + phí chạy " + vnd(q.quote_ship) + " = <b>" + vnd(tot) + "</b>";
      else h += "<br>Ước tính ban đầu: " + vnd(q.est_total);
      if (q.admin_note) h += "<br>Ghi chú: " + esc(q.admin_note);
      if (q.status === "Đã báo giá") h += '<br><br><button class="btn sm" type="button" data-r="1">Đồng ý báo giá</button> <button class="btn sec sm" type="button" data-r="0">Hủy yêu cầu</button>';
      else if (q.status === "Mới" || q.status === "Khách đồng ý") h += '<br><br><button class="btn sec sm" type="button" data-r="0">Hủy yêu cầu</button>';
      last = { code: code, phone: phone }; msg(out, h);
    }
    f2.addEventListener("submit", async function (e) {
      e.preventDefault();
      var out = $("em2"), f = new FormData(f2);
      if (f.get("website")) return;
      if (!ON) return msg(out, "Tính năng này cần kết nối cơ sở dữ liệu.", true);
      var b = f2.querySelector("button.btn"); b.disabled = true;
      try { await look(field(f, "code", 20).toUpperCase(), field(f, "phone", 15), out); }
      catch (err) { msg(out, "Chưa tra cứu được, bạn thử lại sau nhé.", true); }
      finally { b.disabled = false; }
    });
    $("em2").addEventListener("click", async function (e) {
      var t = e.target, v = t && t.getAttribute && t.getAttribute("data-r");
      if (v === null || v === undefined || !last) return;
      if (v === "0" && !window.confirm("Bạn chắc chắn muốn hủy yêu cầu này?")) return;
      t.disabled = true;
      try {
        var r = await api("/rest/v1/rpc/errand_reply", { json: { p_code: last.code, p_phone: last.phone, p_accept: v === "1" } });
        var ok = r.ok ? await r.json() : false;
        if (!ok) return msg($("em2"), "Không cập nhật được (có thể yêu cầu đã chuyển sang bước khác). Bạn tra cứu lại giúp nhé.", true);
        await look(last.code, last.phone, $("em2"));
      } catch (err) { msg($("em2"), "Chưa gửi được, bạn thử lại sau nhé.", true); }
    });
  }

  if (page === "photo" && $("pf")) initPhoto();
  /* ===== Tra cứu vận đơn ===== */
  var CARRIERS = [
    { k: "GHN", n: "Giao Hàng Nhanh (GHN)", u: "https://donhang.ghn.vn/" },
    { k: "GHTK", n: "Giao Hàng Tiết Kiệm (GHTK)", u: "https://i.ghtk.vn/{c}" },
    { k: "J&T", n: "J&T Express", u: "https://jtexpress.vn/vi/tracking" },
    { k: "SPX", n: "SPX Express (Shopee Express)", u: "https://spx.vn/track" },
    { k: "Viettel Post", n: "Viettel Post", u: "https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/" },
    { k: "VNPost", n: "VNPost", u: "https://www.vnpost.vn/" },
    { k: "Ninja Van", n: "Ninja Van", u: "https://www.ninjavan.co/vi-vn/tracking" },
    { k: "LEX", n: "LEX (Lazada Express)", u: "https://lex.vn/tracking" }
  ];
  function guessCarrier(c) {
    c = String(c || "").trim().toUpperCase().replace(/\s+/g, "");
    if (/^SPX/.test(c)) return "SPX";
    if (/^[A-Z]{2}\d{9}VN$/.test(c)) return "VNPost";
    if (/^S\d+\.[A-Z0-9.]+$/.test(c)) return "GHTK";
    if (/^(NV|NJV)/.test(c)) return "Ninja Van";
    if (/^(LEX|LZD)/.test(c)) return "LEX";
    if (/^8\d{11}$/.test(c)) return "J&T";
    return "";
  }
  function carrierByName(n) {
    n = String(n || "").toLowerCase();
    return CARRIERS.filter(function (x) { return n.indexOf(x.k.toLowerCase()) >= 0 || n.indexOf(x.n.toLowerCase().split(" (")[0]) >= 0; })[0] || null;
  }
  function trackBtns(code, only) {
    var list = only ? [only] : CARRIERS;
    return '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' + list.map(function (x) {
      return '<a class="btn' + (only ? "" : " sec") + ' sm" href="' + esc(x.u.replace("{c}", encodeURIComponent(code))) + '" target="_blank" rel="noopener" data-copy="' + esc(code) + '">' + esc(x.n.split(" (")[0]) + "</a>";
    }).join("") + "</div>";
  }
  function initTrack() {
    var dmy = function (t) { try { return new Date(t).toLocaleDateString("vi-VN"); } catch (e) { return ""; } };
    var f1 = $("tf1"), f2 = $("tf2");
    var STEP = ["Mới", "Đã gọi", "Đang giao", "Hoàn thành"];
    function copy(t) { try { if (navigator.clipboard) navigator.clipboard.writeText(t); } catch (e) {} }
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("[data-copy]") : null;
      if (a) copy(a.getAttribute("data-copy"));
    });
    f1.addEventListener("submit", async function (e) {
      e.preventDefault();
      var out = $("tm1"), f = new FormData(f1);
      if (f.get("website")) return;
      var code = field(f, "code", 30).toUpperCase().replace(/\s+/g, ""), phone = field(f, "phone", 20).replace(/[^0-9]/g, "");
      if (phone.length < 9) return msg(out, "Số điện thoại chưa đúng.", true);
      if (!ON) return msg(out, 'Tính năng này cần kết nối cơ sở dữ liệu. Bạn nhắn <a href="' + ZALO + '" target="_blank" rel="noopener">Zalo</a> để được kiểm tra nhé.', true);
      var b = f1.querySelector("button.btn"); b.disabled = true;
      try {
        if (/^MH/.test(code)) {
          var r1 = await api("/rest/v1/rpc/errand_lookup", { json: { p_code: code, p_phone: phone } });
          var a1 = r1.ok ? await r1.json() : [];
          if (!a1.length) return msg(out, "Không tìm thấy đơn khớp mã và số điện thoại. Bạn kiểm tra lại giúp nhé.", true);
          var q = a1[0];
          return msg(out, "<b>Mã " + esc(q.code) + " (mua hộ)</b><br>Tình trạng: <b>" + esc(EL[q.status] || q.status) + "</b><br>Giao tới: " + esc(q.deliver_addr) + (q.admin_note ? "<br>Ghi chú: " + esc(q.admin_note) : ""));
        }
        var r = await api("/rest/v1/rpc/order_track", { json: { p_code: code, p_phone: phone } });
        var rows = r.ok ? await r.json() : [];
        if (!rows.length) return msg(out, "Không tìm thấy đơn khớp mã và số điện thoại. Bạn kiểm tra lại giúp nhé.", true);
        var o = rows[0], idx = STEP.indexOf(o.status), items = Array.isArray(o.items) ? o.items : [];
        var h = "<b>Mã " + esc(o.code) + "</b> · " + esc(dmy(o.created_at)) + "<br>Tình trạng: <b>" + esc(o.status) + "</b>";
        if (o.status === "Hủy") h += "<br>Đơn đã hủy.";
        else if (idx >= 0) h += '<br><small>' + STEP.map(function (s, i) { return (i <= idx ? "● " : "○ ") + s; }).join(" → ") + "</small>";
        h += "<br>Sản phẩm: " + items.map(function (i) { return esc(typeof i === "string" ? i : JSON.stringify(i)); }).join("; ") + "<br>Tổng: <b>" + vnd(o.total) + "</b>";
        if (o.tracking_no) {
          var cr = carrierByName(o.carrier);
          h += "<br><br>Đơn vị vận chuyển: <b>" + esc(o.carrier || "Đang cập nhật") + "</b><br>Mã vận đơn: <b>" + esc(o.tracking_no) + "</b>" + trackBtns(o.tracking_no, cr);
          if (cr) h += '<p class="muted" style="margin:6px 0 0">Nếu trang hãng chưa tự điền, dán mã vận đơn đã được sao chép.</p>';
        } else if (o.status === "Hủy") h += "";
        else h += "<br><br>Đơn chưa có mã vận đơn, shop sẽ cập nhật ngay khi giao cho hãng vận chuyển.";
        msg(out, h);
      } catch (err) { msg(out, "Chưa tra cứu được, bạn thử lại sau nhé.", true); }
      finally { b.disabled = false; }
    });
    f2.addEventListener("submit", function (e) {
      e.preventDefault();
      var out = $("tm2"), code = field(new FormData(f2), "vd", 40).replace(/\s+/g, "");
      if (code.length < 6) return msg(out, "Mã vận đơn quá ngắn, bạn kiểm tra lại nhé.", true);
      copy(code);
      var g = guessCarrier(code), c = g ? CARRIERS.filter(function (x) { return x.k === g; })[0] : null;
      var h = c ? "Mã <b>" + esc(code) + "</b> có thể là của <b>" + esc(c.n) + "</b>. Bấm nút để mở trang theo dõi chính thức (mã đã được sao chép, dán vào ô tra cứu nếu cần)." + trackBtns(code, c) + '<p class="muted" style="margin:10px 0 4px">Không đúng hãng? Chọn hãng khác:</p>' + trackBtns(code)
        : "Chưa nhận diện được hãng từ mã <b>" + esc(code) + "</b>. Hãy chọn hãng ghi trong tin nhắn giao hàng (mã đã được sao chép, dán vào ô tra cứu):" + trackBtns(code);
      msg(out, h);
    });
  }

  if (page === "errand" && $("ef1")) initErrand();
  if (page === "track" && $("tf1")) initTrack();
  if (page === "cashback" && $("cf1")) initCashback();
  if (typeof module !== "undefined") module.exports = { isShopee: isShopee, affLink: affLink, rand: rand, errandFee: errandFee, errandCfg: errandCfg };
})();
