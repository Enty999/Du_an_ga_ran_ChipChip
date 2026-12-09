// Router Tài liệu Swagger OpenAPI 3.0.3 (/api-docs) & API Xác thực JWT (/api/v1/auth)
const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const NguoiDung = require("../models/nguoi-dung.model");
const swaggerSpec = require("../config/swagger.config");

/**
 * [GET] /api-docs/openapi.json - Xuất đặc tả OpenAPI 3.0.3 chuẩn JSON
 */
router.get("/openapi.json", (req, res) => {
  const host = req.get("host");
  const protocol = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const specDynamic = {
    ...swaggerSpec,
    servers: [
      { url: `${protocol}://${host}`, description: "Máy chủ hiện tại (Active Server)" },
      ...swaggerSpec.servers.filter((s) => s.url !== `${protocol}://${host}`),
    ],
  };
  return res.status(200).json(specDynamic);
});

/**
 * [GET] /api-docs - Giao diện Swagger UI 5 chuẩn đẹp đồng bộ phong cách BATHBOOM ChipChip
 */
router.get("/", (req, res) => {
  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Tài liệu API Swagger — Gà Rán ChipChip</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=Playfair+Display:wght@700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui.css" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #F8F6F2;
      font-family: 'Be Vietnam Pro', sans-serif;
      color: #4A3E3D;
    }
    .cc-swagger-topbar {
      background: linear-gradient(135deg, #433635 0%, #5B4947 55%, #7D5E5F 100%);
      color: #FFFDFB;
      padding: 14px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 3px solid #C98F91;
      box-shadow: 0 4px 18px rgba(67, 54, 53, 0.18);
      position: sticky;
      top: 0;
      z-index: 1000;
      flex-wrap: wrap;
      gap: 12px;
    }
    .cc-swagger-brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .cc-swagger-logo {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      background: linear-gradient(135deg, #F3D5B5, #C98F91);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
    }
    .cc-swagger-title {
      font-family: 'Playfair Display', serif;
      font-size: 19px;
      font-weight: 700;
      margin: 0;
      color: #FFFDFB;
    }
    .cc-swagger-sub {
      font-size: 11.5px;
      color: #EAD8C8;
      margin: 2px 0 0;
    }
    .cc-swagger-links {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .cc-swagger-btn {
      text-decoration: none;
      padding: 7px 14px;
      border-radius: 10px;
      font-size: 12.5px;
      font-weight: 700;
      transition: all 0.2s ease;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .cc-swagger-btn--json {
      background: rgba(255, 255, 255, 0.12);
      color: #FFF8F0;
      border: 1px solid rgba(255, 248, 240, 0.28);
    }
    .cc-swagger-btn--json:hover {
      background: rgba(229, 193, 133, 0.28);
      border-color: #E5C185;
    }
    .cc-swagger-btn--admin {
      background: linear-gradient(135deg, #C98F91, #B57678);
      color: #FFFFFF;
      border: 1px solid #E5C185;
    }
    .cc-swagger-btn--admin:hover {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(201, 143, 145, 0.45);
    }
    /* Custom Swagger UI Theme đồng bộ tông BATHBOOM */
    .swagger-ui .topbar { display: none !important; }
    .swagger-ui .wrapper { max-width: 1240px; padding: 18px 24px 60px; }
    .swagger-ui .info .title {
      font-family: 'Playfair Display', serif;
      color: #3D312E;
      font-size: 28px;
    }
    .swagger-ui .scheme-container {
      background: #FFFFFF;
      border: 1.5px solid #DFD3C7;
      border-radius: 14px;
      box-shadow: 0 4px 14px rgba(74, 62, 61, 0.06);
      padding: 16px 20px;
    }
    .swagger-ui .opblock-tag {
      font-family: 'Be Vietnam Pro', sans-serif;
      font-weight: 800;
      font-size: 16px;
      color: #4A3E3D;
      border-bottom: 2px solid #E6DCD2;
      padding: 12px 10px;
      background: #FFFDFB;
      border-radius: 10px;
      margin-bottom: 8px;
    }
    .swagger-ui .opblock {
      border-radius: 12px;
      box-shadow: 0 2px 8px rgba(74, 62, 61, 0.05);
      border-width: 1.5px;
    }
    .swagger-ui .btn.authorize {
      background: #8E9F8E;
      color: #FFFFFF;
      border-color: #6E806E;
      border-radius: 10px;
    }
    .swagger-ui .btn.authorize svg { fill: #FFFFFF; }
  </style>
</head>
<body>
  <div class="cc-swagger-topbar">
    <div class="cc-swagger-brand">
      <div class="cc-swagger-logo">🍗</div>
      <div>
        <h1 class="cc-swagger-title">ChipChip OpenAPI 3.0.3 — Swagger Documentation</h1>
        <p class="cc-swagger-sub">Hệ thống RESTful API Quản trị Cửa hàng Gà Rán ChipChip (Admin, Cloudinary &amp; AI Studio)</p>
      </div>
    </div>
    <div class="cc-swagger-links">
      <a class="cc-swagger-btn cc-swagger-btn--json" href="/api-docs/openapi.json" target="_blank">📄 OpenAPI JSON</a>
      <a class="cc-swagger-btn cc-swagger-btn--admin" href="/admin">⬅ Quay lại Trang Admin</a>
    </div>
  </div>

  <div id="swagger-ui"></div>

  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: "/api-docs/openapi.json",
        dom_id: "#swagger-ui",
        deepLinking: true,
        persistAuthorization: true,
        displayRequestDuration: true,
        filter: true,
        docExpansion: "list",
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset,
        ],
        layout: "BaseLayout",
      });
    };
  </script>
</body>
</html>`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200).send(html);
});

/**
 * Router Xác thực RESTful API JSON (/api/v1/auth) phục vụ Swagger / Postman / FE tách riêng
 */
const authApiRouter = express.Router();

// [POST] /api/v1/auth/dang-nhap
authApiRouter.post("/dang-nhap", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng cung cấp đầy đủ email và mật khẩu!",
      });
    }

    const nguoiDung = await NguoiDung.findOne({ email: String(email).toLowerCase().trim() });
    if (!nguoiDung) {
      return res.status(401).json({
        success: false,
        message: "Email hoặc mật khẩu không chính xác!",
      });
    }

    const khopMatKhau = await nguoiDung.kiemTraMatKhau(String(password));
    if (!khopMatKhau) {
      return res.status(401).json({
        success: false,
        message: "Email hoặc mật khẩu không chính xác!",
      });
    }

    if (nguoiDung.trangThai === "khoa") {
      return res.status(403).json({
        success: false,
        message: "Tài khoản này đang bị khóa bởi quản trị viên!",
      });
    }

    const token = jwt.sign(
      { id: nguoiDung._id, email: nguoiDung.email, vaiTro: nguoiDung.vaiTro },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.cookie("maXacThuc", token, {
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      success: true,
      message: "Đăng nhập API thành công!",
      token,
      nguoiDung: {
        _id: nguoiDung._id,
        hoTen: nguoiDung.hoTen,
        email: nguoiDung.email,
        vaiTro: nguoiDung.vaiTro,
        trangThai: nguoiDung.trangThai,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Lỗi máy chủ khi đăng nhập API",
      error: error.message,
    });
  }
});

// [GET] /api/v1/auth/toi
authApiRouter.get("/toi", (req, res) => {
  if (!res.locals.nguoiDung) {
    return res.status(401).json({
      success: false,
      message: "Bạn chưa đăng nhập hoặc token đã hết hạn!",
    });
  }
  return res.status(200).json({
    success: true,
    message: "Lấy thông tin tài khoản hiện tại thành công!",
    data: res.locals.nguoiDung,
  });
});

// [POST] /api/v1/auth/dang-xuat
authApiRouter.post("/dang-xuat", (req, res) => {
  res.clearCookie("maXacThuc");
  return res.status(200).json({
    success: true,
    message: "Đã đăng xuất thành công!",
  });
});

module.exports = {
  swaggerRouter: router,
  authApiRouter,
};
