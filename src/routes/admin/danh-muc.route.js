/**
 * Router SSR Quản lý Danh mục món ăn (`/admin/danh-muc`)
 * Hỗ trợ cả Form SSR truyền thống (GET/POST) và các phương thức RESTful (PUT/PATCH/DELETE).
 */
const express = require("express");
const router = express.Router();
const danhMucController = require("../../controllers/admin/danh-muc.controller");
const danhMucValidate = require("../../validations/danh-muc.validate");

// [GET] /admin/danh-muc - Hiển thị danh sách danh mục món ăn
router.get("/", danhMucController.index);

// [GET] /admin/danh-muc/them-moi - Giao diện thêm danh mục mới
router.get("/them-moi", danhMucController.renderThemMoi);

// [POST] /admin/danh-muc/them-moi - Lưu danh mục mới vào DB
router.post("/them-moi", danhMucValidate.taoMoi, danhMucController.xuLiThemMoi);
router.post("/", danhMucValidate.taoMoi, danhMucController.xuLiThemMoi);

// [GET] /admin/danh-muc/chinh-sua/:id - Giao diện chỉnh sửa danh mục
router.get("/chinh-sua/:id", danhMucValidate.idHopLe, danhMucController.renderChinhSua);

// [POST | PUT] /admin/danh-muc/chinh-sua/:id - Lưu cập nhật danh mục
router.post("/chinh-sua/:id", danhMucValidate.capNhat, danhMucController.xuLiChinhSua);
router.put("/:id", danhMucValidate.capNhat, danhMucController.xuLiChinhSua);

// [POST | DELETE] /admin/danh-muc/xoa/:id - Xóa danh mục (tự chặn nếu đang còn món)
router.post("/xoa/:id", danhMucValidate.idHopLe, danhMucController.xuLiXoa);
router.delete("/:id", danhMucValidate.idHopLe, danhMucController.xuLiXoa);

// [POST | PATCH] /admin/danh-muc/doi-trang-thai/:id - Bật/Ẩn hiển thị nhanh
router.post("/doi-trang-thai/:id", danhMucValidate.doiTrangThai, danhMucController.xuLiDoiTrangThai);
router.patch("/:id/trang-thai", danhMucValidate.doiTrangThai, danhMucController.xuLiDoiTrangThai);

module.exports = router;
