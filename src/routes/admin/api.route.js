/**
 * ============================================================================
 * ROUTER RESTFUL API CHUẨN QUỐC TẾ - PHÂN HỆ ADMIN CHIPCHIP
 * ============================================================================
 * Router này được gắn tại 3 tiền tố đường dẫn (đều qua bảo vệ `yeuCauAdmin`):
 *   - `/admin/api/...`     (dùng trực tiếp trên giao diện Admin)
 *   - `/api/v1/admin/...`  (chuẩn RESTful v1 cho Swagger / Postman / App ngoài)
 *   - `/api/admin/...`     (alias tương thích)
 *
 * Quy ước HTTP Method chuẩn RESTful:
 *   - GET    : Lấy danh sách hoặc xem chi tiết 1 bản ghi
 *   - POST   : Tạo mới bản ghi hoặc thực thi hành động AI / Upload
 *   - PUT    : Cập nhật toàn bộ thông tin bản ghi
 *   - PATCH  : Cập nhật 1 phần (đổi trạng thái bật/tắt, chuyển tiến trình đơn)
 *   - DELETE : Xóa bản ghi (có middleware kiểm tra ID + service kiểm tra ràng buộc)
 */
const express = require("express");
const router = express.Router();

// Controller tập trung xử lý JSON cho toàn bộ API Admin
const {
  sanPhamApi,
  danhMucApi,
  khuyenMaiApi,
  nguoiDungApi,
  donHangApi,
  tongQuanApi,
  uploadApi,
  troLyAiApi,
  telegramApi,
} = require("../../controllers/admin/api.controller");

// Middleware kiểm tra dữ liệu đầu vào (Validation) & phân quyền cấp cao trước khi vào Controller
const { chiAdmin } = require("../../middlewares/kiem-tra-admin.middleware");
const sanPhamValidate = require("../../validations/san-pham.validate");
const danhMucValidate = require("../../validations/danh-muc.validate");
const khuyenMaiValidate = require("../../validations/khuyen-mai.validate");
const nguoiDungValidate = require("../../validations/nguoi-dung.validate");
const donHangValidate = require("../../validations/don-hang.validate");

// ==========================================
// 0. UPLOAD HÌNH ẢNH & KHO ẢNH (LOCAL + CLOUDINARY)
// ==========================================
router.post("/upload-anh", uploadApi.taiAnhLen);         // Tải ảnh Base64 lên Cloudinary/Local
router.get("/kho-anh-mau", uploadApi.layKhoAnhMau);     // Lấy danh sách ảnh mẫu có sẵn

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
// 2. DANH MỤC MÓN ĂN RESTFUL API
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
// 4. NGƯỜI DÙNG / PHÂN QUYỀN RESTFUL API (CHỈ ADMIN CẤP CAO)
// ==========================================
router.get("/nguoi-dung", chiAdmin, nguoiDungApi.layDanhSach);
router.get("/nguoi-dung/:id", chiAdmin, nguoiDungValidate.idHopLe, nguoiDungApi.layChiTiet);
router.post("/nguoi-dung", chiAdmin, nguoiDungValidate.taoMoi, nguoiDungApi.taoMoi);
router.put("/nguoi-dung/:id", chiAdmin, nguoiDungValidate.capNhat, nguoiDungApi.capNhat);
router.patch("/nguoi-dung/:id/trang-thai", chiAdmin, nguoiDungValidate.doiTrangThai, nguoiDungApi.doiTrangThai);
router.delete("/nguoi-dung/:id", chiAdmin, nguoiDungValidate.idHopLe, nguoiDungApi.xoa);

// ==========================================
// 5. ĐƠN HÀNG RESTFUL API
// ==========================================
router.get("/don-hang", donHangApi.layDanhSach);
router.get("/don-hang/:id", donHangValidate.idHopLe, donHangApi.layChiTiet);
router.patch("/don-hang/:id/trang-thai", donHangValidate.capNhatTrangThai, donHangApi.capNhatTrangThai);
router.delete("/don-hang/:id", donHangValidate.idHopLe, donHangApi.xoa);

// ==========================================
// 6. TỔNG QUAN, THỐNG KÊ & THÔNG BÁO REALTIME
// ==========================================
router.get("/tong-quan", tongQuanApi.layThongKe);
router.get("/thong-bao", tongQuanApi.layThongBao);

// ==========================================
// 7. TRỢ LÝ AI QUẢN TRỊ & CẤU HÌNH MODEL AI
// ==========================================
router.post("/ai/chat", troLyAiApi.chatAgent);                  // Chat hỏi đáp & đề xuất thao tác
router.post("/ai/xac-nhan-action", troLyAiApi.xacNhanAction);   // Xác nhận thực thi thao tác AI gợi ý
router.post("/ai/huy-action", troLyAiApi.huyAction);            // Hủy thao tác AI đang chờ duyệt
router.post("/ai/xoa-chat", troLyAiApi.xoaChat);                // Làm mới lịch sử trò chuyện AI
router.post("/ai/mo-ta", troLyAiApi.taoMoTaSanPham);            // AI viết mô tả món ăn / danh mục
router.post("/ai/render-anh", troLyAiApi.renderAnhSanPham);     // AI vẽ ảnh món ăn 1:1 lên Cloudinary
router.post("/ai/goi-y-voucher", troLyAiApi.goiYVoucher);       // AI đề xuất chiến dịch mã giảm giá
router.get("/ai/so-lieu", troLyAiApi.laySoLieuThoiGianThuc);    // Lấy số liệu nhanh cho ngữ cảnh AI
router.get("/ai/cau-hinh", chiAdmin, troLyAiApi.layCauHinh);              // Xem cấu hình Model AI đang chạy
router.put("/ai/cau-hinh", chiAdmin, troLyAiApi.capNhatCauHinh);          // Lưu & áp dụng nóng Model AI mới
router.get("/ai/models", chiAdmin, troLyAiApi.layDanhSachModels);         // Lấy danh sách Model từ server AI
router.post("/ai/kiem-tra-model", chiAdmin, troLyAiApi.kiemTraModel);     // Test tốc độ & phản hồi của 1 Model

// ==========================================
// 8. BOT TELEGRAM QUẢN TRỊ & THÔNG BÁO ĐƠN HÀNG (CHỈ ADMIN CẤP CAO)
// ==========================================
router.get("/telegram/trang-thai", chiAdmin, telegramApi.layTrangThai);   // Xem trạng thái kết nối Bot Telegram
router.post("/telegram/test", chiAdmin, telegramApi.guiTinNhanThu);       // Gửi tin nhắn test tới Telegram Admin

module.exports = router;
