/**
 * ============================================================================
 * CONTROLLER RESTFUL API ADMIN - CHUẨN THIN CONTROLLER / FAT SERVICE
 * ============================================================================
 * Nhiệm vụ duy nhất của file này:
 *   1. Nhận dữ liệu từ `req.params`, `req.query`, `req.body` (đã qua Validation).
 *   2. Gọi Service xử lý nghiệp vụ & thao tác MongoDB.
 *   3. Trả về JSON chuẩn qua `guiPhanHoiThanhCong` (200/201) hoặc `guiPhanHoiLoi` (400/404/500).
 *
 * Chia thành 8 nhóm API:
 *   0. uploadApi    : Tải ảnh lên Cloudinary/Local & lấy kho ảnh mẫu
 *   1. sanPhamApi   : CRUD Món ăn + Bật/tắt bán
 *   2. danhMucApi   : CRUD Danh mục + Ẩn/hiện
 *   3. khuyenMaiApi : CRUD Voucher + Bật/tắt mã
 *   4. nguoiDungApi : CRUD Tài khoản + Khóa/mở khóa
 *   5. donHangApi   : Xem đơn, cập nhật trạng thái đúng quy trình & xóa đơn đã hủy
 *   6. tongQuanApi  : Số liệu Dashboard & Thông báo Realtime
 *   7. troLyAiApi   : Chat Trợ lý AI, Render ảnh 1:1, Gợi ý mô tả/voucher & Cấu hình Model AI
 */
const sanPhamService = require("../../services/san-pham.service");
const danhMucService = require("../../services/danh-muc.service");
const khuyenMaiService = require("../../services/khuyen-mai.service");
const nguoiDungService = require("../../services/nguoi-dung.service");
const donHangService = require("../../services/don-hang.service");
const thongKeService = require("../../services/thong-ke.service");
const uploadAnhService = require("../../services/upload-anh.service");
const troLyAiService = require("../../services/tro-ly-ai.service");
const { dinhDangTien, dinhDangNgay } = require("../../utils/dinh-dang.util");

const {
  phanHoiThanhCong: guiPhanHoiThanhCong,
  phanHoiLoi: guiPhanHoiLoi,
} = require("../../utils/phan-hoi.util");

// ============================================================================
// 0. RESTFUL API UPLOAD HÌNH ẢNH & KHO ẢNH MẪU (LOCAL + CLOUDINARY)
// ============================================================================
const uploadApi = {
  // [POST] /admin/api/upload-anh
  taiAnhLen: async (req, res) => {
    try {
      const { duLieuBase64, tenFile, thuMuc } = req.body;
      const ketQua = await uploadAnhService.taiAnhLen({
        duLieuBase64,
        tenFile,
        thuMuc,
      });
      return guiPhanHoiThanhCong(res, 201, "Tải lên và tối ưu hình ảnh thành công!", ketQua);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Không thể tải ảnh lên", error.message);
    }
  },

  // [GET] /admin/api/kho-anh-mau
  layKhoAnhMau: async (req, res) => {
    try {
      const danhSach = uploadAnhService.layDanhSachAnhMau();
      return guiPhanHoiThanhCong(res, 200, "Lấy danh sách kho ảnh mẫu thành công", danhSach);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi khi lấy kho ảnh mẫu", error.message);
    }
  },
};

