// Controller Admin: Tổng Quan / Dashboard
const thongKeService = require("../../services/thong-ke.service");
const { dinhDangTien, dinhDangNgay } = require("../../utils/dinh-dang.util");

const index = async (req, res) => {
  try {
    const khoangThoiGian = req.query.khoangThoiGian || "tat-ca";
    const tuNgay = req.query.tuNgay || "";
    const denNgay = req.query.denNgay || "";
    const duLieuThongKe = await thongKeService.layTongQuan({
      khoangThoiGian,
      tuNgay,
      denNgay,
    });

    res.render("admin/pages/tong-quan/index", {
      title: "Bảng điều khiển - ChipChip Admin",
      activeMenu: "tong-quan",
      thongKe: duLieuThongKe,
      khoangThoiGian: duLieuThongKe.khoangThoiGian,
      tuNgay,
      denNgay,
      dinhDangTien,
      dinhDangNgay,
      thongBao: req.query.thongBao || null,
    });
  } catch (error) {
    console.error("Lỗi trang tổng quan admin:", error);
    res.status(500).render("pages/auth/khong-co-quyen", {
      title: "Lỗi hệ thống",
      message: "Có lỗi khi tải dữ liệu trang tổng quan: " + error.message,
    });
  }
};

module.exports = {
  index,
};
