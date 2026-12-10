// Middleware Validate Danh Mục Món Ăn ChipChip
const mongoose = require("mongoose");
const { traVeLoiValidate } = require("../utils/phan-hoi.util");

const DUONG_DAN_MAC_DINH = "/admin/danh-muc";

const idHopLe = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID danh mục không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }
  next();
};

const kiemTraDuLieuDanhMuc = (body, laCapNhat = false) => {
  const { tenDanhMuc, thuTu } = body;
  const errors = [];

  if (!laCapNhat || tenDanhMuc !== undefined) {
    if (!tenDanhMuc || !tenDanhMuc.trim()) {
      errors.push("Tên danh mục không được để trống!");
    } else if (tenDanhMuc.trim().length < 2 || tenDanhMuc.trim().length > 60) {
      errors.push("Tên danh mục phải từ 2 đến 60 ký tự!");
    }
  }

  if (thuTu !== undefined && thuTu !== "" && (isNaN(thuTu) || Number(thuTu) < 0)) {
    errors.push("Thứ tự ưu tiên phải là số nguyên không âm!");
  }

  return errors;
};

const taoMoi = (req, res, next) => {
  const errors = kiemTraDuLieuDanhMuc(req.body, false);
  if (errors.length > 0) {
    return traVeLoiValidate(req, res, errors, DUONG_DAN_MAC_DINH);
  }
  next();
};

const capNhat = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID danh mục không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }

  const errors = kiemTraDuLieuDanhMuc(req.body, true);
  if (errors.length > 0) {
    return traVeLoiValidate(req, res, errors, DUONG_DAN_MAC_DINH);
  }
  next();
};

const doiTrangThai = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID danh mục không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }

  const { trangThai } = req.body;
  const danhSachHopLe = ["hien-thi", "an"];

  if (!trangThai || !danhSachHopLe.includes(trangThai)) {
    return traVeLoiValidate(
      req,
      res,
      ["Trạng thái danh mục không hợp lệ! Phải là 'hien-thi' hoặc 'an'"],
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
