/**
 * Router SSR Quản lý Sản phẩm / Món ăn (`/admin/san-pham`)
 * Hỗ trợ cả Form SSR truyền thống (GET/POST) và các phương thức RESTful (PUT/PATCH/DELETE).
 */
const express = require("express");
const router = express.Router();
const sanPhamController = require("../../controllers/admin/san-pham.controller");
const sanPhamValidate = require("../../validations/san-pham.validate");

// [GET] /admin/san-pham - Hiển thị danh sách món ăn & bộ lọc
router.get("/", sanPhamController.index);

// [GET] /admin/san-pham/them-moi - Hiển thị trang thêm món mới
router.get("/them-moi", sanPhamController.renderThemMoi);

// [POST] /admin/san-pham/them-moi - Lưu món ăn mới vào DB
router.post("/them-moi", sanPhamValidate.taoMoi, sanPhamController.xuLiThemMoi);
router.post("/", sanPhamValidate.taoMoi, sanPhamController.xuLiThemMoi);

// [GET] /admin/san-pham/chinh-sua/:id - Hiển thị trang chỉnh sửa 1 món
router.get("/chinh-sua/:id", sanPhamValidate.idHopLe, sanPhamController.renderChinhSua);

// [POST | PUT] /admin/san-pham/chinh-sua/:id - Lưu thông tin cập nhật món
router.post("/chinh-sua/:id", sanPhamValidate.capNhat, sanPhamController.xuLiChinhSua);
router.put("/:id", sanPhamValidate.capNhat, sanPhamController.xuLiChinhSua);

// [POST | DELETE] /admin/san-pham/xoa/:id - Xóa món ăn khỏi thực đơn
router.post("/xoa/:id", sanPhamValidate.idHopLe, sanPhamController.xuLiXoa);
router.delete("/:id", sanPhamValidate.idHopLe, sanPhamController.xuLiXoa);

// [POST | PATCH] /admin/san-pham/doi-trang-thai/:id - Bật/Tắt nhanh trạng thái bán
router.post("/doi-trang-thai/:id", sanPhamValidate.doiTrangThai, sanPhamController.xuLiDoiTrangThai);
router.patch("/:id/trang-thai", sanPhamValidate.doiTrangThai, sanPhamController.xuLiDoiTrangThai);

module.exports = router;
