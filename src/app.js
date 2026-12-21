const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");

const { THONG_TIN_CUA_HANG } = require("./config/constants");
const { ganThongTinNguoiDung } = require("./middlewares/kiem-tra-dang-nhap.middleware");
const { yeuCauAdmin } = require("./middlewares/kiem-tra-admin.middleware");
const khongTimThay = require("./middlewares/khong-tim-thay.middleware");
const xuLiLoi = require("./middlewares/xu-li-loi.middleware");

const trangChuController = require("./controllers/trang-chu.controller");
const xacThucRoute = require("./routes/xac-thuc.route");
const taiKhoanRoute = require("./routes/tai-khoan.route");
const sanPhamRoute = require("./routes/san-pham.route");
const khuyenMaiRoute = require("./routes/khuyen-mai.route");
const thanhToanRoute = require("./routes/thanh-toan.route");
const adminRoute = require("./routes/admin/index.route");
const adminApiRoute = require("./routes/admin/api.route");
const { swaggerRouter, authApiRouter } = require("./routes/swagger.route");

const app = express();

// Tin tưởng reverse proxy (Render, Railway, Nginx) để req.protocol trả về đúng https cho Google OAuth & cookie
app.set("trust proxy", 1);

app.set("view engine", "pug");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public"), { maxAge: "7d" }));
app.use(cookieParser());
app.use(ganThongTinNguoiDung);
app.use((req, res, next) => {
  res.locals.cuaHang = THONG_TIN_CUA_HANG;
  next();
});

// Routes phía Khách hàng (SSR)
app.get("/", trangChuController.renderTrangChu);
app.get("/gioi-thieu", trangChuController.renderGioiThieu);
app.use("/thuc-don", sanPhamRoute);
app.use("/san-pham", sanPhamRoute);
app.use("/auth", xacThucRoute);
app.use("/tai-khoan", taiKhoanRoute);
app.use("/khuyen-mai", khuyenMaiRoute);
app.use("/thanh-toan", thanhToanRoute);

// Phân hệ Quản trị Admin (SSR + /admin/api)
app.use("/admin", adminRoute);

// Tài liệu Swagger OpenAPI 3.0.3 & RESTful API chuẩn quốc tế
app.use("/api-docs", swaggerRouter);
app.use("/api/v1/auth", authApiRouter);
app.use("/api/v1/admin", yeuCauAdmin, adminApiRoute);
app.use("/api/admin", yeuCauAdmin, adminApiRoute);

// Xử lý 404 & Global Error Handler
app.use(khongTimThay);
app.use(xuLiLoi);

module.exports = app;