// ============================================================================
// 1. RESTFUL API SẢN PHẨM / MÓN ĂN
// ============================================================================
const sanPhamApi = {
  // [GET] /admin/api/san-pham
  layDanhSach: async (req, res) => {
    try {
      const { tuKhoa, maDanhMuc, trangThai, trang, gioiHan } = req.query;
      const ketQua = await sanPhamService.layDanhSach({
        tuKhoa,
        maDanhMuc,
        trangThai,
        trang: Number(trang) || 1,
        gioiHan: Number(gioiHan) || 10,
      });
      return guiPhanHoiThanhCong(res, 200, "Lấy danh sách món ăn thành công", ketQua);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi máy chủ khi lấy món ăn", error.message);
    }
  },

  // [GET] /admin/api/san-pham/:id
  layChiTiet: async (req, res) => {
    try {
      const sp = await sanPhamService.layTheoId(req.params.id);
      if (!sp) {
        return guiPhanHoiLoi(res, 404, "Không tìm thấy món ăn yêu cầu");
      }
      return guiPhanHoiThanhCong(res, 200, "Lấy chi tiết món ăn thành công", sp);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi lấy chi tiết món ăn", error.message);
    }
  },

  // [POST] /admin/api/san-pham
  taoMoi: async (req, res) => {
    try {
      const spMoi = await sanPhamService.taoMoi(req.body);
      return guiPhanHoiThanhCong(res, 201, "Tạo món ăn mới thành công!", spMoi);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Không thể tạo món ăn mới", error.message);
    }
  },

  // [PUT] /admin/api/san-pham/:id
  capNhat: async (req, res) => {
    try {
      const spCapNhat = await sanPhamService.capNhat(req.params.id, req.body);
      if (!spCapNhat) {
        return guiPhanHoiLoi(res, 404, "Không tìm thấy món ăn để cập nhật");
      }
      return guiPhanHoiThanhCong(res, 200, "Cập nhật món ăn thành công!", spCapNhat);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi cập nhật món ăn", error.message);
    }
  },

  // [PATCH] /admin/api/san-pham/:id/trang-thai
  doiTrangThai: async (req, res) => {
    try {
      const sp = await sanPhamService.doiTrangThai(req.params.id, req.body.trangThai);
      return guiPhanHoiThanhCong(res, 200, "Đã cập nhật trạng thái món ăn!", sp);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi cập nhật trạng thái món ăn", error.message);
    }
  },

  // [DELETE] /admin/api/san-pham/:id
  xoa: async (req, res) => {
    try {
      await sanPhamService.xoa(req.params.id);
      return guiPhanHoiThanhCong(res, 200, "Đã xóa món ăn thành công!");
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi khi xóa món ăn", error.message);
    }
  },
};

// ============================================================================
// 2. RESTFUL API DANH MỤC
// ============================================================================
const danhMucApi = {
  // [GET] /admin/api/danh-muc
  layDanhSach: async (req, res) => {
    try {
      const danhSach = await danhMucService.layTatCa();
      return guiPhanHoiThanhCong(res, 200, "Lấy danh sách danh mục thành công", danhSach);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi lấy danh sách danh mục", error.message);
    }
  },

  // [GET] /admin/api/danh-muc/:id
  layChiTiet: async (req, res) => {
    try {
      const dm = await danhMucService.layTheoId(req.params.id);
      if (!dm) {
        return guiPhanHoiLoi(res, 404, "Không tìm thấy danh mục yêu cầu");
      }
      return guiPhanHoiThanhCong(res, 200, "Lấy chi tiết danh mục thành công", dm);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi lấy chi tiết danh mục", error.message);
    }
  },

  // [POST] /admin/api/danh-muc
  taoMoi: async (req, res) => {
    try {
      const dmMoi = await danhMucService.taoMoi(req.body);
      return guiPhanHoiThanhCong(res, 201, "Tạo danh mục mới thành công!", dmMoi);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi tạo danh mục", error.message);
    }
  },

  // [PUT] /admin/api/danh-muc/:id
  capNhat: async (req, res) => {
    try {
      const dmCapNhat = await danhMucService.capNhat(req.params.id, req.body);
      if (!dmCapNhat) {
        return guiPhanHoiLoi(res, 404, "Không tìm thấy danh mục để cập nhật");
      }
      return guiPhanHoiThanhCong(res, 200, "Cập nhật danh mục thành công!", dmCapNhat);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi cập nhật danh mục", error.message);
    }
  },

  // [PATCH] /admin/api/danh-muc/:id/trang-thai
  doiTrangThai: async (req, res) => {
    try {
      const dm = await danhMucService.doiTrangThai(req.params.id, req.body.trangThai);
      return guiPhanHoiThanhCong(res, 200, "Đã cập nhật trạng thái danh mục!", dm);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi cập nhật trạng thái danh mục", error.message);
    }
  },

  // [DELETE] /admin/api/danh-muc/:id
  xoa: async (req, res) => {
    try {
      await danhMucService.xoa(req.params.id);
      return guiPhanHoiThanhCong(res, 200, "Đã xóa danh mục thành công!");
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Không thể xóa danh mục", error.message);
    }
  },
};

