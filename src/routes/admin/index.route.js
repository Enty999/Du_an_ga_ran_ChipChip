/**
 * ============================================================================
 * ROUTER TỔNG HỢP PHÂN HỆ QUẢN TRỊ (ADMIN) - CHIPCHIP
 * ============================================================================
 * Luồng xử lý chuẩn 6 tầng:
 *   Request -> yeuCauAdmin (kiểm tra quyền) -> Route con -> Validation -> Controller -> Service -> Model
 *
 * File này gom tất cả đường dẫn bắt đầu bằng `/admin/...`:
 *   - `/admin/api/...`       : Nhóm API RESTful trả JSON (dùng cho AJAX, Modal, Swagger)
 *   - `/admin`               : Trang Tổng quan & Biểu đồ thống kê
 *   - `/admin/san-pham`      : Quản lý Món ăn / Gà rán
 *   - `/admin/danh-muc`      : Quản lý Danh mục món ăn
 *   - `/admin/don-hang`      : Quản lý & xử lý Đơn hàng
 *   - `/admin/khuyen-mai`    : Quản lý Mã giảm giá / Voucher
 *   - `/admin/nguoi-dung`    : Quản lý Tài khoản & Phân quyền
 *   - `/admin/cau-hinh-ai`   : Trung tâm Cấu hình & Kiểm tra Model AI
 */
const express = require("express");
const router = express.Router();

// Middleware kiểm tra đăng nhập và quyền Quản trị viên / Nhân viên
const { yeuCauAdmin, chiAdmin } = require("../../middlewares/kiem-tra-admin.middleware");

// Import các router con của từng phân hệ Admin
const tongQuanRoute = require("./tong-quan.route");
const sanPhamRoute = require("./san-pham.route");
const danhMucRoute = require("./danh-muc.route");
const donHangRoute = require("./don-hang.route");
const nguoiDungRoute = require("./nguoi-dung.route");
const khuyenMaiRoute = require("./khuyen-mai.route");
const cauHinhAiController = require("../../controllers/admin/cau-hinh-ai.controller");
const apiRoute = require("./api.route");

// Bắt buộc đi qua lớp bảo vệ yeuCauAdmin trước khi vào bất kỳ trang/API Admin nào
router.use(yeuCauAdmin);

// 1. Nhóm RESTful API nội bộ cho giao diện Admin (/admin/api/...)
router.use("/api", apiRoute);

// 2. Các trang giao diện quản trị SSR (Render từ template Pug)
router.use("/", tongQuanRoute);
router.use("/san-pham", sanPhamRoute);
router.use("/danh-muc", danhMucRoute);
router.use("/don-hang", donHangRoute);
router.use("/nguoi-dung", nguoiDungRoute);
router.use("/khuyen-mai", khuyenMaiRoute);
router.get("/cau-hinh-ai", chiAdmin, cauHinhAiController.index);

module.exports = router;
