// Model CauHinhAi: Lưu cấu hình chọn Model AI động từ trang Quản trị (không cần sửa .env)
const mongoose = require("mongoose");

const soDoCauHinhAi = new mongoose.Schema(
  {
    khoa: {
      type: String,
      default: "mac-dinh",
      unique: true,
      trim: true,
    },
    proxyModel: {
      type: String,
      default: "ag/gemini-3-flash",
      trim: true,
    },
    proxyBackupModel: {
      type: String,
      default: "ag/gemini-4-hydrogen-low",
      trim: true,
    },
    imageModel: {
      type: String,
      default: "ag/gemini-3.1-flash-image",
      trim: true,
    },
    nguoiCapNhat: {
      type: String,
      default: "Quản trị viên",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("CauHinhAi", soDoCauHinhAi, "cauhinhais");
