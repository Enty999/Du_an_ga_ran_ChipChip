/**
 * Router SSR Quản lý Đơn hàng (`/admin/don-hang`)
 * Đơn hàng được tạo từ phía khách mua, Admin theo dõi, cập nhật tiến trình và xóa đơn đã hủy.
 */
const express = require("express");
const router = express.Router();
const donHangController = require("../../controllers/admin/don-hang.controller");
const donHangValidate = require("../../validations/don-hang.validate");

// [GET] /admin/don-hang - Hiển thị danh sách toàn bộ đơn hàng
router.get("/", donHangController.index);

// [GET] /admin/don-hang/chi-tiet/:id - Xem chi tiết hóa đơn & in đơn
router.get("/chi-tiet/:id", donHangValidate.idHopLe, donHangController.chiTiet);

// [POST | PATCH] /admin/don-hang/cap-nhat-trang-thai/:id - Chuyển trạng thái đơn & thanh toán
router.post("/cap-nhat-trang-thai/:id", donHangValidate.capNhatTrangThai, donHangController.xuLiCapNhatTrangThai);
router.patch("/:id/trang-thai", donHangValidate.capNhatTrangThai, donHangController.xuLiCapNhatTrangThai);

// [POST | DELETE] /admin/don-hang/xoa/:id - Xóa đơn hàng (chặn đơn Đã giao thành công)
router.post("/xoa/:id", donHangValidate.idHopLe, donHangController.xuLiXoa);
router.delete("/:id", donHangValidate.idHopLe, donHangController.xuLiXoa);

module.exports = router;
