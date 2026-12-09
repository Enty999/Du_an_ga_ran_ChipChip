// Router RESTful API Chuẩn Phân hệ Admin ChipChip
const express = require("express");
const router = express.Router();

const {
  sanPhamApi,
  danhMucApi,
  khuyenMaiApi,
  nguoiDungApi,
  donHangApi,
  tongQuanApi,
  uploadApi,
  troLyAiApi,
} = require("../../controllers/admin/api.controller");

// Import Middleware Validation
const sanPhamValidate = require("../../validations/san-pham.validate");
const danhMucValidate = require("../../validations/danh-muc.validate");
const khuyenMaiValidate = require("../../validations/khuyen-mai.validate");
const nguoiDungValidate = require("../../validations/nguoi-dung.validate");
const donHangValidate = require("../../validations/don-hang.validate");

// ==========================================
// 0. UPLOAD HÌNH ẢNH & KHO ẢNH (LOCAL + CLOUDINARY)
// ==========================================
router.post("/upload-anh", uploadApi.taiAnhLen);
router.get("/kho-anh-mau", uploadApi.layKhoAnhMau);

// ==========================================
// 1. SẢN PHẨM / MÓN ĂN RESTFUL API
// ==========================================
router.get("/san-pham", sanPhamApi.layDanhSach);
router.get("/san-pham/:id", sanPhamValidate.idHopLe, sanPhamApi.layChiTiet);
router.post("/san-pham", sanPhamValidate.taoMoi, sanPhamApi.taoMoi);
router.put("/san-pham/:id", sanPhamValidate.capNhat, sanPhamApi.capNhat);
router.patch("/san-pham/:id/trang-thai", sanPhamValidate.doiTrangThai, sanPhamApi.doiTrangThai);
router.delete("/san-pham/:id", sanPhamValidate.idHopLe, sanPhamApi.xoa);

// ==========================================
// 2. DANH MỤC RESTFUL API
// ==========================================
router.get("/danh-muc", danhMucApi.layDanhSach);
router.get("/danh-muc/:id", danhMucValidate.idHopLe, danhMucApi.layChiTiet);
router.post("/danh-muc", danhMucValidate.taoMoi, danhMucApi.taoMoi);
router.put("/danh-muc/:id", danhMucValidate.capNhat, danhMucApi.capNhat);
router.patch("/danh-muc/:id/trang-thai", danhMucValidate.doiTrangThai, danhMucApi.doiTrangThai);
router.delete("/danh-muc/:id", danhMucValidate.idHopLe, danhMucApi.xoa);

// ==========================================
// 3. KHUYẾN MÃI / VOUCHER RESTFUL API
// ==========================================
router.get("/khuyen-mai", khuyenMaiApi.layDanhSach);
router.get("/khuyen-mai/:id", khuyenMaiValidate.idHopLe, khuyenMaiApi.layChiTiet);
router.post("/khuyen-mai", khuyenMaiValidate.taoMoi, khuyenMaiApi.taoMoi);
router.put("/khuyen-mai/:id", khuyenMaiValidate.capNhat, khuyenMaiApi.capNhat);
router.patch("/khuyen-mai/:id/trang-thai", khuyenMaiValidate.doiTrangThai, khuyenMaiApi.doiTrangThai);
router.delete("/khuyen-mai/:id", khuyenMaiValidate.idHopLe, khuyenMaiApi.xoa);

// ==========================================
// 4. NGƯỜI DÙNG RESTFUL API
// ==========================================
router.get("/nguoi-dung", nguoiDungApi.layDanhSach);
router.get("/nguoi-dung/:id", nguoiDungValidate.idHopLe, nguoiDungApi.layChiTiet);
router.post("/nguoi-dung", nguoiDungValidate.taoMoi, nguoiDungApi.taoMoi);
router.put("/nguoi-dung/:id", nguoiDungValidate.capNhat, nguoiDungApi.capNhat);
router.patch("/nguoi-dung/:id/trang-thai", nguoiDungValidate.doiTrangThai, nguoiDungApi.doiTrangThai);
router.delete("/nguoi-dung/:id", nguoiDungValidate.idHopLe, nguoiDungApi.xoa);

// ==========================================
// 5. ĐƠN HÀNG RESTFUL API
// ==========================================
router.get("/don-hang", donHangApi.layDanhSach);
router.get("/don-hang/:id", donHangValidate.idHopLe, donHangApi.layChiTiet);
router.patch("/don-hang/:id/trang-thai", donHangValidate.capNhatTrangThai, donHangApi.capNhatTrangThai);
router.delete("/don-hang/:id", donHangValidate.idHopLe, donHangApi.xoa);

// ==========================================
// 6. TỔNG QUAN & BÁO CÁO THỐNG KÊ RESTFUL API
// ==========================================
router.get("/tong-quan", tongQuanApi.layThongKe);
router.get("/thong-bao", tongQuanApi.layThongBao);

// ==========================================
// 7. TRỢ LÝ AI QUẢN TRỊ & AI RENDER ẢNH / MÔ TẢ / VOUCHER
// ==========================================
router.post("/ai/chat", troLyAiApi.chatAgent);
router.post("/ai/xac-nhan-action", troLyAiApi.xacNhanAction);
router.post("/ai/huy-action", troLyAiApi.huyAction);
router.post("/ai/xoa-chat", troLyAiApi.xoaChat);
router.post("/ai/mo-ta", troLyAiApi.taoMoTaSanPham);
router.post("/ai/render-anh", troLyAiApi.renderAnhSanPham);
router.post("/ai/goi-y-voucher", troLyAiApi.goiYVoucher);
router.get("/ai/so-lieu", troLyAiApi.laySoLieuThoiGianThuc);
router.get("/ai/cau-hinh", troLyAiApi.layCauHinh);
router.put("/ai/cau-hinh", troLyAiApi.capNhatCauHinh);
router.get("/ai/models", troLyAiApi.layDanhSachModels);
router.post("/ai/kiem-tra-model", troLyAiApi.kiemTraModel);

module.exports = router;