// ============================================================================
// 3. RESTFUL API KHUYẾN MÃI / VOUCHER
// ============================================================================
const khuyenMaiApi = {
  // [GET] /admin/api/khuyen-mai
  layDanhSach: async (req, res) => {
    try {
      const danhSach = await khuyenMaiService.layDanhSach();
      return guiPhanHoiThanhCong(res, 200, "Lấy danh sách khuyến mãi thành công", danhSach);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi lấy danh sách khuyến mãi", error.message);
    }
  },

  // [GET] /admin/api/khuyen-mai/:id
  layChiTiet: async (req, res) => {
    try {
      const km = await khuyenMaiService.layTheoId(req.params.id);
      if (!km) {
        return guiPhanHoiLoi(res, 404, "Không tìm thấy mã khuyến mãi");
      }
      return guiPhanHoiThanhCong(res, 200, "Lấy chi tiết mã khuyến mãi thành công", km);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi lấy chi tiết khuyến mãi", error.message);
    }
  },

  // [POST] /admin/api/khuyen-mai
  taoMoi: async (req, res) => {
    try {
      const kmMoi = await khuyenMaiService.taoMoi(req.body);
      return guiPhanHoiThanhCong(res, 201, "Tạo mã khuyến mãi mới thành công!", kmMoi);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi tạo mã khuyến mãi", error.message);
    }
  },

  // [PUT] /admin/api/khuyen-mai/:id
  capNhat: async (req, res) => {
    try {
      const kmCapNhat = await khuyenMaiService.capNhat(req.params.id, req.body);
      if (!kmCapNhat) {
        return guiPhanHoiLoi(res, 404, "Không tìm thấy mã khuyến mãi để cập nhật");
      }
      return guiPhanHoiThanhCong(res, 200, "Cập nhật mã khuyến mãi thành công!", kmCapNhat);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi cập nhật mã khuyến mãi", error.message);
    }
  },

  // [PATCH] /admin/api/khuyen-mai/:id/trang-thai
  doiTrangThai: async (req, res) => {
    try {
      const km = await khuyenMaiService.doiTrangThai(req.params.id, req.body.trangThai);
      return guiPhanHoiThanhCong(res, 200, "Đã cập nhật trạng thái voucher!", km);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi cập nhật trạng thái voucher", error.message);
    }
  },

  // [DELETE] /admin/api/khuyen-mai/:id
  xoa: async (req, res) => {
    try {
      await khuyenMaiService.xoa(req.params.id);
      return guiPhanHoiThanhCong(res, 200, "Đã xóa mã khuyến mãi thành công!");
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi khi xóa mã khuyến mãi", error.message);
    }
  },
};

// ============================================================================
// 4. RESTFUL API NGƯỜI DÙNG / TÀI KHOẢN
// ============================================================================
const nguoiDungApi = {
  // [GET] /admin/api/nguoi-dung
  layDanhSach: async (req, res) => {
    try {
      const { tuKhoa, vaiTro, trangThai, mucMuaHang, sapXepTheo, trang, gioiHan } = req.query;
      const ketQua = await nguoiDungService.layDanhSach({
        tuKhoa,
        vaiTro,
        trangThai,
        mucMuaHang,
        sapXepTheo,
        trang: Number(trang) || 1,
        gioiHan: Number(gioiHan) || 10,
      });
      return guiPhanHoiThanhCong(res, 200, "Lấy danh sách tài khoản thành công", ketQua);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi lấy danh sách tài khoản", error.message);
    }
  },

  // [GET] /admin/api/nguoi-dung/:id
  layChiTiet: async (req, res) => {
    try {
      const u = await nguoiDungService.layTheoId(req.params.id);
      if (!u) {
        return guiPhanHoiLoi(res, 404, "Không tìm thấy tài khoản người dùng");
      }
      return guiPhanHoiThanhCong(res, 200, "Lấy chi tiết người dùng thành công", u);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi lấy chi tiết người dùng", error.message);
    }
  },

  // [POST] /admin/api/nguoi-dung
  taoMoi: async (req, res) => {
    try {
      const nguoiThaoTac = res.locals.nguoiDung || null;
      const uMoi = await nguoiDungService.taoMoi(req.body, nguoiThaoTac);
      return guiPhanHoiThanhCong(res, 201, "Tạo tài khoản người dùng mới thành công!", uMoi);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi tạo tài khoản", error.message);
    }
  },

  // [PUT] /admin/api/nguoi-dung/:id
  capNhat: async (req, res) => {
    try {
      const nguoiThaoTac = res.locals.nguoiDung || null;
      const uCapNhat = await nguoiDungService.capNhat(req.params.id, req.body, nguoiThaoTac);
      if (!uCapNhat) {
        return guiPhanHoiLoi(res, 404, "Không tìm thấy tài khoản để cập nhật");
      }
      return guiPhanHoiThanhCong(res, 200, "Cập nhật tài khoản người dùng thành công!", uCapNhat);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi cập nhật người dùng", error.message);
    }
  },

  // [PATCH] /admin/api/nguoi-dung/:id/trang-thai
  doiTrangThai: async (req, res) => {
    try {
      const nguoiThaoTac = res.locals.nguoiDung || null;
      const u = await nguoiDungService.doiTrangThai(req.params.id, req.body.trangThai, nguoiThaoTac);
      return guiPhanHoiThanhCong(res, 200, "Đã cập nhật trạng thái tài khoản!", u);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi đổi trạng thái tài khoản", error.message);
    }
  },

  // [DELETE] /admin/api/nguoi-dung/:id
  xoa: async (req, res) => {
    try {
      const nguoiThaoTac = res.locals.nguoiDung || null;
      await nguoiDungService.xoa(req.params.id, nguoiThaoTac);
      return guiPhanHoiThanhCong(res, 200, "Đã xóa tài khoản thành công!");
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi khi xóa tài khoản", error.message);
    }
  },
};

