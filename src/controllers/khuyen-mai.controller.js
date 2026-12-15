// Controller Khuyến Mãi (Phía Khách Hàng)
const khuyenMaiService = require("../services/khuyen-mai.service");

class KhuyenMaiController {
  /**
   * [GET] /khuyen-mai -> Hiển thị danh sách các mã ưu đãi đang áp dụng
   */
  async renderTrangKhuyenMai(req, res) {
    try {
      const homNay = new Date();

      // Đồng bộ tự động các mã quá hạn/hết lượt và chỉ lấy mã đã tới ngày bắt đầu & còn hiệu lực
      const tatCa = await khuyenMaiService.layDanhSach({
        trangThai: "hoat-dong",
        $or: [
          { ngayKetThuc: null },
          { ngayKetThuc: { $exists: false } },
          { ngayKetThuc: { $gte: homNay } },
        ],
      });
      const danhSachKhuyenMai = tatCa.filter((km) => {
        if (km.ngayBatDau && new Date(km.ngayBatDau) > homNay) return false;
        if (km.soLuong > 0 && (km.daSuDung || 0) >= km.soLuong) return false;
        return true;
      });

      res.render("pages/khuyen-mai/khuyen-mai", {
        title: "Ưu Đãi & Khuyến Mãi - Gà Rán ChipChip",
        danhSachKhuyenMai,
      });
    } catch (error) {
      console.error("[LỖI RENDER KHUYẾN MÃI]:", error);
      res.status(500).send("Có lỗi xảy ra khi tải trang khuyến mãi: " + error.message);
    }
  }
}

module.exports = new KhuyenMaiController();