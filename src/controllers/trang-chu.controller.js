// Controller Trang Chủ: Điều phối dữ liệu hiển thị trang chủ website
const sanPhamService = require("../services/san-pham.service");
const danhMucService = require("../services/danh-muc.service");
const { dinhDangTien } = require("../utils/dinh-dang.util");

/**
 * [GET] /
 * Trang chủ - Gà Rán ChipChip
 */
const renderTrangChu = async (req, res) => {
  try {
    // Chỉ hiển thị danh mục đang mở và các món thuộc danh mục đang mở (đồng bộ 100% với Admin)
    const danhMucList = await danhMucService.layTatCa({ trangThai: "hien-thi" });
    const dsIdDanhMucHienThi = danhMucList.map((d) => d._id);

    const ketQuaSanPham = await sanPhamService.layDanhSach({
      trangThai: "dang-ban",
      maDanhMuc: dsIdDanhMucHienThi,
      gioiHan: 6,
      sapXep: { daBan: -1, createdAt: -1 },
    });

    res.render("pages/trang-chu/trang-chu", {
      title: "Trang chủ - Gà Rán ChipChip",
      danhMucList,
      sanPhamList: ketQuaSanPham.danhSach,
      dinhDangTien,
    });
  } catch (error) {
    console.error("Lỗi tải trang chủ:", error);
    res.render("pages/trang-chu/trang-chu", {
      title: "Trang chủ - Gà Rán ChipChip",
      danhMucList: [],
      sanPhamList: [],
      dinhDangTien,
    });
  }
};

/**
 * [GET] /gioi-thieu
 * Trang giới thiệu thương hiệu ChipChip
 */
const renderGioiThieu = (req, res) => {
  res.render("pages/gioi-thieu/gioi-thieu", { title: "Về ChipChip" });
};

module.exports = {
  renderTrangChu,
  renderGioiThieu,
};
