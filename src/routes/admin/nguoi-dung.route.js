/**
 * Router SSR Quản lý Người dùng & Phân quyền (`/admin/nguoi-dung`)
 * Cho phép tạo mới, phân quyền (khach-hang / nhan-vien / admin), khóa/mở và xóa tài khoản.
 */
const express = require("express");
const router = express.Router();
const nguoiDungController = require("../../controllers/admin/nguoi-dung.controller");
const nguoiDungValidate = require("../../validations/nguoi-dung.validate");
const { chiAdmin } = require("../../middlewares/kiem-tra-admin.middleware");

// Bảo vệ toàn bộ phân hệ Quản lý Người dùng & Phân quyền: chỉ Quản trị viên cấp cao (Admin) được truy cập
router.use(chiAdmin);

// [GET] /admin/nguoi-dung - Danh sách tài khoản người dùng
router.get("/", nguoiDungController.index);
router.get("/them-moi", (req, res) => res.redirect("/admin/nguoi-dung?openModal=them"));

// [POST] /admin/nguoi-dung/them-moi - Tạo tài khoản người dùng mới
router.post("/them-moi", nguoiDungValidate.taoMoi, nguoiDungController.xuLiThemMoi);
router.post("/", nguoiDungValidate.taoMoi, nguoiDungController.xuLiThemMoi);

// [GET] /admin/nguoi-dung/chinh-sua/:id - Giao diện chỉnh sửa người dùng
router.get("/chinh-sua/:id", nguoiDungValidate.idHopLe, nguoiDungController.renderChinhSua);

// [POST | PUT] /admin/nguoi-dung/chinh-sua/:id - Lưu cập nhật thông tin & quyền
router.post("/chinh-sua/:id", nguoiDungValidate.capNhat, nguoiDungController.xuLiChinhSua);
router.put("/:id", nguoiDungValidate.capNhat, nguoiDungController.xuLiChinhSua);

// [POST | DELETE] /admin/nguoi-dung/xoa/:id - Xóa tài khoản (chặn xóa Admin & chính mình)
router.post("/xoa/:id", nguoiDungValidate.idHopLe, nguoiDungController.xuLiXoa);
router.delete("/:id", nguoiDungValidate.idHopLe, nguoiDungController.xuLiXoa);

// [POST | PATCH] /admin/nguoi-dung/doi-trang-thai/:id - Khóa / Mở khóa tài khoản nhanh
router.post("/doi-trang-thai/:id", nguoiDungValidate.doiTrangThai, nguoiDungController.xuLiDoiTrangThai);
router.patch("/:id/trang-thai", nguoiDungValidate.doiTrangThai, nguoiDungController.xuLiDoiTrangThai);

module.exports = router;
