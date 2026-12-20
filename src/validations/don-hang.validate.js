// Middleware Validate Đơn Hàng ChipChip
const mongoose = require("mongoose");
const { traVeLoiValidate } = require("../utils/phan-hoi.util");

const DUONG_DAN_MAC_DINH = "/admin/don-hang";

const idHopLe = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID đơn hàng không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }
  next();
};

const capNhatTrangThai = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return traVeLoiValidate(req, res, ["ID đơn hàng không hợp lệ!"], DUONG_DAN_MAC_DINH);
  }

  const { trangThaiDonHang, trangThaiThanhToan } = req.body;
  const errors = [];

  const dsTrangThaiDH = [
    "cho-xac-nhan",
    "da-xac-nhan",
    "dang-che-bien",
    "dang-giao",
    "da-giao",
    "da-huy",
  ];

  if (trangThaiDonHang && !dsTrangThaiDH.includes(trangThaiDonHang)) {
    errors.push(`Trạng thái đơn hàng không hợp lệ! Phải là một trong: ${dsTrangThaiDH.join(", ")}`);
  }

  const dsTrangThaiTT = ["chua-thanh-toan", "da-thanh-toan", "hoan-tien"];
  if (trangThaiThanhToan && !dsTrangThaiTT.includes(trangThaiThanhToan)) {
    errors.push("Trạng thái thanh toán không hợp lệ! Phải là 'chua-thanh-toan', 'da-thanh-toan' hoặc 'hoan-tien'");
  }

  if (errors.length > 0) {
    return traVeLoiValidate(req, res, errors, DUONG_DAN_MAC_DINH);
  }

  next();
};

module.exports = {
  idHopLe,
  capNhatTrangThai,
};
