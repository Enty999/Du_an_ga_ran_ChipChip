/**
 * Router SSR Quản lý Mã Khuyến mãi / Voucher (`/admin/khuyen-mai`)
 * Hỗ trợ cả Form SSR truyền thống (GET/POST) và các phương thức RESTful (PUT/PATCH/DELETE).
 */
const express = require("express");
const router = express.Router();
const khuyenMaiController = require("../../controllers/admin/khuyen-mai.controller");
const khuyenMaiValidate = require("../../validations/khuyen-mai.validate");

// [GET] /admin/khuyen-mai - Hiển thị danh sách voucher
router.get("/", khuyenMaiController.index);

// [GET] /admin/khuyen-mai/them-moi - Giao diện tạo mã giảm giá mới
router.get("/them-moi", khuyenMaiController.renderThemMoi);

// [POST] /admin/khuyen-mai/them-moi - Lưu mã khuyến mãi mới
router.post("/them-moi", khuyenMaiValidate.taoMoi, khuyenMaiController.xuLiThemMoi);
router.post("/", khuyenMaiValidate.taoMoi, khuyenMaiController.xuLiThemMoi);

// [GET] /admin/khuyen-mai/chinh-sua/:id - Giao diện chỉnh sửa voucher
router.get("/chinh-sua/:id", khuyenMaiValidate.idHopLe, khuyenMaiController.renderChinhSua);

// [POST | PUT] /admin/khuyen-mai/chinh-sua/:id - Lưu cập nhật voucher
router.post("/chinh-sua/:id", khuyenMaiValidate.capNhat, khuyenMaiController.xuLiChinhSua);
router.put("/:id", khuyenMaiValidate.capNhat, khuyenMaiController.xuLiChinhSua);

// [POST | DELETE] /admin/khuyen-mai/xoa/:id - Xóa mã khuyến mãi (chặn nếu đã có lượt dùng)
router.post("/xoa/:id", khuyenMaiValidate.idHopLe, khuyenMaiController.xuLiXoa);
router.delete("/:id", khuyenMaiValidate.idHopLe, khuyenMaiController.xuLiXoa);

// [POST | PATCH] /admin/khuyen-mai/doi-trang-thai/:id - Bật/Tạm dừng nhanh voucher
router.post("/doi-trang-thai/:id", khuyenMaiValidate.doiTrangThai, khuyenMaiController.xuLiDoiTrangThai);
router.patch("/:id/trang-thai", khuyenMaiValidate.doiTrangThai, khuyenMaiController.xuLiDoiTrangThai);

module.exports = router;
