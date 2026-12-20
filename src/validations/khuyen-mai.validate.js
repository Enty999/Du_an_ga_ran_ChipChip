// Middleware Validate Mã Khuyến Mãi / Voucher ChipChip
const mongoose = require("mongoose");
const { traVeLoiValidate } = require("../utils/phan-hoi.util");
const { parseNgayVN } = require("../utils/dinh-dang.util");

const DUONG_DAN_MAC_DINH = "/admin/khuyen-mai";

const idHopLe = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID khuyến mãi không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }
  next();
};

const kiemTraDuLieuKhuyenMai = (body, laCapNhat = false) => {
  const { maCode, tieuDe, loaiGiamGia, giaTriGiam, giamToiDa, donHangToiThieu, soLuong, ngayBatDau, ngayKetThuc } = body;
  const errors = [];

  if (!laCapNhat || maCode !== undefined) {
    if (!maCode || !maCode.trim()) {
      errors.push("Mã voucher code không được để trống!");
    } else if (!/^[a-zA-Z0-9_-]{3,20}$/.test(maCode.trim())) {
      errors.push("Mã voucher chỉ gồm chữ, số, gạch ngang, dài từ 3-20 ký tự!");
    }
  }

  if (!laCapNhat || tieuDe !== undefined) {
    if (!tieuDe || !tieuDe.trim()) {
      errors.push("Tiêu đề chương trình khuyến mãi không được để trống!");
    }
  }

  if (!laCapNhat || giaTriGiam !== undefined) {
    if (giaTriGiam === undefined || giaTriGiam === "" || isNaN(giaTriGiam) || Number(giaTriGiam) <= 0) {
      errors.push("Giá trị giảm phải là số lớn hơn 0!");
    } else if (loaiGiamGia === "phan-tram" && Number(giaTriGiam) > 100) {
      errors.push("Giảm giá theo phần trăm không được vượt quá 100%!");
    }
  }

  if (giamToiDa !== undefined && giamToiDa !== "" && (isNaN(giamToiDa) || Number(giamToiDa) < 0)) {
    errors.push("Giảm tối đa phải là số không âm!");
  }

  if (donHangToiThieu !== undefined && donHangToiThieu !== "" && (isNaN(donHangToiThieu) || Number(donHangToiThieu) < 0)) {
    errors.push("Đơn hàng tối thiểu phải là số không âm!");
  }

  if (soLuong !== undefined && soLuong !== "" && (isNaN(soLuong) || Number(soLuong) <= 0)) {
    errors.push("Số lượng voucher phát hành phải lớn hơn 0!");
  }

  if (ngayBatDau && ngayKetThuc) {
    const bd = parseNgayVN(ngayBatDau, false);
    const kt = parseNgayVN(ngayKetThuc, true);
    if (bd && kt && kt < bd) {
      errors.push("Ngày kết thúc không được nhỏ hơn ngày bắt đầu!");
    }
  }

  return errors;
};

const taoMoi = (req, res, next) => {
  const errors = kiemTraDuLieuKhuyenMai(req.body, false);
  if (errors.length > 0) {
    return traVeLoiValidate(req, res, errors, DUONG_DAN_MAC_DINH);
  }
  next();
};

const capNhat = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID khuyến mãi không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }

  const errors = kiemTraDuLieuKhuyenMai(req.body, true);
  if (errors.length > 0) {
    return traVeLoiValidate(req, res, errors, DUONG_DAN_MAC_DINH);
  }
  next();
};

const doiTrangThai = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID khuyến mãi không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }

  const { trangThai } = req.body;
  const danhSachHopLe = ["hoat-dong", "tam-dung", "het-han"];

  if (!trangThai || !danhSachHopLe.includes(trangThai)) {
    return traVeLoiValidate(
      req,
      res,
      [`Trạng thái voucher không hợp lệ! Phải là một trong: ${danhSachHopLe.join(", ")}`],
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