// ============================================================================
// 5. RESTFUL API ĐƠN HÀNG
// ============================================================================
const donHangApi = {
  // [GET] /admin/api/don-hang
  layDanhSach: async (req, res) => {
    try {
      const { tuKhoa, trangThaiDonHang, trangThaiThanhToan, khoangThoiGian, tuNgay, denNgay, trang, gioiHan } = req.query;
      const ketQua = await donHangService.layDanhSach({
        tuKhoa,
        trangThaiDonHang,
        trangThaiThanhToan,
        khoangThoiGian,
        tuNgay,
        denNgay,
        trang: Number(trang) || 1,
        gioiHan: Number(gioiHan) || 10,
      });
      return guiPhanHoiThanhCong(res, 200, "Lấy danh sách đơn hàng thành công", ketQua);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi lấy danh sách đơn hàng", error.message);
    }
  },

  // [GET] /admin/api/don-hang/:id
  layChiTiet: async (req, res) => {
    try {
      const donHang = await donHangService.layTheoId(req.params.id);
      if (!donHang) {
        return guiPhanHoiLoi(res, 404, "Không tìm thấy đơn hàng yêu cầu");
      }
      return guiPhanHoiThanhCong(res, 200, "Lấy chi tiết đơn hàng thành công", {
        ...donHang,
        tongTienFormatted: dinhDangTien(donHang.tongThanhToan),
        tongTienMonFormatted: dinhDangTien(donHang.tongTienMon),
        phiVanChuyenFormatted: dinhDangTien(donHang.phiVanChuyen),
        tienGiamGiaFormatted: dinhDangTien(donHang.tienGiamGia),
        ngayTaoFormatted: dinhDangNgay(donHang.createdAt),
      });
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi lấy chi tiết đơn hàng", error.message);
    }
  },

  // [PATCH] /admin/api/don-hang/:id/trang-thai
  capNhatTrangThai: async (req, res) => {
    try {
      const { id } = req.params;
      const { trangThaiDonHang, trangThaiThanhToan, lyDoHuy, ghiChu } = req.body;
      const don = await donHangService.capNhatTrangThai(id, {
        trangThaiDonHang,
        trangThaiThanhToan,
        lyDoHuy,
        ghiChu,
      });
      return guiPhanHoiThanhCong(res, 200, "Đã cập nhật trạng thái đơn hàng thành công!", don);
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi cập nhật trạng thái đơn hàng", error.message);
    }
  },

  // [DELETE] /admin/api/don-hang/:id
  xoa: async (req, res) => {
    try {
      await donHangService.xoa(req.params.id);
      return guiPhanHoiThanhCong(res, 200, "Đã xóa đơn hàng và hoàn kho thành công!");
    } catch (error) {
      return guiPhanHoiLoi(res, 400, error.message || "Lỗi khi xóa đơn hàng", error.message);
    }
  },
};

