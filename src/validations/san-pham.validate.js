// Middleware Validate Sản Phẩm / Món ăn ChipChip
const mongoose = require("mongoose");
const { traVeLoiValidate } = require("../utils/phan-hoi.util");

const DUONG_DAN_MAC_DINH = "/admin/san-pham";

const idHopLe = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID món ăn không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }
  next();
};

const kiemTraDuLieuSanPham = (body, laCapNhat = false) => {
  const { tenSanPham, maDanhMuc, giaGoc, giaKhuyenMai, soLuongTon } = body;
  const errors = [];

  if (!laCapNhat || tenSanPham !== undefined) {
    if (!tenSanPham || !tenSanPham.trim()) {
      errors.push("Tên món ăn không được để trống!");
    } else if (tenSanPham.trim().length < 2 || tenSanPham.trim().length > 120) {
      errors.push("Tên món ăn phải từ 2 đến 120 ký tự!");
    }
  }

  if (!laCapNhat || maDanhMuc !== undefined) {
    if (!maDanhMuc || !mongoose.Types.ObjectId.isValid(maDanhMuc)) {
      errors.push("Vui lòng chọn danh mục hợp lệ cho món ăn!");
    }
  }

  if (!laCapNhat || giaGoc !== undefined) {
    if (giaGoc === undefined || giaGoc === null || giaGoc === "") {
      errors.push("Giá gốc món ăn không được để trống!");
    } else if (isNaN(giaGoc) || Number(giaGoc) < 0) {
      errors.push("Giá gốc phải là số không âm!");
    }
  }

  if (giaKhuyenMai !== undefined && giaKhuyenMai !== null && giaKhuyenMai !== "") {
    if (isNaN(giaKhuyenMai) || Number(giaKhuyenMai) < 0) {
      errors.push("Giá khuyến mãi phải là số không âm!");
    } else if (
      giaGoc !== undefined &&
      Number(giaGoc) > 0 &&
      Number(giaKhuyenMai) > 0 &&
      Number(giaKhuyenMai) >= Number(giaGoc)
    ) {
      errors.push("Giá khuyến mãi phải nhỏ hơn giá gốc (nhập 0 nếu không giảm giá)!");
    }
  }

  if (soLuongTon !== undefined && soLuongTon !== null && soLuongTon !== "") {
    if (isNaN(soLuongTon) || Number(soLuongTon) < 0) {
      errors.push("Số lượng tồn kho phải là số nguyên không âm!");
    }
  }

  return errors;
};

const taoMoi = (req, res, next) => {
  const errors = kiemTraDuLieuSanPham(req.body, false);
  if (errors.length > 0) {
    return traVeLoiValidate(req, res, errors, DUONG_DAN_MAC_DINH);
  }
  next();
};

const capNhat = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID món ăn không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }

  const errors = kiemTraDuLieuSanPham(req.body, true);
  if (errors.length > 0) {
    return traVeLoiValidate(req, res, errors, DUONG_DAN_MAC_DINH);
  }
  next();
};

const doiTrangThai = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID món ăn không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }

  const { trangThai } = req.body;
  const danhSachHopLe = ["dang-ban", "het-hang", "ngung-ban"];

  if (!trangThai || !danhSachHopLe.includes(trangThai)) {
    return traVeLoiValidate(
      req,
      res,
      [`Trạng thái món ăn không hợp lệ! Phải là một trong: ${danhSachHopLe.join(", ")}`],
      DUONG_DAN_MAC_DINH
    );
  }

  next();
};

module.exports = {
  idHopLe,
  taoMoi,
  capNhat,
  doiTrangThai,
};
