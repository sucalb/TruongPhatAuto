/* ===== Trường Phát Auto – shop.js =====
 * Danh sách xe đã chọn (localStorage), tìm kiếm gợi ý, lọc danh mục,
 * trang chi tiết (phiên bản, màu, giá lăn bánh, trả góp), đặt cọc.
 */
(function () {
  "use strict";
  var D = window.TP;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var money = function (n) { return Math.round(n).toLocaleString("vi-VN") + "đ"; };
  var trieu = function (n) { n = n / 1e6; return n >= 1000 ? (n / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 3 }) + " tỷ" : Math.round(n) + " triệu"; };
  var qs = function (k) { return new URLSearchParams(location.search).get(k); };
  var fold = function (s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d"); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var store = {
    get: function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var car = function (ma) { return D.xe.filter(function (x) { return x.ma === ma; })[0]; };
  var cat = function (ma) { return D.danhMuc.filter(function (c) { return c.ma === ma; })[0]; };
  var from = function (x) { return Math.min.apply(null, x.ban.map(function (b) { return b.gia; })); };
  var COC = 10000000;

  /* ---------- Phí lăn bánh ---------- */
  var TINH = { hn: { t: "Hà Nội", tb: .12, bien: 20000000 }, hcm: { t: "TP. Hồ Chí Minh", tb: .10, bien: 20000000 }, khac: { t: "Tỉnh, thành khác", tb: .10, bien: 1000000 } };
  function lanBanh(x, gia, tinh) {
    var t = TINH[tinh] || TINH.hn, dien = x.loai === "dien";
    var rows = [
      ["Giá niêm yết", gia],
      ["Lệ phí trước bạ " + (dien ? "(xe điện được miễn)" : Math.round(t.tb * 100) + "%"), dien ? 0 : gia * t.tb],
      ["Biển số", x.loai === "ban-tai" ? 500000 : t.bien],
      ["Đăng kiểm", 340000],
      ["Phí đường bộ 1 năm", 1560000],
      ["Bảo hiểm TNDS bắt buộc", x.cho > 5 ? 873400 : 480700]
    ];
    return { rows: rows, tong: rows.reduce(function (a, r) { return a + r[1]; }, 0) };
  }
  function traGop(gia, tile, nam, lai) {
    var vay = gia * tile, n = nam * 12, goc = vay / n;
    return { vay: vay, traTruoc: gia - vay, thangDau: goc + vay * lai / 12, tongLai: vay * lai / 12 * (n + 1) / 2 };
  }

  /* ---------- Xe đã chọn ---------- */
  var Cart = {
    KEY: "tp_xe",
    raw: function () { return store.get(this.KEY, []).filter(function (i) { return car(i.ma); }); },
    save: function (v) { store.set(this.KEY, v); UI.count(); },
    add: function (ma, b, m) {
      var v = this.raw(), k = ma + "|" + b + "|" + m;
      if (!v.some(function (i) { return i.key === k; })) v.push({ key: k, ma: ma, b: b, m: m });
      this.save(v);
    },
    remove: function (k) { this.save(this.raw().filter(function (i) { return i.key !== k; })); },
    lines: function () { return this.raw().map(function (i) { var x = car(i.ma); return { key: i.key, x: x, ban: x.ban[i.b] || x.ban[0], mau: x.mau[i.m] || x.mau[0] }; }); }
  };

  var UI = {
    count: function () { var n = Cart.raw().length; $$("[data-count]").forEach(function (e) { e.textContent = n; e.toggleAttribute("data-zero", !n); }); },
    toast: function (html) { var t = $("#toast"); t.innerHTML = html; t.classList.add("on"); clearTimeout(UI._t); UI._t = setTimeout(function () { t.classList.remove("on"); }, 3200); }
  };

  function card(x) {
    var u = "xe.html?ma=" + x.ma;
    return '<article class="cc"><a class="cc__pic" href="' + u + '"><img src="' + x.anh + '" alt="' + esc(x.ten) + '" loading="lazy"></a><div class="cc__bd"><span class="cc__brand">' + esc(x.hang) +
      '</span><h3><a href="' + u + '">' + esc(x.ten.split(" ").slice(1).join(" ")) + '</a></h3><p class="cc__spec">' + x.cho + " chỗ · " + esc(x.may) + " · " + x.hp + ' hp</p><p class="cc__price"><small>Từ</small> ' + trieu(from(x)) + "</p></div></article>";
  }

  /* ---------- Tìm kiếm ---------- */
  function hay(x) { return fold([x.ten, x.hang, cat(x.loai).ten, x.may, x.cho + " cho", x.ban.map(function (b) { return b.t; }).join(" "), x.loai === "dien" ? "dien ev" : "", /dau/.test(fold(x.may)) ? "may dau diesel" : ""].join(" ")); }
  function search(q) {
    var f = fold(q), max = Infinity, m;
    if ((m = f.match(/duoi\s*(\d+(?:[.,]\d+)?)\s*(trieu|ty|tr)?/))) { max = parseFloat(m[1].replace(",", ".")) * (/ty/.test(m[2] || "") ? 1e9 : 1e6); f = f.replace(m[0], ""); }
    var words = f.split(/\s+/).filter(function (w) { return w && ["xe", "o", "to", "oto"].indexOf(w) < 0; });
    return D.xe.filter(function (x) { var h = hay(x); return from(x) <= max && words.every(function (w) { return h.indexOf(w) > -1; }); });
  }
  function suggest() {
    var inp = $("#q"), box = $("#suggest"); if (!inp) return; var idx = -1;
    inp.addEventListener("input", function () {
      var r = inp.value.trim() ? search(inp.value).slice(0, 5) : []; idx = -1;
      box.innerHTML = r.map(function (x) { return '<a href="xe.html?ma=' + x.ma + '"><img src="' + x.anh + '" alt=""><span>' + esc(x.ten) + "<small>Từ " + trieu(from(x)) + "</small></span></a>"; }).join("") ||
        (inp.value.trim() ? '<a href="tim-kiem.html?q=' + encodeURIComponent(inp.value) + '">Không thấy mẫu phù hợp. Xem tất cả →</a>' : "");
      box.classList.toggle("on", !!box.innerHTML);
    });
    inp.addEventListener("keydown", function (e) {
      var a = $$("a", box); if (!a.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); idx = (idx + (e.key === "ArrowDown" ? 1 : -1) + a.length) % a.length; a.forEach(function (n, i) { n.classList.toggle("on", i === idx); }); }
      else if (e.key === "Enter" && idx > -1) { e.preventDefault(); location.href = a[idx].href; }
      else if (e.key === "Escape") box.classList.remove("on");
    });
    document.addEventListener("click", function (e) { if (!e.target.closest(".search")) box.classList.remove("on"); });
  }

  /* ---------- Trang ---------- */
  var pages = {
    cat: function (m) {
      var list = D.xe.filter(function (x) { return x.loai === m.dataset.cat; });
      function draw() {
        var hs = $$("input[name=hang]:checked").map(function (i) { return i.value; }), g = $("input[name=gia]:checked").value.split("-").map(Number), s = $("#sort").value;
        var r = list.filter(function (x) { var p = from(x) / 1e6; return (!hs.length || hs.indexOf(x.hang) > -1) && (g.length < 2 || (p >= g[0] && p < g[1])); });
        if (s) r = r.slice().sort(function (a, b) { return s === "lo" ? from(a) - from(b) : s === "hi" ? from(b) - from(a) : b.hp - a.hp; });
        $("#list").innerHTML = r.map(card).join("") || '<p class="empty">Không có mẫu nào khớp bộ lọc. Bỏ bớt điều kiện để xem thêm.</p>';
        $("#cnt").textContent = r.length + " mẫu";
      }
      $$(".filter input, #sort").forEach(function (i) { i.addEventListener("change", draw); });
    },
    search: function () {
      var q = qs("q") || "", r = q ? search(q) : D.xe;
      $("#q2").value = q;
      $("#cnt").textContent = q ? r.length + " mẫu khớp “" + q + "”" : "Tất cả " + r.length + " mẫu xe";
      $("#list").innerHTML = r.map(card).join("") || '<p class="empty">Chưa tìm thấy mẫu nào. Thử tên hãng (Toyota, VinFast), kiểu xe (7 chỗ, bán tải) hoặc “dưới 700 triệu”.</p>';
    },
    car: function () {
      var x = car(qs("ma")) || D.xe[0], c = cat(x.loai);
      document.title = x.ten + " – giá lăn bánh, thông số – Trường Phát Auto";
      var vers = x.ban.map(function (b, i) { return '<label><input type="radio" name="ban" value="' + i + '"' + (i ? "" : " checked") + "><span>" + esc(b.t) + "</span><b>" + money(b.gia) + "</b></label>"; }).join("");
      var sw = x.mau.map(function (m, i) { return '<label style="background:' + m.hex + '" title="' + m.t + '"><input type="radio" name="mau" value="' + i + '"' + (i ? "" : " checked") + ' aria-label="' + m.t + '"></label>'; }).join("");
      var spec = [["Số chỗ", x.cho + " chỗ"], ["Động cơ", x.may], ["Công suất", x.hp + " hp"], ["Hộp số", x.hop], [x.loai === "dien" ? "Quãng đường" : "Tiêu hao", x.tieuHao], ["Xuất xứ", x.xuatXu], ["Phiên bản", x.ban.length], ["Bảo hành", x.loai === "dien" ? "10 năm" : "3 – 5 năm"]];
      var rel = D.xe.filter(function (y) { return y.loai === x.loai && y.ma !== x.ma; }).slice(0, 4);
      $("#car").innerHTML = '<nav class="crumb" aria-label="Đường dẫn" style="margin:20px 0"><a href="index.html">Trang chủ</a> / <a href="' + c.trang + '">' + c.ten + "</a> / <span>" + esc(x.ten) + "</span></nav>" +
        '<div class="pd"><div class="gal"><img id="carImg" src="' + x.anh + '" alt="' + esc(x.ten) + '"></div><div>' +
        '<span class="pd__brand">' + esc(x.hang) + " · " + c.ten + "</span><h1>" + esc(x.ten.split(" ").slice(1).join(" ")) + '</h1><p class="pd__price" id="price"></p>' +
        '<fieldset class="opt"><legend>Phiên bản</legend><div class="vers">' + vers + "</div></fieldset>" +
        '<fieldset class="opt"><legend>Màu ngoại thất <span class="swn" id="mauTen">' + x.mau[0].t + '</span></legend><div class="sw">' + sw + "</div></fieldset>" +
        '<div class="pd__act"><button class="btn" type="button" id="add">Chọn xe này, đặt cọc 10 triệu</button></div>' +
        '<p class="pd__note">Tiền cọc hoàn lại 100% nếu hủy trong 7 ngày. Tư vấn viên gọi lại trong 2 giờ làm việc.</p></div></div>' +
        '<dl class="specs">' + spec.map(function (s) { return "<div><dt>" + s[0] + "</dt><dd>" + esc(s[1]) + "</dd></div>"; }).join("") + "</dl>" +
        '<div class="calc"><section class="box"><h2>Giá lăn bánh</h2><label>Nơi đăng ký<select id="tinh"><option value="hn">Hà Nội</option><option value="hcm">TP. Hồ Chí Minh</option><option value="khac">Tỉnh, thành khác</option></select></label><dl class="rows" id="lb"></dl></section>' +
        '<section class="box"><h2>Trả góp</h2><label>Vay <b id="tlv">70%</b> giá xe<input type="range" id="tl" min="20" max="80" step="10" value="70"></label><label>Thời hạn <b id="nv">6 năm</b><input type="range" id="nam" min="1" max="8" value="6"></label><dl class="rows" id="tg"></dl></section></div>' +
        (rel.length ? '<section class="rel"><h2>Cùng dòng ' + c.ten + '</h2><div class="grid">' + rel.map(card).join("") + "</div></section>" : "");
      function draw() {
        var b = x.ban[+$("input[name=ban]:checked").value], lb = lanBanh(x, b.gia, $("#tinh").value), g = traGop(b.gia, $("#tl").value / 100, +$("#nam").value, .085);
        $("#price").innerHTML = money(b.gia) + "<small>Giá niêm yết " + esc(b.t) + ". Lăn bánh khoảng " + trieu(lb.tong) + "</small>";
        $("#lb").innerHTML = lb.rows.map(function (r) { return "<div><dt>" + r[0] + "</dt><dd>" + money(r[1]) + "</dd></div>"; }).join("") + '<div class="tot"><dt>Tổng lăn bánh</dt><dd>' + money(lb.tong) + "</dd></div>";
        $("#tlv").textContent = $("#tl").value + "%"; $("#nv").textContent = $("#nam").value + " năm";
        $("#tg").innerHTML = "<div><dt>Số tiền vay</dt><dd>" + money(g.vay) + "</dd></div><div><dt>Trả trước (chưa gồm phí)</dt><dd>" + money(g.traTruoc) + "</dd></div><div><dt>Lãi suất tham khảo</dt><dd>8,5%/năm</dd></div><div><dt>Tổng lãi ước tính</dt><dd>" + money(g.tongLai) + '</dd></div><div class="tot"><dt>Trả tháng đầu</dt><dd>' + money(g.thangDau) + "</dd></div>";
      }
      $$("#car input, #tinh").forEach(function (i) { i.addEventListener("input", draw); });
      $$("input[name=mau]").forEach(function (i) { i.addEventListener("change", function () { $("#mauTen").textContent = x.mau[i.value].t; }); });
      $("#add").addEventListener("click", function () {
        Cart.add(x.ma, +$("input[name=ban]:checked").value, +$("input[name=mau]:checked").value);
        UI.toast("Đã thêm " + esc(x.ten) + ' vào danh sách đặt cọc.<a href="gio-hang.html">Xem</a>');
      });
      draw();
    },
    cart: function () {
      function draw() {
        var L = Cart.lines();
        if (!L.length) { $("#cart").innerHTML = '<p class="empty">Chưa chọn xe nào. <a href="tim-kiem.html">Xem các mẫu xe</a></p>'; return; }
        $("#cart").innerHTML = '<div class="cart"><div>' + L.map(function (l) {
          return '<div class="cl"><a href="xe.html?ma=' + l.x.ma + '"><img src="' + l.x.anh + '" alt="' + esc(l.x.ten) + '"></a><div><h3>' + esc(l.x.ten) + "</h3><p>Phiên bản " + esc(l.ban.t) + '</p><p><span class="dot" style="background:' + l.mau.hex + '"></span>' + l.mau.t +
            '</p></div><div class="cl__r"><b>' + money(l.ban.gia) + '</b><p>Cọc ' + money(COC) + '</p><button class="link" data-rm="' + l.key + '">Bỏ xe này</button></div></div>';
        }).join("") + '</div><aside class="sum"><h2>Tạm tính</h2><dl class="rows"><div><dt>Số xe</dt><dd>' + L.length + "</dd></div><div><dt>Tổng giá niêm yết</dt><dd>" + money(L.reduce(function (a, l) { return a + l.ban.gia; }, 0)) +
          '</dd></div><div class="tot"><dt>Tiền cọc</dt><dd>' + money(COC * L.length) + '</dd></div></dl><a class="btn" href="thanh-toan.html">Tiếp tục đặt cọc</a><p class="muted" style="font-size:13px">Phần còn lại thanh toán khi ký hợp đồng hoặc qua ngân hàng nếu mua trả góp.</p></aside></div>';
        $$("[data-rm]").forEach(function (b) { b.addEventListener("click", function () { Cart.remove(b.dataset.rm); draw(); }); });
      }
      draw();
    },
    checkout: function () {
      var f = $("#coForm"), L = Cart.lines();
      function sum() {
        var t = $("#tinh").value;
        $("#sum").innerHTML = "<h2>Xe đặt cọc</h2>" + (L.length ? L.map(function (l) { return '<dl class="rows"><div><dt>' + esc(l.x.ten) + " " + esc(l.ban.t) + " · " + l.mau.t + "</dt><dd>" + money(l.ban.gia) + "</dd></div><div><dt>Lăn bánh tại " + TINH[t].t + "</dt><dd>" + money(lanBanh(l.x, l.ban.gia, t).tong) + "</dd></div></dl>"; }).join("") +
          '<dl class="rows"><div class="tot"><dt>Cọc cần nộp</dt><dd>' + money(COC * L.length) + "</dd></div></dl>" : '<p>Chưa có xe nào. <a href="tim-kiem.html">Chọn xe</a></p>');
      }
      $("#tinh").addEventListener("change", sum); sum();
      var rules = { ten: function (v) { return v.trim().length >= 2 || "Nhập họ tên"; }, sdt: function (v) { return /^0\d{9}$/.test(v.replace(/\s/g, "")) || "Số điện thoại gồm 10 số, bắt đầu bằng 0"; },
        email: function (v) { return !v || /^\S+@\S+\.\S+$/.test(v) || "Email chưa đúng"; }, cccd: function (v) { return /^\d{12}$/.test(v.trim()) || "CCCD gồm 12 số"; },
        dc: function (v) { return f.nhan.value !== "nha" || v.trim().length > 5 || "Nhập địa chỉ giao xe"; } };
      f.addEventListener("submit", function (e) {
        e.preventDefault(); var bad = null;
        Object.keys(rules).forEach(function (k) {
          var el = f[k], r = rules[k](el.value), old = el.parentNode.querySelector(".err"); if (old) old.remove();
          el.setAttribute("aria-invalid", r !== true);
          if (r !== true) { el.insertAdjacentHTML("afterend", '<span class="err">' + r + "</span>"); bad = bad || el; }
        });
        if (!L.length) { UI.toast("Chưa có xe nào để đặt cọc."); return; }
        if (bad) { bad.focus(); return; }
        var ma = "TP" + Date.now().toString().slice(-7);
        store.set("tp_don", (store.get("tp_don", [])).concat([{ ma: ma, ten: f.ten.value, xe: L.map(function (l) { return l.key; }), luc: new Date().toISOString() }]));
        Cart.save([]);
        $(".co").innerHTML = '<div class="done"><h2>Đã nhận yêu cầu đặt cọc</h2><p>Mã đặt cọc <b>' + ma + "</b>. Tư vấn viên sẽ gọi số " + esc(f.sdt.value) + " trong 2 giờ làm việc để xác nhận và gửi hợp đồng.</p>" +
          (f.tt.value === "ck" ? "<p>Chuyển khoản " + money(COC * L.length) + " tới Vietcombank 0011 0023 1423, Công ty TNHH Trường Phát Auto, nội dung <b>" + ma + "</b>.</p>" : "<p>Mời anh/chị đến showroom 88 Phạm Hùng trong 48 giờ để nộp cọc.</p>") +
          '<a class="btn" href="index.html">Về trang chủ</a></div>';
        window.scrollTo(0, 0);
      });
    }
  };

  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-act]"); if (!a) return;
    var on = a.dataset.act === "menu"; $("#mnav").classList.toggle("on", on); $(".hd__menu").setAttribute("aria-expanded", on);
  });
  UI.count(); suggest();
  var m = $("#page"); if (m && pages[m.dataset.page]) pages[m.dataset.page](m);
})();
