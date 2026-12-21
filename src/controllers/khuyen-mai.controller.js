// Controller Khuyến Mãi (Phía Khách Hàng)
const thanhToanService = require("../services/thanh-toan.service");

class KhuyenMaiController {
  /**
   * [GET] /khuyen-mai -> Hiển thị danh sách các mã ưu đãi đang áp dụng
   */
  async renderTrangKhuyenMai(req, res, next) {
    try {
      const danhSachKhuyenMai = await thanhToanService.layDanhSachKhuyenMaiHieuLuc();

      res.render("pages/khuyen-mai/khuyen-mai", {
        title: "Ưu Đãi & Khuyến Mãi - Gà Rán ChipChip",
        danhSachKhuyenMai,
      });
    } catch (error) {
      return next(error);
    }
  }
}

module.exports = new KhuyenMaiController();
