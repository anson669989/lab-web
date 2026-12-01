// 共用版面、語言切換與各頁渲染（一般不需要修改，內容請改 data.js）
(function () {
  "use strict";
  var L = window.LAB;
  var page = document.body.getAttribute("data-page");

  // ---------- 語言 ----------
  var lang = "zh";
  try {
    var saved = localStorage.getItem("lab-lang");
    if (saved === "zh" || saved === "en") lang = saved;
  } catch (e) {}

  var NAV = [
    ["home", "首頁", "Home", "index.html"],
    ["research", "研究", "Research", "research.html"],
    ["members", "成員", "People", "members.html"],
    ["publications", "論文", "Publications", "publications.html"],
    ["courses", "課程", "Teaching", "courses.html"],
    ["contact", "聯絡", "Contact", "contact.html"],
  ];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // t：取目前語言的文字；u：介面字串
  function t(o) { return o == null ? "" : typeof o === "string" ? o : (o[lang] || o.zh || ""); }
  function T(o) { return esc(t(o)); }
  function u(z, e) { return esc(lang === "en" ? e : z); }

  // ---------- 亂數（固定種子，畫面可重現） ----------
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var x = Math.imul(s ^ (s >>> 15), 1 | s);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- 泡孔生成：成核 → 成長 → 互相擠壓成多邊形 ----------
  // 先以不重疊圓形堆積決定成核點與泡孔大小，再用「冪圖 power diagram」切出每個泡孔的邊界，
  // 邊界向內退縮半個壁厚即成泡孔壁。動畫是圓形由成核點長大、被鄰居擋住後變成多邊形。
  var foamId = 0;
  function foamSVG(o) {
    var w = o.w, h = o.h, rnd = rng(o.seed), wall = o.wall || 3;
    var sites = [];
    for (var i = 0; i < 12000 && sites.length < o.count; i++) {
      var r = o.rMin + (o.rMax - o.rMin) * Math.pow(rnd(), 2.4);
      var x = -10 + rnd() * (w + 20), y = -10 + rnd() * (h + 20);
      var ok = true;
      for (var k = 0; k < sites.length; k++) {
        var c = sites[k];
        if (Math.hypot(c.x - x, c.y - y) < c.r + r + 1.5) { ok = false; break; }
      }
      if (ok) sites.push({ x: x, y: y, r: r });
    }
    var pad = 30;
    var box = [[-pad, -pad], [w + pad, -pad], [w + pad, h + pad], [-pad, h + pad]];
    function clip(poly, ax, ay, b) { // 保留 ax*x + ay*y <= b
      var out = [];
      for (var i = 0; i < poly.length; i++) {
        var p = poly[i], q = poly[(i + 1) % poly.length];
        var dp = ax * p[0] + ay * p[1] - b, dq = ax * q[0] + ay * q[1] - b;
        if (dp <= 0) out.push(p);
        if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
          var s = dp / (dp - dq);
          out.push([p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])]);
        }
      }
      return out;
    }
    var id = "f" + (++foamId);
    var cells = sites.map(function (a, i) {
      var poly = box;
      for (var j = 0; j < sites.length && poly.length; j++) {
        if (j === i) continue;
        var b = sites[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d > (a.r + b.r) * 3.2 + 60) continue;
        var rhs = (b.x * b.x + b.y * b.y) - (a.x * a.x + a.y * a.y) + a.r * a.r - b.r * b.r - wall * d;
        poly = clip(poly, 2 * dx, 2 * dy, rhs);
      }
      var R = 0;
      poly.forEach(function (p) { R = Math.max(R, Math.hypot(p[0] - a.x, p[1] - a.y)); });
      return { a: a, poly: poly, R: R, delay: rnd() * 1.8 };
    }).filter(function (c) { return c.poly.length > 2; });

    var defs = '<defs><radialGradient id="' + id + 'g" cx="42%" cy="38%" r="70%">' +
      '<stop offset="0" class="cg0"/><stop offset=".7" class="cg1"/><stop offset="1" class="cg2"/></radialGradient>' +
      cells.map(function (c, i) {
        return '<clipPath id="' + id + "c" + i + '"><polygon points="' +
          c.poly.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ") + '"/></clipPath>';
      }).join("") + "</defs>";
    var body = cells.map(function (c, i) {
      return '<g clip-path="url(#' + id + "c" + i + ')"><circle class="cell" cx="' + c.a.x.toFixed(1) + '" cy="' + c.a.y.toFixed(1) +
        '" r="' + (c.R + 1).toFixed(1) + '" fill="url(#' + id + 'g)" style="animation-delay:' + c.delay.toFixed(2) + 's"/></g>';
    }).join("");
    return '<svg class="foam' + (o.animate ? " grow" : "") + '" viewBox="0 0 ' + w + " " + h +
      '" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<rect class="matrix" width="' + w + '" height="' + h + '"/>' + defs + body + "</svg>";
  }

  // ---------- 研究主題插圖 ----------
  function svgWrap(inner) {
    return '<svg class="art" viewBox="0 0 320 200" aria-hidden="true" focusable="false">' + inner + "</svg>";
  }
  var ART = {
    graphene: function () {
      var s = "", rr = 13, hw = rr * Math.sqrt(3) / 2, row, col;
      for (row = -1; row < 12; row++) {
        for (col = -1; col < 16; col++) {
          var cx = col * hw * 2 + (row % 2 ? hw : 0), cy = row * rr * 1.5;
          var pts = [];
          for (var k = 0; k < 6; k++) {
            var ang = Math.PI / 6 + k * Math.PI / 3;
            pts.push((cx + rr * Math.cos(ang)).toFixed(1) + "," + (cy + rr * Math.sin(ang)).toFixed(1));
          }
          s += '<polygon points="' + pts.join(" ") + '"/>';
        }
      }
      var flake = "M70 120 L150 70 L250 92 L190 150 Z";
      return svgWrap(
        '<defs><clipPath id="gflake"><path d="' + flake + '"/></clipPath></defs>' +
        '<g class="a-faint">' + s + "</g>" +
        '<g class="a-lattice" clip-path="url(#gflake)">' + s + "</g>" +
        '<path class="a-strong" d="' + flake + '"/>' +
        '<circle class="a-cell" cx="58" cy="52" r="26"/><circle class="a-cell" cx="268" cy="160" r="22"/><circle class="a-cell" cx="112" cy="168" r="14"/>');
    },
    foam: function () {
      return foamSVG({ w: 320, h: 200, count: 60, rMin: 5, rMax: 30, wall: 2.2, seed: 7319 });
    },
    fiber: function () {
      var s = "", r = rng(41);
      for (var i = 0; i < 9; i++) {
        var y = 18 + i * 21 + r() * 6, a = 6 + r() * 10;
        s += '<path class="' + (i === 4 ? "a-accent" : "a-strong") + '" d="M-10 ' + y.toFixed(1) +
          " C 80 " + (y - a).toFixed(1) + ", 160 " + (y + a).toFixed(1) + ", 330 " + (y - a / 2).toFixed(1) +
          '" style="stroke-width:' + (2 + r() * 4).toFixed(1) + '"/>';
      }
      var d = "";
      for (var k = 0; k < 70; k++) d += '<circle cx="' + (r() * 320).toFixed(0) + '" cy="' + (r() * 200).toFixed(0) + '" r="1.4"/>';
      return svgWrap('<g class="a-dots">' + d + "</g>" + s);
    },
    stf: function () {
      var r = rng(9), s = "";
      for (var i = 0; i < 34; i++) s += '<circle class="a-cell" cx="' + (14 + r() * 122).toFixed(0) + '" cy="' + (20 + r() * 160).toFixed(0) + '" r="6"/>';
      var cl = [[220, 70], [250, 135], [285, 60]];
      cl.forEach(function (c) {
        for (var j = 0; j < 9; j++) {
          var ang = j * 2.4, rad = 7 + (j % 3) * 7;
          s += '<circle class="a-fill" cx="' + (c[0] + Math.cos(ang) * rad).toFixed(0) + '" cy="' + (c[1] + Math.sin(ang) * rad).toFixed(0) + '" r="6"/>';
        }
      });
      return svgWrap(s +
        '<path class="a-strong" d="M150 100 H180"/><path class="a-strong" d="M172 92 L182 100 L172 108"/>' +
        '<path class="a-faint-line" d="M160 186 H310 M160 14 H310"/><path class="a-accent" d="M170 186 L300 14"/>');
    },
    rheo: function () {
      return svgWrap(
        '<path class="a-strong" d="M40 20 V172 H300"/>' +
        '<g class="a-faint-line"><path d="M40 60 H300 M40 100 H300 M40 140 H300 M100 20 V172 M160 20 V172 M220 20 V172 M280 20 V172"/></g>' +
        '<path class="a-ink" d="M44 52 C 110 54, 150 70, 200 110 S 270 160, 296 166"/>' +
        '<path class="a-accent" d="M44 92 C 110 96, 150 110, 186 120 C 200 124, 206 60, 230 40 S 280 30, 296 30"/>' +
        '<text x="168" y="196" class="a-label">γ̇</text><text x="16" y="100" class="a-label">η</text>');
    },
    package: function () {
      // 模封覆晶封裝截面：模封材料（含二氧化矽填料）／晶片／C4 凸塊＋底部填充膠／多層基板／BGA 錫球／電路板
      // 焊點在回焊與組裝後受壓，呈中間外凸的扁桶狀（寬大於高），上下與焊墊完整接觸
      function joint(x, top, bot, hc, hb) {
        var h = bot - top, k = h * 0.22, w = hb * 1.18;
        return '<path class="a-fill" d="M' + (x - hc) + " " + top +
          " C " + (x - w) + " " + (top + k) + ", " + (x - w) + " " + (bot - k) + ", " + (x - hc) + " " + bot +
          " H " + (x + hc) + " C " + (x + w) + " " + (bot - k) + ", " + (x + w) + " " + (top + k) + ", " + (x + hc) + " " + top + ' Z"/>';
      }
      function pad(x, y, hw) { return '<rect class="a-pad" x="' + (x - hw) + '" y="' + y + '" width="' + hw * 2 + '" height="2"/>'; }
      var i, x, c4 = "", bga = "", pads = "", layers = "";
      // C4 凸塊：晶片底 112 → 基板頂 124
      for (i = 0; i < 8; i++) { x = 83 + i * 22; c4 += joint(x, 112, 124, 5, 8); pads += pad(x, 122, 7); }
      // BGA 錫球：基板底 150 → 電路板頂 167
      for (i = 0; i < 7; i++) { x = 58 + i * 34; bga += joint(x, 150, 167, 10, 13.5); pads += pad(x, 150, 12) + pad(x, 165, 12); }
      // 基板內部銅層與導通孔
      [130, 137, 144].forEach(function (y, j) {
        for (var s = 0; s < 6; s++) {
          var x0 = 38 + s * 42 + (j % 2) * 14;
          layers += '<path d="M' + x0 + " " + y + " H " + Math.min(x0 + 26, 282) + '"/>';
        }
      });
      [70, 126, 182, 238].forEach(function (vx) { layers += '<path d="M' + vx + ' 126 V 148"/>'; });
      // 模封材料中的球形二氧化矽填料（大小不一）
      var fill = "", fr = rng(11);
      for (i = 0; i < 260; i++) {
        var fx = 32 + fr() * 256, fy = 62 + fr() * 60, rr = 0.8 + Math.pow(fr(), 2) * 2.6;
        if (fx > 70 && fx < 250 && fy > 78) continue; // 晶片與底膠區域不畫
        fill += '<circle cx="' + fx.toFixed(1) + '" cy="' + fy.toFixed(1) + '" r="' + rr.toFixed(1) + '"/>';
      }
      return svgWrap('<g transform="translate(0 -24)">' +
        '<rect class="a-pcb" x="10" y="167" width="300" height="20" rx="1"/>' +
        '<rect class="a-panel" x="30" y="124" width="260" height="26" rx="1"/>' +
        '<g class="a-cu">' + layers + "</g>" +
        '<rect class="a-mold" x="30" y="60" width="260" height="64"/>' +
        '<g class="a-filler">' + fill + "</g>" +
        '<path class="a-under" d="M54 124 Q70 123 72 98 V112 H248 V98 Q250 123 266 124 Z"/>' +
        pads + c4 + bga +
        '<rect class="a-die" x="72" y="80" width="176" height="32" rx="1"/></g>');
    },
  };
  function art(k) { return ART[k] ? ART[k]() : ""; }

  // ---------- 共用區塊 ----------
  function pageHead(titleZ, titleE, intro) {
    return '<section class="page-head"><div class="wrap"><h1>' + u(titleZ, titleE) + "</h1>" +
      (intro ? '<p class="lede">' + T(intro) + "</p>" : "") + "</div></section>";
  }
  function brandMark() {
    return '<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 L35 12 L33 29 L19 37 L6 28 L5 12 Z"/>' +
      '<circle cx="15" cy="16" r="6"/><circle cx="25" cy="25" r="5"/><circle cx="26" cy="13" r="3"/></svg>';
  }

  function header() {
    return '<div class="wrap header-inner">' +
      '<a class="brand" href="index.html">' + brandMark() +
      '<span class="brand-text"><span class="brand-name">' + T(L.name) + '</span><span class="brand-unit">' +
      u("臺灣科技大學 材料科學與工程系", "Materials Science & Engineering, NTUST") + "</span></span></a>" +
      '<nav class="nav" id="site-nav" aria-label="' + u("主選單", "Main") + '">' +
      NAV.map(function (n) {
        return '<a href="' + n[3] + '"' + (n[0] === page ? ' aria-current="page"' : "") + ">" + u(n[1], n[2]) + "</a>";
      }).join("") + "</nav>" +
      '<button class="lang-btn" type="button" data-lang="' + (lang === "zh" ? "en" : "zh") + '" lang="' + (lang === "zh" ? "en" : "zh-Hant") +
      '" aria-label="' + (lang === "zh" ? "Switch to English" : "切換為中文") + '">' + (lang === "zh" ? "EN" : "中文") + "</button>" +
      '<button class="nav-toggle" type="button" aria-label="' + u("選單", "Menu") + '" aria-expanded="false" aria-controls="site-nav"><span></span><span></span></button>' +
      "</div>";
  }

  function footer() {
    var c = L.contact;
    return '<div class="wrap footer-grid">' +
      '<div class="f-brand">' + brandMark() + "<div><strong>" + T(L.name) + "</strong><p>" + T(L.unit) + "</p></div></div>" +
      "<div><h2>" + u("地址", "Address") + "</h2><p>" + T(c.address) + "</p><p>" + T(c.lab) + "</p></div>" +
      "<div><h2>" + u("聯絡", "Contact") + '</h2><p><a href="mailto:' + esc(c.email) + '">' + esc(c.email) + "</a></p><p>" + esc(c.phone) + "</p></div>" +
      '<nav aria-label="' + u("頁尾連結", "Footer") + '"><h2>' + u("網站", "Site") + "</h2>" +
      NAV.slice(1).map(function (n) { return '<a href="' + n[3] + '">' + u(n[1], n[2]) + "</a>"; }).join("") + "</nav>" +
      '<p class="copy">© ' + new Date().getFullYear() + " " + T(L.name) + "</p></div>";
  }

  function honorRows(list) {
    return '<ol class="honors">' + list.map(function (h) {
      return '<li><span class="yr">' + esc(h.year) + "</span><span>" + T(h) + "</span></li>";
    }).join("") + "</ol>";
  }

  // ---------- 各頁 ----------
  function home() {
    var p = L.pi;
    return '<section class="hero"><div class="wrap hero-grid">' +
      '<div class="hero-text">' +
      '<p class="hero-unit">' + T(L.unit) + "</p>" +
      '<h1 class="hero-title">' + (lang === "zh" ? (L.heroLines || [L.name.zh]).map(esc).join("<br>") : esc(L.name.en)) + "</h1>" +
      '<p class="hero-tag">' + T(L.tagline) + "</p>" +
      '<div class="actions"><a class="btn" href="research.html">' + u("研究方向", "Our research") + "</a>" +
      '<a class="btn btn-line" href="contact.html#join">' + u("加入我們", "Join the lab") + "</a></div>" +
      "</div>" +
      '<figure class="micrograph"><div class="micro-frame" id="micro">' +
      foamSVG({ w: 720, h: 560, count: 150, rMin: 7, rMax: 70, wall: 3.2, seed: 20240611, animate: true }) +
      '<div class="scalebar" aria-hidden="true"><span></span>100 μm</div></div>' +
      "<figcaption><span>" + u("示意圖：氣泡在高分子熔體中成核、成長，彼此擠壓成多邊形泡孔。",
        "Illustration: bubbles nucleate and grow in a polymer melt until they press into polygonal cells.") + "</span>" +
      '<button type="button" class="refoam">' + u("重新發泡", "Foam again") + "</button></figcaption></figure>" +
      "</div></section>" +

      '<section class="section"><div class="wrap">' +
      '<div class="sec-head"><h2>' + u("研究方向", "Research") + '</h2><a class="link" href="research.html">' + u("完整介紹", "Full overview") + "</a></div>" +
      '<div class="tiles">' + L.research.map(function (r, i) {
        return '<a class="tile' + (r.planned ? " featured" : "") + '" href="research.html#topic-' + i + '">' +
          '<div class="tile-art">' + art(r.art) + "</div>" +
          '<div class="tile-body">' + (r.planned ? '<span class="badge">' + u("最新方向", "New direction") + "</span>" : "") +
          "<h3>" + T(r.title) + "</h3><p>" + T(r.desc) + "</p></div></a>";
      }).join("") + "</div></div></section>" +

      '<section class="section alt"><div class="wrap about-grid">' +
      '<div><h2 class="h2">' + u("關於實驗室", "About the lab") + '</h2><p class="lede">' + T(L.intro) + "</p></div>" +
      '<a class="pi-card" href="members.html"><img src="' + esc(p.photo) + '" alt="" width="120" height="150" loading="lazy">' +
      '<div><span class="pi-role">' + u("實驗室主持人", "Principal investigator") + "</span>" +
      "<strong>" + T(p.name) + " " + T(p.title) + "</strong><p>" + T(p.expertise) + "</p>" +
      '<span class="link">' + u("個人簡歷", "Profile") + "</span></div></a>" +
      "</div></section>" +

      '<section class="section"><div class="wrap news-grid">' +
      '<div class="sec-head"><h2>' + u("榮譽與動態", "Honors & news") + '</h2><a class="link" href="publications.html#honors">' + u("全部紀錄", "All records") + "</a></div>" +
      honorRows(L.honors.slice(0, 6)) + "</div></section>" +

      joinBand();
  }

  function joinBand() {
    return '<section class="join-band" id="join"><div class="wrap join-inner">' +
      "<div><h2>" + u("加入我們", "Join us") + "</h2><p>" + T(L.contact.join) + "</p></div>" +
      '<a class="btn btn-invert" href="mailto:' + esc(L.contact.email) + "?subject=" +
      encodeURIComponent(lang === "zh" ? "加入實驗室詢問" : "Inquiry about joining the lab") + '">' +
      u("寄信給葉老師", "Email Prof. Yeh") + "</a></div></section>";
  }

  function research() {
    var flow = [
      ["配方與填料", "Formulation", "基材、石墨烯、纖維與粒子的選擇與分散", "Matrix, graphene, fibers and particles, and how they disperse"],
      ["加工與發泡", "Processing", "超臨界流體發泡、擠出、射出與珠粒發泡", "Supercritical foaming, extrusion, molding and bead foaming"],
      ["結構", "Structure", "泡孔密度與尺寸、纖維界面、粒子團簇", "Cell density and size, fiber interfaces, particle clusters"],
      ["性能", "Performance", "輕量、強度、吸能、導電與介電性質", "Weight, strength, energy absorption, electrical and dielectric behavior"],
    ];
    return pageHead("研究", "Research", L.intro) +
      '<section class="section"><div class="wrap"><h2 class="h2">' + u("研究架構", "How the work fits together") + "</h2>" +
      '<p class="note">' + u("流變量測貫穿每個環節，把加工條件、材料結構與最終性能連在一起。",
        "Rheology runs through every step, linking processing conditions, structure and final properties.") + "</p>" +
      '<ol class="flow">' + flow.map(function (f) {
        return "<li><strong>" + u(f[0], f[1]) + "</strong><span>" + u(f[2], f[3]) + "</span></li>";
      }).join("") + '</ol><p class="flow-rheo">' + u("高分子與複合材料流變學", "Polymer and composite rheology") + "</p></div></section>" +
      '<section class="section alt"><div class="wrap">' + L.research.map(function (r, i) {
        return '<article class="topic" id="topic-' + i + '">' +
          '<div class="topic-art">' + art(r.art) + "</div>" +
          '<div class="topic-body">' + (r.planned ? '<span class="badge">' + u("最新方向", "New direction") + "</span>" : "") +
          "<h2>" + T(r.title) + "</h2><p>" + T(r.desc) + "</p>" +
          '<ul class="tags" aria-label="' + u("關鍵字", "Keywords") + '">' + r.tags.map(function (g) { return "<li>" + T(g) + "</li>"; }).join("") + "</ul>" +
          "</div></article>";
      }).join("") + "</div></section>" + joinBand();
  }

  function timeline(list) {
    return '<ol class="timeline">' + list.map(function (x) {
      return '<li><span class="yr">' + esc(x.year || "") + "</span><span>" + T(x) + "</span></li>";
    }).join("") + "</ol>";
  }

  function members() {
    var p = L.pi;
    var groups = L.members.filter(function (g) { return g.people.length; });
    var students = groups.length
      ? groups.map(function (g) {
          return '<h3 class="h3">' + T(g.group) + '</h3><ul class="people">' + g.people.map(function (m) {
            var av = m.photo
              ? '<img src="' + esc(m.photo) + '" alt="" width="160" height="200" loading="lazy">'
              : '<span class="ph" aria-hidden="true">' + esc(t(m.name).charAt(0)) + "</span>";
            return '<li class="person">' + av + "<strong>" + T(m.name) + "</strong>" +
              (m.role ? "<span>" + T(m.role) + "</span>" : "") + (m.topic ? '<span class="topic-line">' + T(m.topic) + "</span>" : "") + "</li>";
          }).join("") + "</ul>";
        }).join("")
      : '<div class="empty"><p>' + u("學生名單整理中。對研究主題有興趣的同學，歡迎與我們聯絡。",
          "The student list is being updated. If our research interests you, get in touch.") + "</p>" +
        '<a class="link" href="contact.html#join">' + u("加入方式", "How to join") + "</a></div>";

    return pageHead("成員", "People") +
      '<section class="section"><div class="wrap">' +
      '<div class="pi">' +
      '<img class="pi-photo" src="' + esc(p.photo) + '" alt="' + u("葉樹開教授", "Prof. Shu-Kai Yeh") + '" width="240" height="300" fetchpriority="high">' +
      '<div class="pi-info"><span class="pi-role">' + u("實驗室主持人", "Principal investigator") + "</span>" +
      "<h2>" + T(p.name) + ' <span class="pi-title">' + T(p.title) + "</span></h2>" +
      '<p class="pi-exp">' + T(p.expertise) + "</p>" +
      '<dl class="facts">' +
      "<div><dt>Email</dt><dd><a href=\"mailto:" + esc(p.email) + '">' + esc(p.email) + "</a></dd></div>" +
      "<div><dt>" + u("電話", "Phone") + '</dt><dd><a href="tel:+886227376518">' + esc(p.phone) + "</a></dd></div>" +
      "<div><dt>" + u("辦公室", "Office") + "</dt><dd>" + T(L.contact.office) + "</dd></div>" +
      "<div><dt>" + u("實驗室", "Lab") + "</dt><dd>" + T(L.contact.lab) + "</dd></div>" +
      "</dl></div></div>" +
      '<div class="cv-grid">' +
      '<div><h3 class="h3">' + u("學歷", "Education") + "</h3>" + timeline(p.education) + "</div>" +
      '<div><h3 class="h3">' + u("經歷", "Experience") + "</h3>" + timeline(p.experience) + "</div>" +
      '<div><h3 class="h3">' + u("學術服務", "Service") + '</h3><ul class="plain">' +
      p.service.map(function (s) { return "<li>" + T(s) + "</li>"; }).join("") + "</ul></div>" +
      "</div></div></section>" +
      '<section class="section alt"><div class="wrap"><h2 class="h2">' + u("學生", "Students") + "</h2>" + students + "</div></section>";
  }

  function publications() {
    var pubs = L.publications.slice().sort(function (a, b) { return b.year - a.year; });
    var years = [];
    pubs.forEach(function (x) { if (years.indexOf(x.year) < 0) years.push(x.year); });
    return pageHead("論文", "Publications") +
      '<section class="section"><div class="wrap pubs-wrap">' +
      '<div class="pubs-note"><p>' + u("完整論文清單整理中，最新著作請見 Google Scholar。",
        "The full list is being compiled. See Google Scholar for recent work.") + '</p><a class="btn btn-line" href="' + esc(L.scholar) +
      '" rel="noopener" target="_blank">Google Scholar</a></div>' +
      years.map(function (y) {
        return '<div class="pub-year"><h2>' + esc(y) + '</h2><ol class="pubs">' + pubs.filter(function (x) { return x.year === y; }).map(function (x) {
          var title = x.link ? '<a href="' + esc(x.link) + '" rel="noopener">' + esc(x.title) + "</a>" : esc(x.title);
          return '<li><p class="pub-title" lang="en">' + title + '</p><p class="pub-meta">' + esc(x.authors) +
            (x.venue ? ". <em>" + esc(x.venue) + "</em>" : "") + "</p>" +
            (x.note ? '<span class="badge">' + T(x.note) + "</span>" : "") + "</li>";
        }).join("") + "</ol></div>";
      }).join("") + "</div></section>" +
      '<section class="section alt" id="honors"><div class="wrap"><h2 class="h2">' + u("榮譽與獎項", "Honors and awards") + "</h2>" +
      honorRows(L.honors) + "</div></section>";
  }

  function courses() {
    return pageHead("課程", "Teaching", { zh: "葉樹開教授於臺科大材料系開設的課程。", en: "Courses taught by Prof. Yeh in the Department of Materials Science and Engineering, NTUST." }) +
      '<section class="section"><div class="wrap"><ul class="courses">' + L.courses.map(function (c) {
        return "<li><h2>" + T(c.name) + "</h2>" + (lang === "zh" ? '<p class="course-en" lang="en">' + esc(c.name.en) + "</p>" : "") +
          "<p>" + T(c.desc) + "</p>" + (c.term ? '<p class="term">' + T(c.term) + "</p>" : "") + "</li>";
      }).join("") + "</ul></div></section>";
  }

  function contact() {
    var c = L.contact;
    function row(kz, ke, v) { return "<div><dt>" + u(kz, ke) + "</dt><dd>" + v + "</dd></div>"; }
    return pageHead("聯絡", "Contact") +
      '<section class="section"><div class="wrap contact-grid">' +
      '<dl class="facts contact-facts">' +
      row("實驗室", "Lab", T(c.lab)) +
      row("教授辦公室", "Professor's office", T(c.office)) +
      row("地址", "Address", T(c.address)) +
      row("電子郵件", "Email", '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + "</a>") +
      row("電話", "Phone", '<a href="tel:+886227376518">' + esc(c.phone) + "</a>") +
      row("材料系辦", "Department office", esc(c.deptPhone)) +
      "</dl>" +
      '<iframe class="map" src="' + esc(c.mapEmbed) + '" loading="lazy" title="' + u("臺科大工程一館位置地圖", "Map of NTUST Engineering Building 1") +
      '" referrerpolicy="no-referrer-when-downgrade"></iframe>' +
      "</div></section>" + joinBand();
  }

  var PAGES = { home: home, research: research, members: members, publications: publications, courses: courses, contact: contact };

  // ---------- 渲染 ----------
  function render() {
    document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
    var n = NAV.filter(function (x) { return x[0] === page; })[0] || NAV[0];
    document.title = (page === "home" ? "" : u(n[1], n[2]) + "｜") + t(L.name);
    var skip = document.querySelector(".skip-link");
    if (skip) skip.textContent = lang === "zh" ? "跳至主要內容" : "Skip to content";
    document.getElementById("site-header").innerHTML = header();
    document.getElementById("main").innerHTML = (PAGES[page] || home)();
    document.getElementById("site-footer").innerHTML = footer();
  }

  function setNav(open) {
    var nav = document.getElementById("site-nav"), tg = document.querySelector(".nav-toggle");
    if (!nav || !tg) return;
    nav.classList.toggle("open", open);
    tg.setAttribute("aria-expanded", open ? "true" : "false");
  }

  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target.closest("button") : null;
    var nav = document.getElementById("site-nav");
    if (el && el.classList.contains("lang-btn")) {
      lang = el.getAttribute("data-lang");
      try { localStorage.setItem("lab-lang", lang); } catch (err) {}
      render();
      var b = document.querySelector(".lang-btn");
      if (b) b.focus();
      return;
    }
    if (el && el.classList.contains("nav-toggle")) { setNav(!nav.classList.contains("open")); return; }
    if (el && el.classList.contains("refoam")) {
      var box = document.getElementById("micro");
      var old = box.querySelector("svg.foam");
      var tmp = document.createElement("div");
      tmp.innerHTML = foamSVG({ w: 720, h: 560, count: 150, rMin: 7, rMax: 70, wall: 3.2, seed: (Math.random() * 1e9) | 0, animate: true });
      box.replaceChild(tmp.firstChild, old);
      return;
    }
    if (nav && nav.classList.contains("open") && !nav.contains(e.target)) setNav(false);
  });
  document.addEventListener("keydown", function (e) {
    var nav = document.getElementById("site-nav");
    if (e.key === "Escape" && nav && nav.classList.contains("open")) {
      setNav(false);
      document.querySelector(".nav-toggle").focus();
    }
  });

  render();
  // 內容由 JS 產生，載入後補做錨點捲動
  if (location.hash) {
    var target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
  }
})();