// ============================================================================
// 6. RESTFUL API TỔNG QUAN & BÁO CÁO THỐNG KÊ
// ============================================================================
const tongQuanApi = {
  // [GET] /admin/api/tong-quan
  layThongKe: async (req, res) => {
    try {
      const khoangThoiGian = req.query.khoangThoiGian || "tat-ca";
      const tuNgay = req.query.tuNgay || "";
      const denNgay = req.query.denNgay || "";
      const duLieu = await thongKeService.layTongQuan({
        khoangThoiGian,
        tuNgay,
        denNgay,
      });
      return guiPhanHoiThanhCong(res, 200, "Lấy dữ liệu thống kê tổng quan thành công!", duLieu);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi máy chủ khi lấy dữ liệu thống kê", error.message);
    }
  },

  // [GET] /admin/api/thong-bao
  layThongBao: async (req, res) => {
    try {
      const duLieu = await thongKeService.layDanhSachThongBao();
      return guiPhanHoiThanhCong(res, 200, "Lấy danh sách thông báo thành công!", duLieu);
    } catch (error) {
      return guiPhanHoiLoi(res, 500, "Lỗi khi tải thông báo hệ thống", error.message);
    }
  },
};

// ============================================================================
// 7. RESTFUL API TRỢ LÝ AI QUẢN TRỊ & AI SẢN PHẨM / VOUCHER
// ============================================================================
const troLyAiApi = {
  // [POST] /admin/api/ai/chat
  chatAgent: async (req, res) => {
    try {
      const { message, history, currentPage, imageBase64 } = req.body || {};
      const adminUser = res.locals.nguoiDung || req.nguoiDung || null;

      if (!String(message || "").trim() && !String(imageBase64 || "").trim()) {
        return guiPhanHoiLoi(res, 400, "Vui lòng nhập nội dung câu hỏi hoặc dán hình ảnh.");
      }

      const ketQua = await troLyAiService.xuLyChatAgent({
        message: String(message || "").trim(),
        history: Array.isArray(history) ? history : [],
        currentPage: String(currentPage || "/admin"),
        imageBase64: String(imageBase64 || "").trim(),
        adminUser,
      });

      return res.status(200).json({
        success: true,
        thanhCong: true,
        ...ketQua,
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        thanhCong: false,
        message: error.message || "Trợ lý AI đang bận, vui lòng thử lại sau.",
      });
    }
  },

  // [POST] /admin/api/ai/xac-nhan-action
  xacNhanAction: async (req, res) => {
    try {
      const { actionId } = req.body || {};
      if (!actionId) {
        return res.status(400).json({
          success: false,
          message: "Thiếu mã định danh thao tác (actionId).",
        });
      }
      const nguoiThaoTac = res.locals.nguoiDung || req.nguoiDung || null;
      const ketQua = await troLyAiService.xacNhanVaThucThiCrud(actionId, nguoiThaoTac);
      return res.status(200).json({
        success: true,
        thanhCong: true,
        ...ketQua,
      });
    } catch (error) {
      return res.status(400).json({
        success: false,
        thanhCong: false,
        message: error.message || "Không thể thực thi thao tác này.",
      });
    }
  },

  // [POST] /admin/api/ai/huy-action
  huyAction: async (req, res) => {
    try {
      const { actionId } = req.body || {};
      troLyAiService.huyBoCrud(actionId);
      return res.status(200).json({
        success: true,
        thanhCong: true,
        message: "Đã hủy bỏ thao tác theo yêu cầu của Quản trị viên.",
      });
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  // [POST] /admin/api/ai/xoa-chat
  xoaChat: async (req, res) => {
    try {
      const adminId = res.locals.nguoiDung?._id || req.nguoiDung?._id || null;
      troLyAiService.xoaNguCanhChat(adminId);
      return res.status(200).json({
        success: true,
        thanhCong: true,
        message: "Đã làm mới phiên trò chuyện AI.",
      });
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  // [POST] /admin/api/ai/mo-ta
  taoMoTaSanPham: async (req, res) => {
    try {
      const { tenSanPham, tenDanhMuc, giaGoc, khauPhan, moTaHienTai, yeuCauThem } = req.body || {};
      const moTa = await troLyAiService.taoMoTaSanPham({
        tenSanPham,
        tenDanhMuc,
        giaGoc,
        khauPhan,
        moTaHienTai,
        yeuCauThem,
      });
      return res.status(200).json({
        success: true,
        thanhCong: true,
        description: moTa,
        moTa,
      });
    } catch (error) {
      return res.status(400).json({
        success: false,
        thanhCong: false,
        message: error.message || "Không thể tạo mô tả AI lúc này.",
      });
    }
  },

  // [POST] /admin/api/ai/render-anh
  renderAnhSanPham: async (req, res) => {
    try {
      const { tenSanPham, tenDanhMuc, moTa, yeuCauThem } = req.body || {};
      const ketQua = await troLyAiService.renderAnhSanPham({
        tenSanPham,
        tenDanhMuc,
        moTa,
        yeuCauThem,
      });
      return res.status(200).json({
        success: true,
        thanhCong: true,
        message: `Đã tạo ảnh AI 1:1 (${ketQua.dimensions}) thành công!`,
        ...ketQua,
      });
    } catch (error) {
      return res.status(400).json({
        success: false,
        thanhCong: false,
        message: error.message || "Không thể render ảnh AI lúc này.",
      });
    }
  },

  // [POST] /admin/api/ai/goi-y-voucher
  goiYVoucher: async (req, res) => {
    try {
      const { mucTieu } = req.body || {};
      const voucher = await troLyAiService.goiYVoucher({ mucTieu });
      return res.status(200).json({
        success: true,
        thanhCong: true,
        voucher,
      });
    } catch (error) {
      return res.status(400).json({
        success: false,
        thanhCong: false,
        message: error.message || "Không thể gợi ý voucher lúc này.",
      });
    }
  },

  // [GET] /admin/api/ai/so-lieu
  laySoLieuThoiGianThuc: async (req, res) => {
    try {
      const soLieu = await troLyAiService.laySoLieuThoiGianThuc();
      return res.status(200).json({
        success: true,
        thanhCong: true,
        data: soLieu,
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  },

  // [GET] /admin/api/ai/cau-hinh
  layCauHinh: async (req, res) => {
    try {
      const cauHinh = await troLyAiService.taiCauHinhAiTuDb();
      return res.status(200).json({
        success: true,
        thanhCong: true,
        data: cauHinh,
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  },

  // [PUT] /admin/api/ai/cau-hinh
  capNhatCauHinh: async (req, res) => {
    try {
      const { proxyModel, proxyBackupModel, imageModel } = req.body || {};
      if (!proxyModel || !String(proxyModel).trim()) {
        return res.status(400).json({
          success: false,
          thanhCong: false,
          message: "Vui lòng chọn hoặc nhập Model chính!",
        });
      }
      const nguoiCapNhat =
        (res.locals.nguoiDung && res.locals.nguoiDung.hoTen) || "Quản trị viên";
      const ketQua = await troLyAiService.capNhatCauHinhAi({
        proxyModel,
        proxyBackupModel,
        imageModel,
        nguoiCapNhat,
      });
      return res.status(200).json({
        success: true,
        thanhCong: true,
        message: "Đã lưu và áp dụng cấu hình Model AI mới ngay lập tức!",
        data: ketQua,
      });
    } catch (error) {
      return res.status(400).json({
        success: false,
        thanhCong: false,
        message: error.message || "Không thể cập nhật cấu hình AI.",
      });
    }
  },

  // [GET] /admin/api/ai/models
  layDanhSachModels: async (req, res) => {
    try {
      const ds = await troLyAiService.layDanhSachModelTu9Router();
      return res.status(200).json({
        success: true,
        thanhCong: true,
        data: ds,
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  },

  // [POST] /admin/api/ai/kiem-tra-model
  kiemTraModel: async (req, res) => {
    try {
      const { model } = req.body || {};
      const ketQua = await troLyAiService.kiemTraModelAi(model);
      return res.status(200).json({
        success: true,
        thanhCong: true,
        data: ketQua,
      });
    } catch (error) {
      return res.status(400).json({
        success: false,
        thanhCong: false,
        message: error.message || "Lỗi kiểm tra model AI.",
      });
    }
  },
};

const telegramService = require("../../services/telegram.service");

const telegramApi = {
  // [GET] /admin/api/telegram/trang-thai
  layTrangThai: async (req, res) => {
    return res.status(200).json({
      success: true,
      thanhCong: true,
      data: telegramService.layTrangThaiCauHinh(),
    });
  },

  // [POST] /admin/api/telegram/test
  guiTinNhanThu: async (req, res) => {
    try {
      const { noiDung } = req.body || {};
      await telegramService.guiTinNhanThu(noiDung);
      return res.status(200).json({
        success: true,
        thanhCong: true,
        message: "Đã gửi tin nhắn thử nghiệm tới Telegram thành công!",
      });
    } catch (error) {
      return res.status(400).json({
        success: false,
        thanhCong: false,
        message: error.message || "Không thể gửi tin nhắn Telegram.",
      });
    }
  },
};

module.exports = {
  uploadApi,
  sanPhamApi,
  danhMucApi,
  khuyenMaiApi,
  nguoiDungApi,
  donHangApi,
  tongQuanApi,
  troLyAiApi,
  telegramApi,
};
