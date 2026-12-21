/**
 * ============================================================================
 * CONTROLLER ADMIN (SSR): QUẢN LÝ ĐƠN HÀNG - CHIPCHIP
 * ============================================================================
 * Chức năng chính:
 *   - `index`               : Hiển thị trang danh sách & bộ lọc đơn hàng
 *   - `chiTiet`             : Hiển thị trang chi tiết hóa đơn & in đơn
 *   - `xuLiCapNhatTrangThai`: Xử lý đổi tiến trình đơn / thanh toán (hỗ trợ cả SSR Form & AJAX)
 *   - `xuLiXoa`             : Xử lý xóa đơn hàng (chặn đơn Đã giao, hoàn kho nếu đơn chưa hủy)
 */
const donHangService = require("../../services/don-hang.service");
const { dinhDangTien, dinhDangNgay, layThongTinNgayVN } = require("../../utils/dinh-dang.util");

const dinhDangNgayIsoVN = (ngay) => {
  const tt = layThongTinNgayVN(ngay);
  if (!tt) return "";
  return `${tt.nam}-${String(tt.thang).padStart(2, "0")}-${String(tt.ngay).padStart(2, "0")}`;
};

/**
 * [GET] /admin/don-hang
 * Danh sách đơn hàng
 */
const index = async (req, res) => {
  try {
    const { tuKhoa, trangThaiDonHang, trangThaiThanhToan, khoangThoiGian, tuNgay, denNgay, trang } = req.query;

    const ketQua = await donHangService.layDanhSach({
      tuKhoa,
      trangThaiDonHang,
      trangThaiThanhToan,
      trang: trang || 1,
      gioiHan: Number(req.query.gioiHan) || 200,
    });

    res.render("admin/pages/don-hang/index", {
      title: "Quản lý đơn hàng - ChipChip Admin",
      activeMenu: "don-hang",
      donHangList: ketQua.danhSach,
      tongSo: ketQua.tongSo,
      tongSoTrang: ketQua.tongSoTrang,
      trangHienTai: ketQua.trangHienTai,
      thongKeNhanh: ketQua.thongKeNhanh,
      boLoc: {
        tuKhoa: tuKhoa || "",
        trangThaiDonHang: trangThaiDonHang || "tat-ca",
        trangThaiThanhToan: trangThaiThanhToan || "tat-ca",
        khoangThoiGian: khoangThoiGian || "tat-ca",
        tuNgay: tuNgay || "",
        denNgay: denNgay || "",
      },
      dinhDangTien,
      dinhDangNgay,
      dinhDangNgayIsoVN,
      thongBao: req.query.thongBao || null,
      loi: req.query.loi || null,
    });
  } catch (error) {
    console.error("Lỗi danh sách đơn hàng:", error);
    res.redirect("/admin?loi=" + encodeURIComponent(error.message));
  }
};

/**
 * [GET] /admin/don-hang/chi-tiet/:id
 * Chi tiết đơn hàng
 */
const chiTiet = async (req, res) => {
  try {
    const { id } = req.params;
    const donHang = await donHangService.layTheoId(id);

    if (!donHang) {
      return res.redirect("/admin/don-hang?loi=" + encodeURIComponent("Không tìm thấy đơn hàng!"));
    }

    res.render("admin/pages/don-hang/chi-tiet", {
      title: `Đơn hàng #${donHang.maDonHang} - ChipChip Admin`,
      activeMenu: "don-hang",
      donHang,
      dinhDangTien,
      dinhDangNgay,
      thongBao: req.query.thongBao || null,
      loi: req.query.loi || null,
    });
  } catch (error) {
    console.error("Lỗi chi tiết đơn hàng:", error);
    res.redirect("/admin/don-hang?loi=" + encodeURIComponent(error.message));
  }
};

/**
 * [POST] /admin/don-hang/cap-nhat-trang-thai/:id
 * Cập nhật trạng thái đơn hàng và trạng thái thanh toán
 */
const xuLiCapNhatTrangThai = async (req, res) => {
  try {
    const { id } = req.params;
    const { trangThaiDonHang, trangThaiThanhToan, lyDoHuy, ghiChu } = req.body;

    const don = await donHangService.capNhatTrangThai(id, {
      trangThaiDonHang,
      trangThaiThanhToan,
      lyDoHuy,
      ghiChu,
    });

    if (req.xhr || req.headers.accept?.includes("application/json") || req.body.isAjax) {
      return res.json({ success: true, message: "Cập nhật trạng thái đơn hàng thành công!", data: don });
    }

    const referer = req.get("Referer") || "";
    if (referer.includes("/chi-tiet")) {
      return res.redirect(`/admin/don-hang/chi-tiet/${id}?thongBao=` + encodeURIComponent("Cập nhật trạng thái đơn hàng thành công!"));
    }
    res.redirect(`/admin/don-hang?thongBao=` + encodeURIComponent("Cập nhật trạng thái đơn hàng thành công!"));
  } catch (error) {
    console.error("Lỗi cập nhật trạng thái đơn hàng:", error);
    if (req.xhr || req.headers.accept?.includes("application/json") || req.body.isAjax) {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.redirect(`/admin/don-hang?loi=` + encodeURIComponent(error.message));
  }
};

/**
 * [POST | DELETE] /admin/don-hang/xoa/:id
 * Xóa đơn hàng (dành cho đơn hủy hoặc đơn thử nghiệm)
 */
const xuLiXoa = async (req, res) => {
  try {
    const { id } = req.params;
    await donHangService.xoa(id);
    if (req.xhr || req.headers.accept?.includes("application/json") || req.body.isAjax) {
      return res.json({ success: true, message: "Đã xóa đơn hàng thành công!" });
    }
    res.redirect("/admin/don-hang?thongBao=" + encodeURIComponent("Đã xóa đơn hàng thành công!"));
  } catch (error) {
    console.error("Lỗi xóa đơn hàng:", error);
    if (req.xhr || req.headers.accept?.includes("application/json") || req.body.isAjax) {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.redirect("/admin/don-hang?loi=" + encodeURIComponent(error.message));
  }
};

module.exports = {
  index,
  chiTiet,
  xuLiCapNhatTrangThai,
  xuLiXoa,
};
